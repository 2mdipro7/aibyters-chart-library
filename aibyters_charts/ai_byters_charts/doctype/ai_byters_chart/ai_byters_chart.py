from frappe.model.document import Document


class AIBytersChart(Document):
    def validate(self):
        from aibyters_charts.api import _system_user, _validate, _fail
        _system_user()
        if not isinstance(self.title, str) or not self.title.strip() or len(self.title) > 140:
            _fail("A title of at most 140 characters is required")
        _validate(self.chart_kind, self.source_doctype, self.fields_json, self.filters_json, self.encodings_json)
