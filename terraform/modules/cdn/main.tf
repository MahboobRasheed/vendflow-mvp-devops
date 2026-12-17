# CloudFront gives the demo a free HTTPS URL (https://dxxxx.cloudfront.net) with AWS's default certificate: no domain needed.
# Viewer -> CloudFront is HTTPS. CloudFront -> EC2 is plain HTTP over AWS's network, locked down by the security group
# (CloudFront IP ranges only) AND a secret header that nginx verifies. This is acceptable for a demo; production would use
# an ALB with an ACM certificate end-to-end.

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled" # dynamic app + auth cookies: nothing is cached at the edge
}

data "aws_cloudfront_origin_request_policy" "all_viewer" {
  name = "Managed-AllViewer" # forward Host, cookies, headers and query strings to the origin
}

resource "aws_cloudfront_distribution" "this" {
  enabled         = true
  is_ipv6_enabled = true
  comment         = "${var.name_prefix} demo"
  price_class     = "PriceClass_100"

  origin {
    origin_id   = "ec2"
    domain_name = var.origin_domain

    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "http-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 60
      origin_keepalive_timeout = 5
    }

    custom_header {
      name  = "X-Origin-Verify"
      value = var.origin_secret
    }
  }

  default_cache_behavior {
    target_origin_id         = "ec2"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
