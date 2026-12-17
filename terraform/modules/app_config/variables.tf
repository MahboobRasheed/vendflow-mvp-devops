variable "ssm_prefix" {
  type = string
}

variable "public_host" {
  type        = string
  description = "CloudFront domain name (no scheme)"
}
