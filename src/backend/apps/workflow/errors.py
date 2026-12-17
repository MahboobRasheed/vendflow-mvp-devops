from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


class WorkflowError(Exception):
    """A business-rule violation (e.g. 'quotation is not approved yet'). Returned to the client as {"error": ...}."""

    def __init__(self, message, status_code=409):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def exception_handler(exc, context):
    if isinstance(exc, WorkflowError):
        return Response({"error": exc.message}, status=exc.status_code)
    return drf_exception_handler(exc, context)
