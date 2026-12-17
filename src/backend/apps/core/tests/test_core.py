from django.test import override_settings
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import Role, User


class AuthTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("sara", password="pass-12345", role=Role.SALES, first_name="Sara", last_name="Sales")

    def test_login_me_logout(self):
        bad = self.client.post("/api/auth/login/", {"username": "sara", "password": "wrong"}, format="json")
        self.assertEqual(bad.status_code, 401)
        ok = self.client.post("/api/auth/login/", {"username": "sara", "password": "pass-12345"}, format="json")
        self.assertEqual(ok.status_code, 200)
        token = ok.json()["token"]
        self.assertEqual(ok.json()["user"]["role"], "SALES")
        authed = APIClient()
        authed.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(authed.get("/api/auth/me/").json()["username"], "sara")
        self.assertEqual(authed.post("/api/auth/logout/").status_code, 204)
        self.assertEqual(authed.get("/api/auth/me/").status_code, 401)
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_inactive_user_cannot_log_in(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.client.post("/api/auth/login/", {"username": "sara", "password": "pass-12345"}, format="json").status_code, 401)


class HealthAndMetricsTests(APITestCase):
    @override_settings(APP_VERSION="v-test")
    def test_health_is_public_and_reports_version(self):
        raw = self.client.get("/api/health/").content.decode()
        self.assertIn('"status":"ok"', raw.replace(" ", ""))
        self.assertIn("v-test", raw)

    @override_settings(APP_VERSION="v-test")
    def test_metrics_endpoint_uses_prometheus_format_and_route_patterns(self):
        self.client.get("/api/health/")
        self.client.get("/api/nothing-here/")
        res = self.client.get("/metrics")
        text = res.content.decode()
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res["Content-Type"].startswith("text/plain"))
        self.assertIn('mvp_http_requests_total{method="GET",route="api/health/",status="200"}', text)
        self.assertIn('status="404"', text)
        self.assertIn("mvp_http_request_duration_seconds_bucket", text)
        self.assertIn('mvp_app_info{version="v-test"} 1', text)

    def test_metrics_is_served_even_for_an_unknown_host(self):
        # Prometheus scrapes pods by IP, which is not in ALLOWED_HOSTS: /metrics must still answer.
        res = self.client.get("/metrics", HTTP_HOST="10.42.0.17:8000")
        self.assertEqual(res.status_code, 200)

    def test_debug_error_endpoint_is_off_by_default_and_counted_when_on(self):
        self.assertEqual(self.client.get("/api/debug/error/").status_code, 404)
        with override_settings(ENABLE_DEBUG_ENDPOINTS=True):
            self.assertEqual(self.client.get("/api/debug/error/").status_code, 500)
        self.assertIn('route="api/debug/error/",status="500"', self.client.get("/metrics").content.decode())

    def test_route_labels_are_readable_patterns(self):
        from apps.core.metrics import route_label

        self.assertEqual(route_label("api/orders/(?P<pk>[^/.]+)/deliver/$"), "api/orders/{pk}/deliver/")
        self.client.get("/api/orders/42/")  # unauthenticated: still resolved to its route pattern
        self.assertIn('route="api/orders/{pk}/",status="401"', self.client.get("/metrics").content.decode())

    def test_business_events_are_counted(self):
        from apps.core.metrics import METRICS

        METRICS.event("unit_test_event")
        self.assertIn('mvp_business_events_total{event="unit_test_event"}', self.client.get("/metrics").content.decode())
