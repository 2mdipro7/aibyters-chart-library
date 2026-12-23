"""Disposable Bench tests with fictional committed fixtures and explicit cleanup.

Exports intentionally commit at worker/cancel boundaries, so these tests own and
delete their fixtures instead of pretending a savepoint spans those commits.
"""
import copy
import datetime as dt
import json
from pathlib import Path
import time
import unittest
from unittest.mock import patch

import frappe
from frappe import client

from aibyters_charts import export_api as exports, export_jobs as jobs, dashboard_api as dash
from aibyters_charts.ai_byters_charts.doctype.ai_byters_dashboard.test_ai_byters_dashboard import count_config


class TestAIBytersExportJob(unittest.TestCase):
    def setUp(self):
        frappe.set_user("Administrator")
        self.site = frappe.local.site
        self.users, self.todos, self.names, self.job_names = [], [], [], []
        self.conf_values = {"aibyters_report_worker_url": "http://127.0.0.1:4179", "aibyters_report_worker_token": "fictional-export-token-" + "x" * 32,
                            "workers": {**frappe.conf.get("workers", {}), jobs.QUEUE: {"timeout": 240}}}
        self.conf_before = {key: frappe.conf.get(key) for key in self.conf_values}
        frappe.conf.update(self.conf_values)
        self.owner, self.other = self.user(), self.user()
        self.todos = [frappe.get_doc({"doctype": "ToDo", "description": "Fictional export fixture", "allocated_to": who}).insert().name
                      for who in (self.owner, self.other)]
        frappe.set_user(self.owner)
        self.saved = dash.save_dashboard(count_config(self.todos))
        self.names.append(self.saved["name"])
        frappe.db.commit()

    def tearDown(self):
        if not getattr(frappe.local, "site", None):
            frappe.init(site=self.site)
            frappe.connect()
        frappe.set_user("Administrator")
        frappe.db.rollback()
        from frappe.utils.background_jobs import get_job
        for row in frappe.get_all(jobs.DOCTYPE, filters={"requester": ["in", self.users]}, fields=["name"]):
            handle = get_job("aibyters-export-" + row.name)
            if handle:
                handle.delete()
            jobs._remove(row.name)
            frappe.db.delete(jobs.DOCTYPE, {"name": row.name})
        for name in self.names:
            frappe.db.delete("Version", {"ref_doctype": dash.DOCTYPE, "docname": name})
            frappe.db.delete(dash.DOCTYPE, {"name": name})
        for name in self.todos:
            frappe.db.delete("ToDo", {"name": name})
        for user in self.users:
            frappe.delete_doc("User", user, ignore_permissions=True, force=True)
        frappe.db.commit()
        for key, value in self.conf_before.items():
            if value is None:
                frappe.conf.pop(key, None)
            else:
                frappe.conf[key] = value

    def user(self):
        user = frappe.get_doc({"doctype": "User", "email": "export-" + frappe.generate_hash(length=12) + "@example.test",
            "first_name": "Export Test", "user_type": "System User", "send_welcome_email": 0,
            "roles": [{"role": "Desk User"}]}).insert().name
        self.users.append(user)
        return user

    def request(self, format="pdf", commit=True):
        result = exports.request_export(self.saved["name"], self.saved["modified"], format)
        self.job_names.append(result["job"])
        if commit:
            frappe.db.commit()
        return result

    def ready(self):
        value = self.request()
        with patch.object(jobs, "_transport", return_value=b"%PDF-fictional-test"):
            jobs.execute(value["job"])
        self.assertEqual(exports.get_export(value["job"])["status"], "ready")
        return value["job"]

    def test_real_rq_after_commit_dedup_and_site_cap(self):
        from frappe.utils.background_jobs import get_job
        value = self.request(commit=False)
        self.assertIsNone(get_job("aibyters-export-" + value["job"]))
        frappe.db.commit()
        self.assertEqual(self.request()["job"], value["job"])
        handle = get_job("aibyters-export-" + value["job"])
        self.assertIsNotNone(handle)
        self.assertEqual(handle.kwargs["user"], self.owner)
        self.assertEqual(handle.kwargs["kwargs"], {"job": value["job"]})
        self.assertEqual(handle.timeout, 240)
        self.assertTrue(handle.origin.endswith(":aibyters_exports"))
        for format in ("docx", "xlsx", "pptx"):
            self.request(format)
        config = copy.deepcopy(self.saved["config"])
        config["title"] = "Another fictional dashboard"
        saved = dash.save_dashboard(config)
        self.names.append(saved["name"])
        frappe.db.commit()
        self.assertRaisesRegex(frappe.ValidationError, "queue is full", exports.request_export, saved["name"], saved["modified"], "pdf")
        self.assertEqual(frappe.db.count(jobs.DOCTYPE, {"status": ["in", jobs.ACTIVE]}), 4)

    def test_real_rq_worker_executes_requester_and_binary_download_rechecks_without_render(self):
        from rq import SimpleWorker
        from frappe.utils.background_jobs import get_queue, get_redis_conn
        value = self.request()
        observed = []
        original = jobs.snapshot_api.create_snapshot

        def snapshot(*args, **kwargs):
            observed.append(frappe.session.user)
            return original(*args, **kwargs)

        with patch.object(jobs.snapshot_api, "create_snapshot", side_effect=snapshot), \
                patch.object(jobs, "_transport", return_value=b"%PDF-fictional-rq") as render:
            worker = SimpleWorker([get_queue(jobs.QUEUE)], connection=get_redis_conn(), name="aibyters-export-native-test")
            worker.work(burst=True, max_jobs=1, with_scheduler=False)
            # Frappe's RQ wrapper tears down the worker session by design.
            frappe.init(site=self.site)
            frappe.connect()
            frappe.set_user(self.owner)
            frappe.conf.update(self.conf_values)
            self.assertEqual(exports.get_export(value["job"])["status"], "ready")
            exports.download_export(value["job"])
            self.assertEqual(frappe.response["filecontent"], b"%PDF-fictional-rq")
            self.assertEqual(frappe.response["type"], "download")
            self.assertEqual(frappe.response["filename"], "aibyters-report.pdf")
            self.assertEqual(render.call_count, 1)
        self.assertTrue(observed)
        self.assertEqual(set(observed), {self.owner})

    def test_queued_and_running_cancellation_remove_artifacts_and_prevent_delivery(self):
        from frappe.utils.background_jobs import get_job
        queued = self.request()["job"]
        self.assertEqual(exports.cancel_export(queued)["status"], "cancelled")
        frappe.db.commit()
        self.assertIn(str(get_job("aibyters-export-" + queued).get_status()).lower(), ("canceled", "jobstatus.canceled"))
        with patch.object(jobs.snapshot_api, "create_snapshot") as snapshot:
            jobs.execute(queued)
            snapshot.assert_not_called()
        self.assertFalse(jobs._directory(queued).exists())
        running = self.request()["job"]

        def render(*args):
            self.assertEqual(exports.cancel_export(running)["status"], "cancelling")
            frappe.db.commit()
            return b"%PDF-cancelled"

        with patch.object(jobs, "_transport", side_effect=render):
            jobs.execute(running)
        self.assertEqual(exports.get_export(running)["status"], "cancelled")
        self.assertFalse(jobs._directory(running).exists())
        self.assertRaises(frappe.ValidationError, exports.download_export, running)

    def test_cancel_at_worker_transition_boundaries_cannot_be_overwritten(self):
        original = jobs._transition
        for boundary in ("running", "ready"):
            job = self.request()["job"]

            def transition(name, expected, status, progress=0, **extra):
                if status == boundary and (boundary != "running" or expected == "queued"):
                    exports.cancel_export(name)
                    frappe.db.commit()
                return original(name, expected, status, progress, **extra)

            with patch.object(jobs, "_transition", side_effect=transition), \
                    patch.object(jobs, "_transport", return_value=b"%PDF-no-delivery"):
                jobs.execute(job)
            self.assertEqual(exports.get_export(job)["status"], "cancelled")
            self.assertFalse(jobs._directory(job).exists())

    def test_other_user_guest_disabled_and_native_mutation_are_denied(self):
        job = self.ready()
        for user in (self.other, "Guest", "Administrator"):
            frappe.set_user(user)
            for method in (exports.get_export, exports.cancel_export, exports.download_export):
                self.assertRaises(frappe.PermissionError, method, job)
        frappe.set_user(self.owner)
        self.assertRaises(frappe.PermissionError, client.get, jobs.DOCTYPE, job)
        self.assertRaises(frappe.PermissionError, client.get_list, jobs.DOCTYPE)
        doc = frappe.get_doc(jobs.DOCTYPE, job)
        doc.flags.ignore_permissions = True
        doc.flags.internal_export_write = True
        self.assertRaises(frappe.PermissionError, doc.save)
        self.assertRaises(frappe.PermissionError, client.insert, {"doctype": jobs.DOCTYPE, "requester": self.owner, "status": "ready"})
        self.assertRaises(frappe.PermissionError, frappe.share.add, jobs.DOCTYPE, job, self.other)
        frappe.db.set_value("User", self.owner, "enabled", 0)
        frappe.db.commit()
        self.assertRaises(frappe.PermissionError, exports.get_export, job)
        self.assertRaises(frappe.PermissionError, exports.download_export, job)
        frappe.set_user("Administrator")
        native = client.get(jobs.DOCTYPE, job)
        self.assertFalse(any(k in native for k in ("snapshot", "artifact", "binding", "path", "token")))
        self.assertFalse(frappe.get_meta(jobs.DOCTYPE).track_changes)

    def test_source_scope_and_business_data_changes_expire_before_binary_release(self):
        job = self.ready()
        frappe.set_user("Administrator")
        frappe.db.set_value("ToDo", self.todos[0], "allocated_to", self.other)
        frappe.db.commit()
        frappe.set_user(self.owner)
        frappe.response.pop("filecontent", None)
        self.assertRaises(frappe.PermissionError, exports.download_export, job)
        self.assertNotIn("filecontent", frappe.response)
        self.assertEqual(exports.get_export(job)["status"], "expired")
        self.assertFalse(jobs._directory(job).exists())

    def test_equal_disclosed_aggregate_with_different_contributing_ids_is_deliverable(self):
        job = self.ready()
        frappe.set_user("Administrator")
        frappe.db.set_value("ToDo", self.todos[0], "allocated_to", self.other)
        frappe.db.set_value("ToDo", self.todos[1], "allocated_to", self.owner)
        frappe.db.commit()
        frappe.set_user(self.owner)
        exports.download_export(job)
        self.assertTrue(frappe.response["filecontent"].startswith(b"%PDF-"))

    def test_arbitrary_record_backed_source_permission_hook_is_reexecuted(self):
        from frappe.desk.doctype.todo import todo
        original = todo.get_permission_query_conditions

        def scoped(user):
            # An unrelated User record stands in for a custom policy document;
            # roles/field grants and source records themselves remain identical.
            if frappe.db.get_value("User", self.other, "last_name") == "Scope closed":
                return "1=0"
            return original(user)

        with patch.object(todo, "get_permission_query_conditions", new=scoped):
            job = self.ready()
            frappe.db.set_value("User", self.other, "last_name", "Scope closed")
            frappe.db.commit()
            self.assertRaises(frappe.PermissionError, exports.download_export, job)
        self.assertEqual(exports.get_export(job)["status"], "expired")
        self.assertFalse(jobs._directory(job).exists())

    def test_business_date_changes_are_not_discarded_as_observation_timestamps(self):
        config = copy.deepcopy(self.saved["config"])
        panel = config["panels"][0]
        panel["kind"] = "table"
        panel["encodings"] = {"columns": ["name", "date", "status"]}
        panel["query"].update(mode="records", group_by=[], measures=[])
        self.saved = dash.save_dashboard(config, self.saved["name"], self.saved["modified"])
        frappe.db.set_value("ToDo", self.todos[0], "date", "2026-11-01")
        frappe.db.commit()
        job = self.ready()
        frappe.db.set_value("ToDo", self.todos[0], "date", "2026-11-02")
        frappe.db.commit()
        frappe.response.pop("filecontent", None)
        self.assertRaises(frappe.PermissionError, exports.download_export, job)
        self.assertNotIn("filecontent", frappe.response)
        self.assertEqual(exports.get_export(job)["status"], "expired")

    def test_saved_version_revocation_and_worker_entitlement_recheck_fail_closed(self):
        job = self.ready()
        current = dash.get_dashboard(self.saved["name"])
        config = current["config"]
        config["title"] = "Changed fictional title"
        self.saved = dash.save_dashboard(config, current["name"], current["modified"])
        frappe.db.commit()
        self.assertRaises(frappe.PermissionError, exports.download_export, job)
        job = self.request()["job"]
        with patch.object(dash, "validate_config", side_effect=frappe.PermissionError("fictional entitlement revoked")), \
                patch.object(jobs.snapshot_api, "create_snapshot") as snapshot:
            jobs.execute(job)
        snapshot.assert_not_called()
        self.assertEqual(exports.get_export(job)["status"], "failed")
        self.assertFalse(jobs._directory(job).exists())
        self.assertEqual(frappe.session.user, self.owner)

    def test_deadline_failure_and_expiry_cleanup_remove_only_owned_files(self):
        job = self.request()["job"]
        jobs._update(job, "running", 10, deadline=jobs._now() - dt.timedelta(seconds=1))
        frappe.db.commit()
        self.assertEqual(exports.get_export(job)["status"], "failed")
        self.assertFalse(jobs._directory(job).exists())
        job = self.ready()
        outside = Path(frappe.get_site_path("private", "export-test-" + frappe.generate_hash(length=8)))
        outside.write_text("fictional unrelated file")
        try:
            frappe.db.set_value(jobs.DOCTYPE, job, "expires_at", jobs._now() - dt.timedelta(seconds=1))
            frappe.db.commit()
            jobs.cleanup_expired()
            frappe.db.commit()
            self.assertEqual(exports.get_export(job)["status"], "expired")
            self.assertFalse(jobs._directory(job).exists())
            self.assertEqual(outside.read_text(), "fictional unrelated file")
        finally:
            outside.unlink()

    def test_missing_rq_handle_and_ambiguous_transport_failure_are_not_left_active(self):
        from frappe.utils.background_jobs import get_job
        job = self.request()["job"]
        get_job("aibyters-export-" + job).delete()
        frappe.db.set_value(jobs.DOCTYPE, job, "creation", jobs._now() - dt.timedelta(seconds=31))
        frappe.db.commit()
        self.assertEqual(exports.get_export(job)["status"], "failed")
        self.assertFalse(jobs._directory(job).exists())
        job = self.request()["job"]
        with patch.object(jobs, "_transport", side_effect=TimeoutError("fictional sensitive source detail")) as render:
            jobs.execute(job)
        self.assertEqual(render.call_count, 1)
        value = exports.get_export(job)
        self.assertEqual(value["status"], "failed")
        self.assertNotIn("sensitive", value["message"])
        self.assertFalse(jobs._directory(job).exists())

    def test_stale_running_poll_does_not_delete_a_just_completed_artifact(self):
        from types import SimpleNamespace
        job = self.ready()
        stale = jobs._load(job)
        stale.status = "running"
        handle = SimpleNamespace(get_status=lambda **kwargs: "finished")
        with patch("frappe.utils.background_jobs.get_job", return_value=handle):
            self.assertEqual(jobs.reconcile(stale).status, "ready")
        self.assertTrue((jobs._directory(job) / "artifact").is_file())

    def test_request_never_fetches_business_rows_and_missing_worker_is_optional(self):
        with patch.object(jobs.snapshot_api, "create_snapshot") as snapshot, patch.object(dash, "_execute_panel") as execute:
            self.request()
            snapshot.assert_not_called()
            execute.assert_not_called()
        frappe.conf.pop("aibyters_report_worker_token")
        self.assertFalse(exports.get_status()["enabled"])
        self.assertRaises(frappe.ValidationError, self.request)
        self.assertEqual(dash.get_dashboard(self.saved["name"])["name"], self.saved["name"])
        self.assertEqual(dash.run_dashboard(self.saved["name"])["results"][0]["result"]["row_count"], 1)

    def test_retained_artifact_count_and_reserved_bytes_are_bounded(self):
        job = self.ready()
        with patch.object(jobs, "MAX_RETAINED", 1):
            self.assertRaisesRegex(frappe.ValidationError, "storage is full", self.request, "docx")
        with patch.object(jobs, "MAX_STORAGE", jobs.MAX_OUTPUT):
            self.assertRaisesRegex(frappe.ValidationError, "storage is full", self.request, "xlsx")
        self.assertEqual(exports.get_export(job)["status"], "ready")
        exports.cancel_export(job)
        frappe.db.commit()
        self.assertEqual(self.request("docx")["status"], "queued")

    def test_five_concurrent_requests_admit_only_four_site_jobs(self):
        from concurrent.futures import ThreadPoolExecutor
        definitions = []
        for index in range(5):
            config = copy.deepcopy(self.saved["config"])
            config["title"] = "Concurrent fictional export " + str(index)
            saved = dash.save_dashboard(config)
            self.names.append(saved["name"])
            definitions.append(saved)
        frappe.db.commit()

        def submit(saved):
            frappe.init(site=self.site)
            frappe.connect()
            frappe.set_user(self.owner)
            frappe.conf.update(self.conf_values)
            try:
                value = exports.request_export(saved["name"], saved["modified"], "pdf")
                frappe.db.commit()
                return value["status"]
            except frappe.ValidationError as error:
                frappe.db.rollback()
                return "full" if "queue is full" in str(error) else "unexpected"
            finally:
                frappe.destroy()

        with ThreadPoolExecutor(max_workers=5) as pool:
            statuses = list(pool.map(submit, definitions))
        self.assertEqual(statuses.count("queued"), 4, statuses)
        self.assertEqual(statuses.count("full"), 1, statuses)
        frappe.db.rollback()
        self.assertEqual(frappe.db.count(jobs.DOCTYPE, {"status": ["in", jobs.ACTIVE]}), 4)

    def test_native_paths_symlinks_and_partial_cleanup_are_safe(self):
        job = self.request()["job"]
        directory = jobs._directory(job)
        self.assertEqual(directory.stat().st_mode & 0o777, 0o700)
        self.assertEqual((directory / "binding.json").stat().st_mode & 0o777, 0o600)
        outside = Path(frappe.get_site_path("private", "export-test-" + frappe.generate_hash(length=8)))
        outside.write_text("keep")
        try:
            (directory / "artifact").symlink_to(outside)
            self.assertRaises(jobs.ExportFailure, jobs._read, job, "artifact", 100)
            self.assertRaises(jobs.ExportFailure, jobs._remove, job)
            self.assertEqual(outside.read_text(), "keep")
            (directory / "artifact").unlink()
            (directory / (".partial-" + "a" * 32)).write_bytes(b"partial")
            exports.cancel_export(job)
            frappe.db.commit()
            self.assertFalse(directory.exists())
        finally:
            outside.unlink()


if __name__ == "__main__":
    unittest.main()
