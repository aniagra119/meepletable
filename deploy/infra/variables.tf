variable "aws_region" {
  description = "Primary AWS region for MeepleTable resources"
  type        = string
  default     = "ap-south-1"
}

variable "aws_account_id" {
  description = "AWS account ID"
  type        = string
  default     = "058264095790"
}

variable "ec2_instance_id" {
  description = "EC2 instance ID running Docker Compose (Fastify + Caddy)"
  type        = string
  default     = "i-00156e982885b97b1"
}

variable "ec2_security_group_id" {
  description = "Security group attached to the EC2 instance"
  type        = string
  default     = "sg-09939135715e232d6"
}

variable "domain" {
  description = "Public DuckDNS domain serving MeepleTable"
  type        = string
  default     = "rollnight.duckdns.org"
}

variable "github_repo" {
  description = "GitHub repository permitted to assume the OIDC deploy role"
  type        = string
  default     = "aniagra119/meepletable"
}

variable "github_oidc_sub_prefix" {
  description = "Immutable GitHub OIDC subject prefix (owner@id/repo@id)"
  type        = string
  default     = "repo:aniagra119@101798655/meepletable@1502245068"
}

variable "alert_email" {
  description = "Email endpoint subscribed to the SNS alerts topic (set via tfvars; never commit personal addresses)"
  type        = string
}

variable "backup_bucket_name" {
  description = "S3 bucket storing hot SQLite backups and CI release tarballs"
  type        = string
  default     = "meepletable-backups-058264095790"
}

variable "assets_bucket_name" {
  description = "Private S3 origin bucket backing CloudFront for /art and /sfx static assets"
  type        = string
  default     = "meepletable-assets-058264095790"
}

variable "match_archive_table_name" {
  description = "DynamoDB table name for cold match archives (Provisioned Always Free tier)"
  type        = string
  default     = "meepletable-matches"
}
