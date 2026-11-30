"""Stateless, complete result snapshots for downstream report composition.

No files, stored results, scheduled deliveries or external calls are created.
The snapshot is a bounded observation interval, not an accounting close or an
atomic multi-source database snapshot.
"""
import datetime
import hashlib
import json

import frappe

from . import api, dashboard_api as dash


def _now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


@frappe.whitelist(methods=["POST"])
def create_snapshot(name, modified, context=None):
    api._system_user()
    started_at = _now()
    saved = dash.get_dashboard(name)
    if not isinstance(modified, str) or saved["modified"] != modified:
        dash._fail("Dashboard changed; reload before preparing the report snapshot")
    config = dash.validate_config(saved["config"])
    context = dash.validate_context(config.get("context") if context is None else context)
    results = []
    for panel in config["panels"]:
        value = dash.run_panel(name, panel["id"], modified, context)
        if value["status"] != "complete":
            code = value["error"]["code"]
            if code == "access_revoked":
                frappe.throw("Report snapshot access is no longer available", frappe.PermissionError)
            dash._fail("Report snapshot could not be completed (" + code + "); refine the dashboard and retry")
        result = value["result"]
        if not result.get("metadata", {}).get("complete") or result.get("warnings"):
            dash._fail("Report snapshots require complete panels; narrow filters to remove truncation")
        results.append({"id": panel["id"], "result": result})
    # Recheck the whole definition after the last panel. Earlier panels must not
    # survive a field restriction or entitlement change detected at delivery.
    current = dash.get_dashboard(name)
    if current["modified"] != modified:
        dash._fail("Dashboard changed during snapshot preparation; reload and retry")
    dash.validate_config(current["config"])
    payload = {"snapshot_version": 1, "name": saved["name"], "modified": modified,
               "config": config, "context": context, "results": results,
               "started_at": started_at, "completed_at": _now(),
               "consistency": "bounded_observation_interval", "stored": False}
    encoded = json.dumps(payload, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    if len(encoded) > 14 * api.MAX_BYTES:
        dash._fail("Report snapshot exceeds its response limit")
    # Content identity, not a bearer credential or proof of source authenticity.
    return {**payload, "snapshot_id": "sha256:" + hashlib.sha256(encoded).hexdigest()}
