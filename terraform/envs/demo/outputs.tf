output "app_url" {
  description = "HTTPS URL of the deployed demo (GitHub repository variable APP_URL)"
  value       = "https://${module.cdn.domain_name}"
}

output "grafana_url" {
  description = "Public (read-only) Grafana dashboard"
  value       = "https://${module.cdn.domain_name}/grafana/d/mvp-overview"
}

output "grafana_admin_password" {
  description = "Grafana admin login (user: admin). Read with: terraform output -raw grafana_admin_password"
  value       = module.app_config.grafana_admin_password
  sensitive   = true
}

output "demo_password" {
  description = "Password of the demo users (admin, sales, director, inventory, accounts). Read with: terraform output -raw demo_password"
  value       = module.app_config.demo_password
  sensitive   = true
}

output "github_role_arn" {
  description = "GitHub repository variable AWS_ROLE_ARN"
  value       = module.github_oidc.role_arn
}

output "aws_region" {
  description = "GitHub repository variable AWS_REGION"
  value       = var.region
}

output "instance_id" {
  value = module.compute.instance_id
}
