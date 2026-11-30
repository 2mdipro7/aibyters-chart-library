"""Run only inside an isolated allow_tests-enabled Bench site."""
import os
import frappe

os.chdir(os.environ.get("FRAPPE_TEST_SITES", "/home/frappe/bench/sites"))
frappe.init(site="charts.localhost")
frappe.connect()
if not frappe.conf.allow_tests:
    raise RuntimeError("Test fixtures require allow_tests")
frappe.set_user("Administrator")
frappe.db.set_single_value("System Settings", "setup_complete", 1)
frappe.db.set_value("Installed Application", {"app_name": "frappe"}, "is_setup_complete", 1)
frappe.db.set_default("desktop:home_page", "aibyters-charts")
if not frappe.db.exists("DocType", "AI Byters Demo Record"):
    frappe.get_doc({
        "doctype": "DocType", "name": "AI Byters Demo Record", "module": "AI Byters Charts",
        "custom": 1, "autoname": "field:label", "fields": [
            {"fieldname": "label", "label": "Region", "fieldtype": "Data", "reqd": 1},
            {"fieldname": "amount", "label": "Revenue", "fieldtype": "Currency"}
        ], "permissions": [{"role": "System Manager", "read": 1, "write": 1, "create": 1, "delete": 1}]
    }).insert()
for region, amount in [("Americas", 240), ("Europe", 180), ("Asia Pacific", 310)]:
    if not frappe.db.exists("AI Byters Demo Record", region):
        frappe.get_doc({"doctype": "AI Byters Demo Record", "label": region, "amount": amount}).insert()
frappe.db.commit()
frappe.destroy()
