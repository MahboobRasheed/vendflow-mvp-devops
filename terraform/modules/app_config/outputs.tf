output "origin_verify_secret" {
  value     = random_password.origin_verify.result
  sensitive = true
}

output "grafana_admin_password" {
  value     = random_password.grafana_admin.result
  sensitive = true
}

output "demo_password" {
  value     = random_password.demo_password.result
  sensitive = true
}
