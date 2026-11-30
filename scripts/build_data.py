#!/usr/bin/env python3
"""Build privacy-preserving FSA-level animation data from an EnerGuide extract.

Usage:
    python scripts/build_data.py /path/to/ENERGU.csv /path/to/CA.zip

The input CSV is intentionally excluded from the published repository. Only
aggregated annual FSA counts and GeoNames centroids are exported. Solar counts
are synthetic UI placeholders because the input does not contain solar data.
"""

import csv
import hashlib
import json
import sys
import zipfile
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

YEARS = list(range(2015, 2026))
TYPES = ("retrofit", "new_home", "heat_pump", "solar_demo")
OUTPUT = Path(__file__).resolve().parent.parent / "dist" / "data"


def geonames_centroids(zip_file):
    positions = {}
    with zipfile.ZipFile(zip_file) as archive:
        with archive.open("CA.txt") as stream:
            for line in stream:
                row = line.decode("utf-8").rstrip("\n").split("\t")
                if len(row) < 12:
                    continue
                try:
                    positions[row[1].strip().upper()] = {
                        "place": row[2],
                        "province": row[4],
                        "lat": round(float(row[9]), 5),
                        "lon": round(float(row[10]), 5),
                        "accuracy": int(row[11]),
                    }
                except (ValueError, IndexError):
                    continue
    return positions


def generate(input_csv, centroids_zip):
    positions = geonames_centroids(centroids_zip)
    annual = defaultdict(lambda: defaultdict(Counter))
    source_types = Counter()
    omitted = Counter()
    houses = set()
    records_read = 0

    with open(input_csv, encoding="utf-8-sig", newline="") as file:
        for record in csv.DictReader(file):
            records_read += 1
            house_id = record["HOUSEID"].strip()
            record_type = record["RECORD_TYPE"].strip()
            fsa = record["FSA"].strip().upper()
            current_date = record["LATEST_ASSESSMENT_DATE"].strip()

            if record_type not in ("retrofit", "new_home"):
                omitted["unknown_record_type"] += 1
                continue
            if record["QUALIFIES_ANY"] != "True":
                omitted["not_qualified"] += 1
                continue
            try:
                year = int(current_date[:4])
            except ValueError:
                omitted["invalid_year"] += 1
                continue
            if year not in YEARS:
                omitted["outside_years"] += 1
                continue
            if house_id in houses:
                omitted["duplicate_house_id"] += 1
                continue
            houses.add(house_id)
            source_types[record_type] += 1
            if record_type == "retrofit" and record["HEAT_PUMP_ADDED"] == "True":
                source_types["heat_pump"] += 1

            if not fsa or fsa not in positions:
                omitted["missing_fsa_centroid"] += 1
                continue
            annual[fsa][year][record_type] += 1
            if record_type == "retrofit" and record["HEAT_PUMP_ADDED"] == "True":
                annual[fsa][year]["heat_pump"] += 1

    # A small, deterministic synthetic solar layer is included exclusively to
    # demonstrate the fourth icon. It is never counted as observed evidence.
    for fsa, by_year in annual.items():
        for year, counts in by_year.items():
            baseline = counts["new_home"] * 0.105 + counts["retrofit"] * 0.038
            digest = hashlib.sha256(f"{fsa}-{year}-solar".encode()).digest()
            fraction = int.from_bytes(digest[:4], "big") / (2**32)
            counts["solar_demo"] = max(0, int(baseline + fraction * 0.99))

    features = []
    totals = Counter()
    for fsa in sorted(annual):
        position = positions[fsa]
        values = [[annual[fsa][year][typ] for typ in TYPES] for year in YEARS]
        for row in values:
            totals.update(dict(zip(TYPES, row)))
        features.append({
            "type": "Feature",
            "geometry": {
                "type": "Point",
                "coordinates": [position["lon"], position["lat"]],
            },
            "properties": {
                "fsa": fsa,
                "name": position["place"],
                "province": position["province"],
                "geo_accuracy": position["accuracy"],
                "years": values,
            },
        })

    output = {
        "type": "FeatureCollection",
        "name": "Canadian documented building upgrades and illustrative solar activity",
        "metadata": {
            "years": YEARS,
            "types": TYPES,
            "source_rows": records_read,
            "source_unique_qualified": sum(source_types[t] for t in ("retrofit", "new_home")),
            "mapped_qualified_records": totals["retrofit"] + totals["new_home"],
            "unmapped_records": omitted["missing_fsa_centroid"],
            "original_types": dict(source_types),
            "mapped_totals": dict(totals),
            "number_of_fsas": len(features),
            "data_start": "2015",
            "data_end": "2025",
            "date_field": "LATEST_ASSESSMENT_DATE",
            "source": "User-provided prepared EnerGuide homes extract",
            "postal_code_coordinates": "GeoNames Canada FSA coordinates (CC BY 4.0)",
            "geo_credit": "https://www.geonames.org/",
            "solar_warning": "Solar numbers are deterministic illustrative placeholders, NOT source observations.",
            "timing_warning": "Yearly records are animated smoothly; within-year timing is illustrative.",
            "geography_warning": "Markers represent approximate FSA locations, not household coordinates.",
            "created": str(date.today()),
        },
        "features": features,
    }

    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "fsa-events.geojson").write_text(
        json.dumps(output, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps({
        "source_rows": records_read,
        "mapped_fsas": len(features),
        "mapped_totals": dict(totals),
        "omitted": dict(omitted),
        "output": str(OUTPUT / "fsa-events.geojson"),
    }, indent=2))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python scripts/build_data.py PREPARED_ENERGUIDE.csv CA.zip")
    generate(sys.argv[1], sys.argv[2])
