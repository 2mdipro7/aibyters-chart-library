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
                self.shares_json = previous.shares_json or "{}"
        else:
            self.owner = frappe.session.user
            self.shares_json = "{}"
        config = dashboard_api.validate_config(self.config_json)
        self.title = config["title"]
        self.config_json = json.dumps(config, ensure_ascii=False, allow_nan=False)

    def validate_share(self, share):
        # Native DocShare bypasses controller denials through fallback checks.
        frappe.throw("Use dashboard team access to manage sharing", frappe.PermissionError)


def on_doctype_update():
    """Convert valid legacy grants before removing the unsafe native fallback.

    Validate every planned ACL first. Oversized/malformed ACLs stop migration
    before any grants are changed, so operators can repair rather than lose them.
    """
    from aibyters_charts.dashboard_permissions import DOCTYPE, MAX_SHARES, is_system_user

    native = frappe.get_all("DocShare", filters={"share_doctype": DOCTYPE},
                            fields=["share_name", "user", "read", "write", "everyone"])
    if not native:
        return {"converted": 0, "removed": 0}
    plans, enabled_users = {}, {}
    converted = removed = 0
    for grant in native:
        if grant.share_name not in plans:
            stored = frappe.db.get_value(DOCTYPE, grant.share_name, ["owner", "shares_json"], as_dict=True)
            if stored is None:
                plans[grant.share_name] = None
            else:
                try:
                    shares = json.loads(stored.shares_json or "{}")
                except (TypeError, ValueError):
                    shares = None
                if (not isinstance(shares, dict) or len(shares) > MAX_SHARES
                        or any(not isinstance(user, str) or access not in ("view", "edit")
                               for user, access in shares.items())):
                    frappe.throw("Dashboard sharing migration requires repair of an invalid team access configuration", frappe.ValidationError)
                plans[grant.share_name] = {"owner": stored.owner, "shares": shares, "changed": False}
        plan = plans[grant.share_name]
        if grant.user not in enabled_users:
            enabled_users[grant.user] = is_system_user(grant.user)
        if (plan is None or grant.everyone or not enabled_users[grant.user]
                or not (grant.read or grant.write) or grant.user == plan["owner"]):
            removed += 1
            continue
        if grant.user not in plan["shares"]:
            plan["shares"][grant.user] = "edit" if grant.write else "view"
            plan["changed"] = True
            converted += 1
        if len(plan["shares"]) > MAX_SHARES:
            frappe.throw("Dashboard sharing migration exceeds 200 team members; reduce legacy grants before retrying", frappe.ValidationError)
    for name, plan in plans.items():
        if plan is not None and plan["changed"]:
            frappe.db.set_value(DOCTYPE, name, "shares_json",
                                json.dumps(plan["shares"], ensure_ascii=False, sort_keys=True), update_modified=False)
    # All native dashboard grants are now either represented explicitly or
    # unsupported. Source/business-document shares remain untouched.
    frappe.db.delete("DocShare", {"share_doctype": DOCTYPE})
    frappe.logger("aibyters_charts").info("Dashboard sharing migration: converted %d grants, removed %d unsupported grants", converted, removed)
    return {"converted": converted, "removed": removed}
