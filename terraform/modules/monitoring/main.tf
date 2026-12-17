# Cost-safety only (application monitoring is Prometheus/Grafana/Loki inside the cluster).
# Credits are included in the calculation, so the tracked amount is what would really be charged: on the Free plan it
# should stay at $0.00. The first two budgets per account are free.
resource "aws_budgets_budget" "zero_spend" {
  count        = var.enable_budget ? 1 : 0
  name         = "${var.name_prefix}-zero-spend"
  budget_type  = "COST"
  limit_amount = "1.0"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_types {
    include_credit = true
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }
}
