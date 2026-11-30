import json
import frappe
from frappe.model.document import Document


class AIBytersDashboard(Document):
    def validate(self):
        from aibyters_charts import api, dashboard_api
        api._system_user()
        if not self.is_new():
            previous = self.get_doc_before_save()
            if previous is not None:
                dashboard_api._access(previous, "write")
                self.owner = previous.owner
        else:
            self.owner = frappe.session.user
        config = dashboard_api.validate_config(self.config_json)
        self.title = config["title"]
        self.config_json = json.dumps(config, ensure_ascii=False, allow_nan=False)
