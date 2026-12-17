variable "name_prefix" {
  type = string
}

variable "origin_domain" {
  type        = string
  description = "Public DNS name of the EC2 instance"
}

variable "origin_secret" {
  type      = string
  sensitive = true
}
