variable "region" {
  type    = string
  default = "us-east-1"
}

variable "project" {
  type    = string
  default = "devops-mvp"
}

variable "environment" {
  type    = string
  default = "demo"
}

variable "github_repo" {
  type        = string
  description = "owner/name of the PUBLIC GitHub repository that may deploy, e.g. YOUR-GITHUB-USER/devops-mvp"
}

variable "instance_type" {
  type    = string
  default = "c7i-flex.large"

  validation {
    condition     = contains(["m7i-flex.large", "c7i-flex.large"], var.instance_type)
    error_message = "Kubernetes + monitoring needs more than 2 GB RAM. Use a Free Plan eligible type: c7i-flex.large (4 GB) or m7i-flex.large (8 GB)."
  }
}

variable "alert_email" {
  type        = string
  description = "Receives CloudWatch alarm and budget emails"
}

variable "enable_budget" {
  type    = bool
  default = true
}
