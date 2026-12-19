import json
import os
import sqlite3
import urllib.parse
import boto3

s3 = boto3.client("s3")
sns = boto3.client("sns")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")
TMP_DB = "/tmp/verify.sqlite"


def alert(subject: str, message: str) -> None:
    if not SNS_TOPIC_ARN:
        return
    sns.publish(TopicArn=SNS_TOPIC_ARN, Subject=subject[:100], Message=message)


def handler(event, _context):
    results = []
    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        key = urllib.parse.unquote_plus(record["s3"]["object"]["key"])
        size = int(record["s3"]["object"].get("size", 0))

        if os.path.exists(TMP_DB):
            os.remove(TMP_DB)

        try:
            s3.download_file(bucket, key, TMP_DB)
            conn = sqlite3.connect(TMP_DB)
            cur = conn.cursor()
            integrity = cur.execute("PRAGMA integrity_check;").fetchone()[0]
            tables = {
                row[0]
                for row in cur.execute(
                    "SELECT name FROM sqlite_master WHERE type='table';"
                ).fetchall()
            }
            guests = cur.execute("SELECT COUNT(*) FROM guests;").fetchone()[0] if "guests" in tables else 0
            rooms = cur.execute("SELECT COUNT(*) FROM rooms;").fetchone()[0] if "rooms" in tables else 0
            conn.close()

            entry = {
                "event": "backup_verified",
                "bucket": bucket,
                "key": key,
                "sizeBytes": size,
                "integrityCheck": integrity,
                "guests": guests,
                "rooms": rooms,
            }
            print(json.dumps(entry))
            results.append(entry)

            if integrity != "ok":
                alert(
                    "MeepleTable Backup Integrity FAILED",
                    f"Backup s3://{bucket}/{key} failed PRAGMA integrity_check: {integrity}",
                )
        except Exception as exc:
            err_entry = {
                "event": "backup_verify_error",
                "bucket": bucket,
                "key": key,
                "error": str(exc),
            }
            print(json.dumps(err_entry))
            alert(
                "MeepleTable Backup Verifier Error",
                f"Failed to verify s3://{bucket}/{key}: {exc}",
            )
            raise
        finally:
            if os.path.exists(TMP_DB):
                os.remove(TMP_DB)

    return {"verified": len(results), "results": results}
