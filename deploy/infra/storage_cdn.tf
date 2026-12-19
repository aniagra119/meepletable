# Private S3 Bucket for Hot SQLite Backups & CI Release Tarballs
resource "aws_s3_bucket" "backups" {
  bucket = var.backup_bucket_name
}

resource "aws_s3_bucket_public_access_block" "backups" {
  bucket                  = aws_s3_bucket.backups.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id

  rule {
    id     = "expire-sqlite-backups-14d"
    status = "Enabled"
    filter { prefix = "backups/" }
    expiration { days = 14 }
  }

  rule {
    id     = "expire-ci-releases-3d"
    status = "Enabled"
    filter { prefix = "releases/" }
    expiration { days = 3 }
  }
}

resource "aws_s3_bucket_notification" "verify_sqlite_backups" {
  bucket = aws_s3_bucket.backups.id

  lambda_function {
    id                  = "VerifySqliteBackups"
    lambda_function_arn = aws_lambda_function.backup_verifier.arn
    events              = ["s3:ObjectCreated:*"]
    filter_prefix       = "backups/"
    filter_suffix       = ".sqlite"
  }

  depends_on = [aws_lambda_permission.allow_s3_backup_verifier]
}

# Private S3 Origin Bucket for Immutable Static Game Art & Foley SFX
resource "aws_s3_bucket" "assets" {
  bucket = var.assets_bucket_name
}

resource "aws_s3_bucket_public_access_block" "assets" {
  bucket                  = aws_s3_bucket.assets.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_policy" "assets_oac" {
  bucket = aws_s3_bucket.assets.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowCloudFrontServicePrincipalReadOnly"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.assets.arn}/*"
      Condition = {
        StringEquals = {
          "AWS:SourceArn" = aws_cloudfront_distribution.assets.arn
        }
      }
    }]
  })
}

# CloudFront Origin Access Control (SigV4) + Always Free Edge CDN
resource "aws_cloudfront_origin_access_control" "assets" {
  name                              = "meepletable-assets-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

resource "aws_cloudfront_response_headers_policy" "always_cors" {
  name    = "meepletable-always-cors"
  comment = "Always send ACAO * for static art and SFX (fixes Web Audio fetch CORS)"

  cors_config {
    access_control_allow_credentials = false
    origin_override                  = true

    access_control_allow_headers {
      items = ["*"]
    }

    access_control_allow_methods {
      items = ["GET", "HEAD", "OPTIONS"]
    }

    access_control_allow_origins {
      items = ["*"]
    }
  }
}

resource "aws_cloudfront_distribution" "assets" {
  enabled             = true
  comment             = "MeepleTable static game art and SFX CDN (Always Free tier)"
  http_version        = "http2and3"
  price_class         = "PriceClass_All"
  is_ipv6_enabled     = true

  origin {
    domain_name              = aws_s3_bucket.assets.bucket_regional_domain_name
    origin_id                = "s3-assets"
    origin_access_control_id = aws_cloudfront_origin_access_control.assets.id
  }

  default_cache_behavior {
    target_origin_id           = "s3-assets"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.always_cors.id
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

# SSM Parameter Store Runtime Configuration (Standard Tier — Free)
resource "aws_ssm_parameter" "runtime" {
  for_each = {
    "/meepletable/domain"              = var.domain
    "/meepletable/public_base_url"     = "https://${var.domain}"
    "/meepletable/cdn_url"             = "https://${aws_cloudfront_distribution.assets.domain_name}"
    "/meepletable/backup_bucket"       = aws_s3_bucket.backups.bucket
    "/meepletable/assets_bucket"       = aws_s3_bucket.assets.bucket
    "/meepletable/match_archive_table" = aws_dynamodb_table.matches.name
  }

  name  = each.key
  type  = "String"
  value = each.value
}
