from rest_framework.permissions import SAFE_METHODS, BasePermission


class RolePermission(BasePermission):
    """Every signed-in user may read. Changing data needs one of the roles the view lists for that action
    (view.action_roles[action], falling back to view.default_write_roles). ADMIN may do everything."""

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if request.method in SAFE_METHODS or user.role == "ADMIN":
            return True
        roles = getattr(view, "action_roles", {}).get(getattr(view, "action", None))
        if roles is None:
            roles = getattr(view, "default_write_roles", set())
        return user.role in roles
