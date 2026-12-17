variable "name_prefix" {
  type = string
}

variable "github_repo" {
  type        = string
  description = "owner/name of the GitHub repository allowed to deploy"
}

variable "branch" {
  type    = string
  default = "main"
}

variable "project_tag" {
  type = string
}

variable "region" {
  type = string
}
