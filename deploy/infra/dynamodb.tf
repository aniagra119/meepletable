# Provisioned Mode Always Free forever: 5 RCU / 5 WCU table + 5 RCU / 5 WCU GSI (10/25 free units)
resource "aws_dynamodb_table" "matches" {
  name           = var.match_archive_table_name
  billing_mode   = "PROVISIONED"
  read_capacity  = 5
  write_capacity = 5
  hash_key       = "matchId"

  attribute {
    name = "matchId"
    type = "S"
  }

  attribute {
    name = "gameId"
    type = "S"
  }

  attribute {
    name = "finishedAt"
    type = "N"
  }

  global_secondary_index {
    name            = "by-game"
    hash_key        = "gameId"
    range_key       = "finishedAt"
    projection_type = "ALL"
    read_capacity   = 5
    write_capacity  = 5
  }
}
