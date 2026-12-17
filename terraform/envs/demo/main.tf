locals {
  name_prefix = "${var.project}-${var.environment}"
  ssm_prefix  = "/${var.project}/${var.environment}"
}

module "compute" {
  source             = "../../modules/compute"
  name_prefix        = local.name_prefix
  region             = var.region
  project_tag        = var.project
  instance_type      = var.instance_type
  github_repo        = var.github_repo
  ssm_prefix         = local.ssm_prefix
  deploy_script_path = "${path.module}/../../../scripts/deploy-entry.sh"
}

module "cdn" {
  source        = "../../modules/cdn"
  name_prefix   = local.name_prefix
  origin_domain = module.compute.public_dns
  origin_secret = module.app_config.origin_verify_secret
}

module "app_config" {
  source     = "../../modules/app_config"
  ssm_prefix = local.ssm_prefix
  public_host = module.cdn.domain_name
}

module "github_oidc" {
  source      = "../../modules/github_oidc"
  name_prefix = local.name_prefix
  region      = var.region
  github_repo = var.github_repo
  project_tag = var.project
}

module "monitoring" {
  source        = "../../modules/monitoring"
  name_prefix   = local.name_prefix
  alert_email   = var.alert_email
  enable_budget = var.enable_budget
}
