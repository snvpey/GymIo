#!/usr/bin/env python3
"""GYM-198. Writes the exercise catalog installed with the app (frontend/src/data/exerciseCatalog.json).

Run it before each app release, so the shipped copy is close to the backend's catalog:

    DATABASE_URL=postgresql://user:password@host:5432/postgres python3 tools/exercise-catalog/export_catalog.py

It runs catalog.sql with psql. --input FILE reads the JSON that catalog.sql returns instead (one
{"catalog": {...}} row, or the catalog object itself), when the query was run elsewhere.

The version is computed like ExerciseService.catalogVersion on the backend: when both match, the
app does not download the catalog again after install. If they ever differ, the app downloads it
once, nothing breaks.
"""

import argparse
import hashlib
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SQL = pathlib.Path(__file__).with_name("catalog.sql")
OUTPUT = ROOT / "frontend" / "src" / "data" / "exerciseCatalog.json"


def java_text(value):
    """String.valueOf in Java: null is written "null"."""
    return "null" if value is None else str(value)


def catalog_version(exercises):
    digest = hashlib.sha256()
    for exercise in exercises:
        line = "|".join(
            [
                java_text(exercise["id"]),
                java_text(exercise["code"]),
                java_text(exercise["name"]),
                java_text(exercise["movementType"]),
                "".join(profile + "," for profile in sorted(exercise["measurementProfiles"])),
                "".join(
                    target + ","
                    for target in sorted(m["muscleCode"] + ":" + m["role"] for m in exercise["muscles"])
                ),
                java_text(exercise["photoUrl"]),
                java_text(exercise["videoUrl"]),
                java_text(exercise["mediaAttribution"]),
            ]
        )
        digest.update((line + "\n").encode("utf-8"))
    return digest.hexdigest()[:16]


def load_from_database():
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("DATABASE_URL is not set (postgresql://user:password@host:port/database).")
    result = subprocess.run(
        ["psql", url, "-At", "-v", "ON_ERROR_STOP=1", "-f", str(SQL)],
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(result.stdout)


def load_from_file(path):
    text = pathlib.Path(path).read_text(encoding="utf-8")
    start = text.find("[{") if "[{" in text else text.find("{")
    data, _ = json.JSONDecoder().raw_decode(text[start:])
    if isinstance(data, list):
        data = data[0]
    return data.get("catalog", data)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--input", help="JSON returned by catalog.sql, instead of running psql")
    args = parser.parse_args()

    catalog = load_from_file(args.input) if args.input else load_from_database()
    exercises = catalog["exercises"]
    muscles = catalog["muscles"]
    # The id order is part of the version, like Sort.by("id") on the backend.
    if [e["id"] for e in exercises] != sorted(e["id"] for e in exercises):
        sys.exit("Exercises are not ordered by id.")

    payload = {"version": catalog_version(exercises), "exercises": exercises, "muscles": muscles}
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{OUTPUT.relative_to(ROOT)}: {len(exercises)} exercises, {len(muscles)} muscles, version {payload['version']}")


if __name__ == "__main__":
    main()
