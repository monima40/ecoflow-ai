#!/usr/bin/env python3
"""Export raw water readings from the existing EcoFlow MongoDB database.

This script contains no credentials and no new database configuration. It reads
the same ``MONGODB_URI`` environment variable used by ``backend/config/db.js``.
The exported fields come from ``backend/models/WaterReading.js`` and Mongoose's
automatic ``timestamps`` option; no database field names are invented here.
"""

from __future__ import annotations

import argparse
import csv
import os
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

ML_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = ML_DIR.parent

DEFAULT_OUTPUT = ML_DIR / "datasets" / "raw" / "mongo_readings.csv"
COLLECTION_NAME = "waterreadings"

# The MongoDB Node driver used by Mongoose falls back to "test" when the
# connection URI has no database path. Mirror that default so this script reads
# the same database as the backend. This is a driver default, not a credential.
DEFAULT_MONGO_DATABASE = "test"

# Verified from backend/models/WaterReading.js and mongoose { timestamps: true }.
EXPORT_FIELDS = [
    "_id",
    "factoryId",
    "recordedBy",
    "ph",
    "temperature",
    "turbidity",
    "recordedAt",
    "source",
    "createdAt",
    "updatedAt",
]

# The root .env is the file that currently holds MONGODB_URI. The backend/.env
# is checked as a fallback without creating another MongoDB configuration.
ENV_FILES = (PROJECT_ROOT / ".env", PROJECT_ROOT / "backend" / ".env")
_ENV_ASSIGNMENT = re.compile(
    r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$"
)


def _read_env_file(path: Path) -> Dict[str, str]:
    """Read simple KEY=VALUE lines from a .env file.

    This uses the standard library only, so no extra dotenv package is needed.
    Quotes around values are removed. Values are never printed by this script.
    """
    values: Dict[str, str] = {}
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return values

    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        match = _ENV_ASSIGNMENT.match(stripped)
        if not match:
            continue
        key, raw_value = match.groups()
        value = raw_value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        values[key] = value
    return values


def load_mongodb_uri() -> str:
    """Return MONGODB_URI from the existing environment configuration."""
    uri = os.environ.get("MONGODB_URI", "").strip()
    if uri:
        return uri

    for env_file in ENV_FILES:
        uri = _read_env_file(env_file).get("MONGODB_URI", "").strip()
        if uri:
            return uri

    raise RuntimeError(
        "MONGODB_URI was not found. Set it in the root .env file (the same "
        "variable used by backend/config/db.js) or in your shell environment."
    )


def _safe_error(error: Exception, uri: Optional[str] = None) -> str:
    """Remove credentials/URI text from an error before showing it."""
    message = str(error) or error.__class__.__name__
    if uri:
        message = message.replace(uri, "<mongodb-uri>")
    message = re.sub(r"(mongodb(?:\+srv)?://)[^@\s]+@", r"\1<credentials>@", message)
    return message


def fetch_documents(uri: str, limit: Optional[int]) -> List[Dict[str, Any]]:
    """Fetch raw documents from the same database the backend uses.

    If the URI contains a database path, PyMongo uses it. If it does not, the
    backend's MongoDB Node driver uses ``test``; this script now does the same.
    """
    try:
        from pymongo import MongoClient
        from pymongo.errors import ConfigurationError
    except ImportError as exc:
        raise RuntimeError("pymongo is not installed. Run: pip install pymongo") from exc

    client = None
    try:
        client = MongoClient(uri, serverSelectionTimeoutMS=10000)
        try:
            database = client.get_default_database()
        except ConfigurationError:
            # Backend URI has no database path: Mongoose/MongoDB driver uses test.
            database = client[DEFAULT_MONGO_DATABASE]

        collection = database[COLLECTION_NAME]
        cursor = collection.find({}).sort("recordedAt", -1)
        if limit is not None:
            cursor = cursor.limit(limit)
        return list(cursor)
    finally:
        if client is not None:
            client.close()


def _serialize(value: Any) -> str:
    """Convert MongoDB/BSON values into CSV-friendly strings."""
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def write_csv(documents: List[Dict[str, Any]], output_path: Path) -> None:
    """Write documents to CSV, keeping known fields first.

    Any extra field that appears in MongoDB is appended instead of being
    silently lost, so the raw export stays faithful to the source data.
    """
    output_path.parent.mkdir(parents=True, exist_ok=True)
    extra_fields = sorted(
        {key for document in documents for key in document if key not in EXPORT_FIELDS}
    )
    fieldnames = EXPORT_FIELDS + extra_fields

    with output_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for document in documents:
            writer.writerow(
                {field: _serialize(document.get(field)) for field in fieldnames}
            )


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Export waterreadings from MongoDB to datasets/raw/mongo_readings.csv"
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Optional maximum number of readings to export (newest first).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"Output CSV path (default: {DEFAULT_OUTPUT}).",
    )
    args = parser.parse_args(argv)

    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be a positive whole number")

    uri: Optional[str] = None
    try:
        uri = load_mongodb_uri()
        documents = fetch_documents(uri, args.limit)
        write_csv(documents, args.output)
    except Exception as exc:
        print(f"Export failed: {_safe_error(exc, uri)}")
        return 1

    if not documents:
        print(f"No readings found in '{COLLECTION_NAME}'. Wrote header-only CSV: {args.output}")
    else:
        print(f"Exported {len(documents)} reading(s) to {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
