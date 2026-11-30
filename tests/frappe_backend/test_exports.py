"""Offline hardening checks; native lifecycle/permission coverage lives in Bench."""
import copy
import json
import os
from pathlib import Path
import tempfile
import time
import types
import unittest
from unittest.mock import patch

from test_validation import frappe, PermissionError
from aibyters_charts import export_jobs as jobs


class ExportHardeningTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.private = Path(self.temp.name) / "private"
        self.private.mkdir()
        self.job = "1" * 32
        self.patches = [patch.object(frappe, "get_site_path", side_effect=lambda *p: str(Path(self.temp.name).joinpath(*p)), create=True),
                        patch.object(frappe, "conf", {"aibyters_report_worker_url": "http://127.0.0.1:4179", "aibyters_report_worker_token": "t" * 32, "workers": {jobs.QUEUE: {"timeout": 240}}}, create=True)]
        for item in self.patches:
            item.start()
            self.addCleanup(item.stop)

    def test_config_is_server_only_and_fixed_path(self):
        self.assertEqual(jobs.worker_config(), ("http://127.0.0.1:4179/v1/render", "t" * 32))
        for url in ("file:///x", "https://user:pass@example.test", "https://example.test/render", "https://example.test?q=x", "https://example.test/#x", "http://192.168.1.8", "https://example.test:99999"):
            with self.subTest(url=url), patch.dict(frappe.conf, {"aibyters_report_worker_url": url}):
                self.assertFalse(jobs.enabled())
        with patch.dict(frappe.conf, {"aibyters_report_worker_url": "http://192.168.1.8", "aibyters_report_allow_http": 1}):
            self.assertTrue(jobs.enabled())
        with patch.dict(frappe.conf, {"aibyters_report_worker_token": "short"}):
            self.assertFalse(jobs.enabled())

    def test_canonical_discards_only_observation_fields(self):
        value = {"snapshot_id": "one", "started_at": "start", "completed_at": "end", "config": {"title": "A"},
                 "results": [{"id": "p", "result": {"metadata": {"fetched_at": "observation", "complete": True},
                      "frame": {"rows": [{"fetched_at": "business", "started_at": "business-start"}]}, "row_count": 1, "warnings": []}}]}
        newer = copy.deepcopy(value)
        newer.update(snapshot_id="two", started_at="new-start", completed_at="new-end")
        newer["results"][0]["result"]["metadata"]["fetched_at"] = "new-observation"
        self.assertEqual(jobs.canonical(value), jobs.canonical(newer))
        for change in (lambda v: v["results"][0]["result"]["frame"]["rows"][0].update(fetched_at="changed"),
                       lambda v: v["results"][0]["result"]["metadata"].update(complete=False),
                       lambda v: v["results"][0]["result"].update(row_count=2),
                       lambda v: v["config"].update(title="Changed")):
            changed = copy.deepcopy(newer)
            change(changed)
            self.assertNotEqual(jobs.canonical(value), jobs.canonical(changed))

    def test_owned_atomic_files_and_bounds(self):
        jobs._write(self.job, "binding.json", b"{}")
        self.assertEqual(jobs._read(self.job, "binding.json", 2), b"{}")
        self.assertEqual(list((self.private / "aibyters_exports" / self.job).glob(".partial-*")), [])
        with self.assertRaises(jobs.ExportFailure):
            jobs._read(self.job, "binding.json", 1)
        for job in ("../outside", "1" * 33, "A" * 32, "../" + self.job):
            with self.assertRaises(PermissionError):
                jobs._directory(job, create=True)
        with self.assertRaises(jobs.ExportFailure):
            jobs._write(self.job, "../artifact", b"x")
        if os.name != "nt":
            self.assertEqual((self.private / "aibyters_exports").stat().st_mode & 0o777, 0o700)
            self.assertEqual((self.private / "aibyters_exports" / self.job / "binding.json").stat().st_mode & 0o777, 0o600)
        jobs._remove(self.job)
        self.assertFalse((self.private / "aibyters_exports" / self.job).exists())

    def test_cleanup_refuses_unknown_children_and_symlinks(self):
        jobs._write(self.job, "artifact", b"%PDF-test")
        directory = self.private / "aibyters_exports" / self.job
        outside = Path(self.temp.name) / "outside.txt"
        outside.write_text("keep")
        (directory / "unknown.txt").write_text("keep")
        with self.assertRaises(jobs.ExportFailure):
            jobs._remove(self.job)
        self.assertTrue((directory / "artifact").exists())
        (directory / "unknown.txt").unlink()
        try:
            (directory / "artifact").unlink()
            (directory / "artifact").symlink_to(outside)
        except OSError:
            self.skipTest("Creating symlinks requires platform privileges")
        with self.assertRaises(jobs.ExportFailure):
            jobs._read(self.job, "artifact", 100)
        with self.assertRaises(jobs.ExportFailure):
            jobs._remove(self.job)
        self.assertEqual(outside.read_text(), "keep")

    def response(self, status=200, mime="application/pdf", chunks=(b"%PDF-test",), length=None):
        response = types.SimpleNamespace(status_code=status, headers={"Content-Type": mime}, iter_content=lambda **kw: iter(chunks))
        if length is not None:
            response.headers["Content-Length"] = length
        response.__enter__ = lambda: response
        class Context:
            def __enter__(self): return response
            def __exit__(self, *args): return False
        return Context()

    def transport(self, responses, snapshot=None):
        from unittest.mock import MagicMock
        session = MagicMock()
        session.__enter__.return_value = session
        session.post.side_effect = responses
        with patch("requests.Session", return_value=session):
            result = jobs._transport("pdf", snapshot or {}, time.monotonic() + 120, lambda: None)
        return result, session

    def test_transport_disables_redirects_proxies_and_requires_exact_mime_signature(self):
        value, session = self.transport([self.response()])
        self.assertEqual(value, b"%PDF-test")
        self.assertFalse(session.trust_env)
        self.assertTrue(session.post.call_args.kwargs["verify"])
        self.assertFalse(session.post.call_args.kwargs["allow_redirects"])
        self.assertEqual(session.post.call_args.args, ("http://127.0.0.1:4179/v1/render",))
        for response in (self.response(302), self.response(mime="text/html"), self.response(mime="application/pdf; charset=utf-8"),
                         self.response(chunks=(b"bad",)), self.response(length=str(jobs.MAX_OUTPUT + 1))):
            with self.assertRaises(jobs.ExportFailure):
                self.transport([response])

    def test_transport_only_retries_known_unaccepted_429_and_stream_bounds(self):
        with patch.object(jobs.time, "sleep"):
            value, session = self.transport([self.response(429), self.response()])
        self.assertEqual(session.post.call_count, 2)
        self.assertTrue(value.startswith(b"%PDF-"))
        with patch.object(jobs, "MAX_OUTPUT", 8), self.assertRaises(jobs.ExportFailure):
            self.transport([self.response(chunks=(b"%PDF-", b"1234"))])
        with patch.object(jobs, "MAX_INPUT", 2), self.assertRaises(jobs.ExportFailure):
            self.transport([self.response()], {"x": "too large"})
        from requests.exceptions import ReadTimeout
        from unittest.mock import MagicMock
        session = MagicMock()
        session.__enter__.return_value = session
        session.post.side_effect = ReadTimeout("untrusted transport detail")
        with patch("requests.Session", return_value=session), self.assertRaises(ReadTimeout):
            jobs._transport("pdf", {}, time.monotonic() + 120, lambda: None)
        self.assertEqual(session.post.call_count, 1)

    def test_metadata_never_contains_binding_paths_snapshots_or_tokens(self):
        row = types.SimpleNamespace(name=self.job, status="ready", progress=100, expires_at="2030-01-01",
                                    requester="alice", dashboard="dashboard", request_key="hash")
        value = jobs.metadata(row)
        self.assertEqual(set(value), {"job", "status", "progress", "message", "expires_at"})
        self.assertFalse(jobs.has_permission(row, "write", "alice"))
        self.assertEqual(jobs.permission_query("Administrator"), "1=0")


if __name__ == "__main__":
    unittest.main()
