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
source = "AI Byters Dashboard Record"
if not frappe.db.exists("DocType", source):
    frappe.get_doc({
        "doctype": "DocType", "name": source, "module": "AI Byters Charts", "custom": 1,
        "autoname": "field:label", "fields": [
            {"fieldname": "label", "label": "Account", "fieldtype": "Data", "reqd": 1},
            {"fieldname": "region", "label": "Region", "fieldtype": "Data"},
            {"fieldname": "amount", "label": "Revenue", "fieldtype": "Currency"},
            {"fieldname": "observed_on", "label": "Observation date", "fieldtype": "Date"},
            {"fieldname": "status", "label": "Status", "fieldtype": "Select", "options": "Active\nReview"},
            {"fieldname": "likelihood", "label": "Likelihood", "fieldtype": "Int"},
            {"fieldname": "impact", "label": "Impact", "fieldtype": "Int"},
        ], "permissions": [{"role": "System Manager", "read": 1, "write": 1, "create": 1, "delete": 1}]
    }).insert()
meta = frappe.get_doc('DocType', source)
if not any(field.fieldname == 'risk_id' for field in meta.fields):
    meta.append('fields', {'fieldname': 'risk_id', 'label': 'Risk ID', 'fieldtype': 'Data'})
    meta.save()
for index, (region, amount) in enumerate([
    ("Americas", 125000), ("Americas", 175000), ("Europe", 160000),
    ("Europe", 240000), ("Asia Pacific", 90000), ("Asia Pacific", 110000),
]):
    values = {"label": "Account " + str(index + 1), "region": region, "amount": amount,
              "observed_on": "2026-0" + str(index % 2 + 1) + "-15",
              "status": "Review" if index in (0, 3) else "Active",
              "likelihood": [4, 3, 3, 2, 2, 1][index], "impact": [5, 5, 4, 4, 3, 2][index],
              "risk_id": chr(65 + index)}
    if frappe.db.exists(source, values["label"]):
        frappe.db.set_value(source, values["label"], values)
    else:
        frappe.get_doc({"doctype": source, **values}).insert()
research = 'AI Byters Research Record'
if not frappe.db.exists('DocType', research):
    frappe.get_doc({
        'doctype': 'DocType', 'name': research, 'module': 'AI Byters Charts', 'custom': 1,
        'autoname': 'field:candidate', 'fields': [
            {'fieldname': 'candidate', 'label': 'Candidate', 'fieldtype': 'Data', 'reqd': 1},
            {'fieldname': 'experiment', 'label': 'Experiment', 'fieldtype': 'Data'},
            {'fieldname': 'log2_effect', 'label': 'Log2 effect', 'fieldtype': 'Float'},
            {'fieldname': 'neg_log10_p', 'label': 'Negative log10 adjusted p', 'fieldtype': 'Float'},
            {'fieldname': 'strength', 'label': 'Strength', 'fieldtype': 'Float'},
            {'fieldname': 'sample_index', 'label': 'Sample index', 'fieldtype': 'Int'},
        ], 'permissions': [{'role': 'System Manager', 'read': 1, 'write': 1, 'create': 1, 'delete': 1}]
    }).insert()
import math
for index in range(48):
    values = {'candidate': f'C{index + 1:02}', 'experiment': ['Baseline', 'Formula A', 'Formula B'][index % 3],
              'log2_effect': round(math.sin(index * 2.4) * (0.4 + index % 7 / 2), 3),
              'neg_log10_p': round(0.3 + (index * 13 % 43) / 8, 3),
              'strength': round(51 + (index % 3) * 2 + math.sin(index * 1.7) * 1.8, 3),
              'sample_index': index + 1}
    if frappe.db.exists(research, values['candidate']):
        frappe.db.set_value(research, values['candidate'], values)
    else:
        frappe.get_doc({'doctype': research, **values}).insert()
frappe.db.commit()
frappe.destroy()
