output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.assets.id
}

output "cloudfront_domain" {
  value = "https://${aws_cloudfront_distribution.assets.domain_name}"
}

output "github_deploy_role_arn" {
  value = aws_iam_role.github_deploy.arn
}

output "sns_alerts_topic_arn" {
  value = aws_sns_topic.alerts.arn
}

output "match_archive_table" {
  value = aws_dynamodb_table.matches.name
}

output "backup_bucket" {
  value = aws_s3_bucket.backups.bucket
}

output "assets_bucket" {
  value = aws_s3_bucket.assets.bucket
}
