# MeepleTable AWS Infrastructure (Terraform)

This directory declares the **Always Free–tier** AWS platform layer backing MeepleTable (`ap-south-1`, account `058264095790`):

- **Static Assets CDN:** Private S3 bucket (`meepletable-assets-058264095790`) + CloudFront OAC (`EYKLZ0WB6I6XY` → `d3oz0x0nryfxe9.cloudfront.net`)
- **Verified SQLite Backups:** Private S3 bucket (`meepletable-backups-058264095790`) with lifecycle rules (`backups/` 14d, `releases/` 3d) + event-driven Python 3.12 `PRAGMA integrity_check` Lambda (`meepletable-backup-verifier`)
- **Cold Match Archive:** DynamoDB `meepletable-matches` in **Provisioned Mode** (`5 RCU / 5 WCU` table + `5 RCU / 5 WCU` GSI `by-game` = `10/25` Always Free capacity units)
- **Observability:** CloudWatch Logs (7-day retention), 5-minute Node.js 22 synthetic canary Lambda (`meepletable-canary`) on EventBridge, 3 CloudWatch alarms, and SNS topic (`meepletable-alerts`)
- **Zero-SSH Delivery:** GitHub Actions OIDC provider + least-privilege `meepletable-github-deploy` role + EC2 SSM Instance Profile (`meepletable-ec2-profile`) + SSM Parameter Store (`/meepletable/*`)

## Adopting Existing Live Resources (`terraform import`)

Pass `alert_email` via a gitignored `terraform.tfvars` or `-var="alert_email=..."`:

```bash
cd deploy/infra
terraform init

terraform import aws_s3_bucket.backups meepletable-backups-058264095790
terraform import aws_s3_bucket.assets meepletable-assets-058264095790
terraform import aws_cloudfront_origin_access_control.assets E35HLV0UYHJOX6
terraform import aws_cloudfront_response_headers_policy.always_cors 5ccf9a86-dfe3-4cc7-a3fa-866e33db00cf
terraform import aws_cloudfront_distribution.assets EYKLZ0WB6I6XY
terraform import aws_dynamodb_table.matches meepletable-matches

terraform import aws_cloudwatch_log_group.app /meepletable/app
terraform import aws_cloudwatch_log_group.caddy /meepletable/caddy
terraform import aws_cloudwatch_log_group.canary /aws/lambda/meepletable-canary
terraform import aws_cloudwatch_log_group.backup_verifier /aws/lambda/meepletable-backup-verifier

terraform import aws_sns_topic.alerts arn:aws:sns:ap-south-1:058264095790:meepletable-alerts
terraform import aws_lambda_function.canary meepletable-canary
terraform import aws_lambda_function.backup_verifier meepletable-backup-verifier
terraform import aws_cloudwatch_event_rule.canary_5m meepletable-canary-5m

terraform import aws_cloudwatch_metric_alarm.canary_down MeepleTable-CanaryDown
terraform import aws_cloudwatch_metric_alarm.high_latency MeepleTable-HighLatency
terraform import aws_cloudwatch_metric_alarm.ec2_status_failed MeepleTable-EC2StatusFailed

terraform import aws_iam_role.ec2_role meepletable-ec2-role
terraform import aws_iam_instance_profile.ec2_profile meepletable-ec2-profile
terraform import aws_iam_openid_connect_provider.github arn:aws:iam::058264095790:oidc-provider/token.actions.githubusercontent.com
terraform import aws_iam_role.github_deploy meepletable-github-deploy
terraform import aws_iam_role.canary_role meepletable-canary-role
terraform import aws_iam_role.backup_verifier_role meepletable-backup-verifier-role
```

> **Note:** Check `.gitignore` to ensure `.terraform/`, `*.tfstate*`, `.build/`, and `terraform.tfvars` are never committed.
