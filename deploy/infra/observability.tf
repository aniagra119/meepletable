# CloudWatch Log Groups (strictly 7-day retention to stay well inside 5 GB Free Tier)
resource "aws_cloudwatch_log_group" "app" {
  name              = "/meepletable/app"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "caddy" {
  name              = "/meepletable/caddy"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "canary" {
  name              = "/aws/lambda/meepletable-canary"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "backup_verifier" {
  name              = "/aws/lambda/meepletable-backup-verifier"
  retention_in_days = 7
}

# SNS Alerts Topic (routed to a dedicated Gmail plus-address + label)
resource "aws_sns_topic" "alerts" {
  name = "meepletable-alerts"
}

resource "aws_sns_topic_subscription" "alerts_email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# Package Lambda Sources
data "archive_file" "canary_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../lambdas/canary"
  output_path = "${path.module}/.build/canary.zip"
}

data "archive_file" "backup_verifier_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../lambdas/backup-verifier"
  output_path = "${path.module}/.build/backup-verifier.zip"
}

# Lambda #1: Synthetic Health & Metrics Canary (EventBridge every 5 min)
resource "aws_lambda_function" "canary" {
  function_name    = "meepletable-canary"
  role             = aws_iam_role.canary_role.arn
  handler          = "index.handler"
  runtime          = "nodejs22.x"
  memory_size      = 128
  timeout          = 10
  filename         = data.archive_file.canary_zip.output_path
  source_code_hash = data.archive_file.canary_zip.output_base64sha256

  environment {
    variables = {
      TARGET_URL = "https://${var.domain}"
    }
  }

  depends_on = [aws_cloudwatch_log_group.canary]
}

resource "aws_cloudwatch_event_rule" "canary_5m" {
  name                = "meepletable-canary-5m"
  schedule_expression = "rate(5 minutes)"
}

resource "aws_cloudwatch_event_target" "canary_target" {
  rule = aws_cloudwatch_event_rule.canary_5m.name
  arn  = aws_lambda_function.canary.arn
}

resource "aws_lambda_permission" "allow_eventbridge_canary" {
  statement_id  = "AllowEventBridgeInvokeCanary"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.canary.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.canary_5m.arn
}

# Lambda #2: Event-Driven SQLite Backup Integrity Verifier (S3 ObjectCreated)
resource "aws_lambda_function" "backup_verifier" {
  function_name    = "meepletable-backup-verifier"
  role             = aws_iam_role.backup_verifier_role.arn
  handler          = "lambda_function.handler"
  runtime          = "python3.12"
  memory_size      = 256
  timeout          = 30
  filename         = data.archive_file.backup_verifier_zip.output_path
  source_code_hash = data.archive_file.backup_verifier_zip.output_base64sha256

  depends_on = [aws_cloudwatch_log_group.backup_verifier]
}

resource "aws_lambda_permission" "allow_s3_backup_verifier" {
  statement_id  = "AllowS3InvokeBackupVerifier"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.backup_verifier.function_name
  principal     = "s3.amazonaws.com"
  source_arn    = aws_s3_bucket.backups.arn
}

# CloudWatch Alarms (3/10 Always Free)
resource "aws_cloudwatch_metric_alarm" "canary_down" {
  alarm_name          = "MeepleTable-CanaryDown"
  alarm_description   = "Synthetic health check failed for ${var.domain}"
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  dimensions          = { FunctionName = aws_lambda_function.canary.function_name }
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "high_latency" {
  alarm_name          = "MeepleTable-HighLatency"
  alarm_description   = "Canary duration exceeded 2500ms across two checks"
  namespace           = "AWS/Lambda"
  metric_name         = "Duration"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 2
  threshold           = 2500
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  dimensions          = { FunctionName = aws_lambda_function.canary.function_name }
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "ec2_status_failed" {
  alarm_name          = "MeepleTable-EC2StatusFailed"
  alarm_description   = "EC2 system or instance status check failed"
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed"
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  dimensions          = { InstanceId = var.ec2_instance_id }
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
