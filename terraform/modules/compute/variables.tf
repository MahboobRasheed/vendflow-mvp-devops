variable "name_prefix" {
  type = string
}

variable "region" {
  type = string
}

variable "project_tag" {
  type = string
}

variable "instance_type" {
  type        = string
  description = "Free Plan eligible type with enough RAM for Kubernetes + monitoring (m7i-flex.large 8 GB, c7i-flex.large 4 GB)"
  default     = "c7i-flex.large"
}

variable "disk_gb" {
  type    = number
  default = 30
}

variable "github_repo" {
  type        = string
  description = "owner/name of the PUBLIC GitHub repository the server fetches manifests from"
}

variable "ssm_prefix" {
  type        = string
  description = "SSM Parameter Store path holding configuration and secrets, e.g. /devops-mvp/demo"
}

variable "k3s_version" {
  type    = string
  default = "v1.31.4+k3s1"
}

variable "deploy_script_path" {
  type = string
}
