from django.conf import settings
from django.db import connection
from django.http import Http404
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    """Liveness/readiness probe: verifies the database and reports the running version."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        return Response({"status": "error", "database": "unreachable", "version": settings.APP_VERSION}, status=503)
    return Response({"status": "ok", "database": "ok", "version": settings.APP_VERSION})


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def debug_error(request):
    """Demo only (ENABLE_DEBUG_ENDPOINTS=True): returns HTTP 500 on purpose to demonstrate the 5xx alert and dashboards."""
    if not settings.ENABLE_DEBUG_ENDPOINTS:
        raise Http404()
    return Response({"error": "intentional test error (demo only)"}, status=500)
