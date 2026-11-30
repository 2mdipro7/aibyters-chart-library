import frappe
from frappe.model.document import Document


class AIBytersExportJob(Document):
    def validate(self):
        frappe.throw("Export jobs are managed by the export service", frappe.PermissionError)

    def on_trash(self):
        frappe.throw("Export jobs are managed by the export service", frappe.PermissionError)

    def validate_share(self, share):
        frappe.throw("Export jobs cannot be shared", frappe.PermissionError)
