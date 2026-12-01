output "site_url" { value = "https://${var.domain}" }
output "s3_bucket" { value = aws_s3_bucket.site.bucket }
output "cloudfront_distribution_id" { value = aws_cloudfront_distribution.site.id }
output "deploy_role_arn" { value = aws_iam_role.deploy.arn }
output "cloudfront_domain" { value = aws_cloudfront_distribution.site.domain_name }
output "cert_validation_records" {
  value = [for o in aws_acm_certificate.site.domain_validation_options : { type = o.resource_record_type, name = o.resource_record_name, target = o.resource_record_value }]
}
output "certificate_arn" { value = aws_acm_certificate.site.arn }
