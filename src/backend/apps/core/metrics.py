"""Prometheus instrumentation with no third-party dependency.

* GET /metrics returns the Prometheus text format. It is answered before Django's host validation so the Prometheus
  server can scrape pods by IP. nginx only proxies /api/, so /metrics is never reachable from the internet.
* mvp_http_requests_total{method,route,status}      request and error counts
* mvp_http_request_duration_seconds{method,route}   latency histogram (P95/P99 in Grafana)
* mvp_business_events_total{event}                  tenders created, quotations approved, invoices issued ...

Gunicorn runs ONE worker process per pod (threads for concurrency) so this in-process registry is complete;
Kubernetes scales by adding pods and Prometheus scrapes each pod separately.
"""
import re
import threading
import time

from django.conf import settings
from django.http import HttpResponse


class Metrics:
    BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10)

    def __init__(self):
        self._lock = threading.Lock()
        self._requests = {}
        self._latency = {}
        self._events = {}

    def observe(self, method, route, status, seconds):
        with self._lock:
            key = (method, route, str(status))
            self._requests[key] = self._requests.get(key, 0) + 1
            row = self._latency.setdefault((method, route), [0] * len(self.BUCKETS) + [0.0, 0])
            for i, upper in enumerate(self.BUCKETS):
                if seconds <= upper:
                    row[i] += 1
            row[-2] += seconds
            row[-1] += 1

    def event(self, name):
        with self._lock:
            self._events[name] = self._events.get(name, 0) + 1

    @staticmethod
    def _esc(value):
        return str(value).replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")

    def render(self, version):
        esc = self._esc
        out = ["# HELP mvp_http_requests_total Total HTTP requests.", "# TYPE mvp_http_requests_total counter"]
        with self._lock:
            for (method, route, status), n in sorted(self._requests.items()):
                out.append(f'mvp_http_requests_total{{method="{esc(method)}",route="{esc(route)}",status="{status}"}} {n}')
            out += ["# HELP mvp_http_request_duration_seconds HTTP request latency.", "# TYPE mvp_http_request_duration_seconds histogram"]
            for (method, route), row in sorted(self._latency.items()):
                labels = f'method="{esc(method)}",route="{esc(route)}"'
                for i, upper in enumerate(self.BUCKETS):
                    out.append(f'mvp_http_request_duration_seconds_bucket{{{labels},le="{upper}"}} {row[i]}')
                out.append(f'mvp_http_request_duration_seconds_bucket{{{labels},le="+Inf"}} {row[-1]}')
                out.append(f"mvp_http_request_duration_seconds_sum{{{labels}}} {row[-2]:.6f}")
                out.append(f"mvp_http_request_duration_seconds_count{{{labels}}} {row[-1]}")
            out += ["# HELP mvp_business_events_total Business workflow events.", "# TYPE mvp_business_events_total counter"]
            for name, n in sorted(self._events.items()):
                out.append(f'mvp_business_events_total{{event="{esc(name)}"}} {n}')
        out += ["# HELP mvp_app_info Running application version.", "# TYPE mvp_app_info gauge", f'mvp_app_info{{version="{esc(version)}"}} 1']
        return "\n".join(out) + "\n"


METRICS = Metrics()
_NAMED_GROUP = re.compile(r"\(\?P<(\w+)>[^)]*\)")


def route_label(route):
    """'api/orders/(?P<pk>[^/.]+)/deliver/$' -> 'api/orders/{pk}/deliver/' (readable and low-cardinality)."""
    return _NAMED_GROUP.sub(r"{\1}", route).strip("^$")[:80]




class MetricsMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/metrics":
            return HttpResponse(METRICS.render(settings.APP_VERSION), content_type="text/plain; version=0.0.4; charset=utf-8")
        start = time.perf_counter()
        status = 500
        try:
            response = self.get_response(request)
            status = response.status_code
            return response
        finally:
            match = getattr(request, "resolver_match", None)
            route = route_label(match.route) if match and match.route else "unmatched"  # URL pattern, not the raw path
            METRICS.observe(request.method, route, status, time.perf_counter() - start)
