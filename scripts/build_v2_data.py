#!/usr/bin/env python3
"""Convert the approved 2015–2025 analysis CSV handoff into static V2 map assets.

Uses only Python's standard library. Source CSVs and the private record audit are
never published; dist/data receives only aggregated FSA and national counts.
Run from the project root: python3 scripts/build_v2_data.py
"""

from __future__ import annotations

import argparse
import csv
import json
import re
from collections import defaultdict
from pathlib import Path

YEARS = list(range(2015, 2026))
FSA_FIELDS = (
    "retrofit_homes",
    "new_efficient_homes",
    "heat_pump_homes_energuide",
    "rooftop_solar_installations_energuide",
    "high_performance_buildings",
)
FSA_REQUIRED = set(FSA_FIELDS) | {
    "fsa", "year", "high_performance_residential_units",
    "unique_qualifying_homes", "high_perf_buildings_inferred_fsa",
    "high_perf_units_inferred_fsa",
}
NATIONAL_FIELDS = (
    "unique_qualifying_homes", "retrofit_homes", "new_efficient_homes",
    "high_performance_residential_units", "high_performance_buildings",
    "heat_pumps_installed_national", "rooftop_solar_installations_energuide",
)
FSA_PATTERN = re.compile(r"^[ABCEGHJKLMNPRSTVXY][0-9][A-Z]$")


def read_rows(path: Path, required: set[str]) -> list[dict[str, str]]:
    if not path.is_file():
        raise FileNotFoundError(f"Missing required analysis export: {path}")
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if not reader.fieldnames or not required <= set(reader.fieldnames):
            missing = sorted(required - set(reader.fieldnames or []))
            raise ValueError(f"{path.name}: required headers missing: {missing}")
        return list(reader)


def annual_value(row: dict[str, str], field: str, where: str) -> int:
    raw = row.get(field, "").strip()
    if not re.fullmatch(r"\d+", raw):
        raise ValueError(f"{where}: {field} must be a nonnegative integer; got {raw!r}")
    return int(raw)


def output_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def load_fsa_reference(path: Path) -> dict[str, dict]:
    ref = json.loads(path.read_text(encoding="utf-8"))
    reference = {}
    for feature in ref.get("features", []):
        props = feature.get("properties", {})
        fsa = str(props.get("fsa", "")).upper()
        geom = feature.get("geometry", {})
        coords = geom.get("coordinates", [])
        if FSA_PATTERN.fullmatch(fsa) and geom.get("type") == "Point" and len(coords) >= 2:
            reference[fsa] = {
                "coordinates": [float(coords[0]), float(coords[1])],
                "name": props.get("name") or fsa,
                "province": props.get("province") or "",
            }
    if not reference:
        raise ValueError(f"No valid FSA point coordinates in {path}")
    return reference


def build_fsa(rows: list[dict[str, str]], reference: dict[str, dict], manifest: dict) -> tuple[dict, dict]:
    by_fsa = defaultdict(lambda: [[0] * len(FSA_FIELDS) for _ in YEARS])
    seen = set()
    annual_map_totals = defaultdict(lambda: defaultdict(int))
    for row in rows:
        fsa = row["fsa"].strip().upper().replace(" ", "")
        where = f"FSA {fsa}, year {row['year']}"
        if not FSA_PATTERN.fullmatch(fsa):
            raise ValueError(f"Invalid FSA: {where}")
        year = int(row["year"])
        if year not in YEARS or (fsa, year) in seen:
            raise ValueError(f"Invalid or repeated FSA-year: {where}")
        seen.add((fsa, year))
        for field in FSA_REQUIRED - {"fsa", "year"}:
            annual_map_totals[year][field] += annual_value(row, field, where)
        by_fsa[fsa][year - YEARS[0]] = [annual_value(row, f, where) for f in FSA_FIELDS]

    missing = sorted(set(by_fsa) - set(reference))
    if missing:
        examples = ", ".join(missing[:20])
        raise ValueError(
            f"{len(missing)} FSA(s) lack coordinates in the reference ({examples}). "
            "Update map_assets/fsa_reference.geojson. Records are NOT silently dropped."
        )

    features = []
    for fsa, years in sorted(by_fsa.items()):
        ref = reference[fsa]
        features.append({
            "type": "Feature", "geometry": {"type": "Point", "coordinates": ref["coordinates"]},
            "properties": {"fsa": fsa, "name": ref["name"], "province": ref["province"], "years": years},
        })
    metadata = {
        "years": YEARS,
        "types": ["retrofit", "new_home", "heat_pump", "rooftop_solar", "high_performance_building"],
        "number_of_fsas": len(features),
        "schema_version": "2.0",
        "data_version": manifest.get("data_version", "unversioned"),
        "data_start": "2015", "data_end": "2025",
        "source": "Validated annual FSA aggregation from supplied analysis_export",
        "categories_overlap": True,
        "unit_note": "Unique qualifying homes are not the sum of mapped technology counts",
        "within_year_timing": "visual interpolation, not exact installation day",
    }
    return {"type": "FeatureCollection", "name": "Canada's Clean Energy Build-Out", "metadata": metadata,
            "features": features}, annual_map_totals


def build_national(rows: list[dict[str, str]], map_totals: dict) -> dict:
    if len(rows) != len(YEARS):
        raise ValueError("national_annual.csv must have exactly eleven rows (2015–2025)")
    by_year = {}
    for row in rows:
        year = int(row["year"])
        if year in by_year or year not in YEARS:
            raise ValueError(f"Repeated or invalid national annual year: {year}")
        record = {"year": year}
        for field in NATIONAL_FIELDS:
            record[field] = annual_value(row, field, f"National year {year}")
        record["heat_pump_national_data_status"] = row.get("heat_pump_national_data_status", "")
        by_year[year] = record
    if sorted(by_year) != YEARS:
        raise ValueError("National years are incomplete")
    for year in YEARS:
        national = by_year[year]
        for field in ("unique_qualifying_homes", "rooftop_solar_installations_energuide",
                      "high_performance_buildings", "high_performance_residential_units"):
            if national[field] < map_totals[year][field]:
                raise ValueError(f"{year} {field}: mapped count exceeds national count")
    return {"schema_version": "2.0", "rows": [by_year[y] for y in YEARS]}


def build_featured(path: Path) -> list[dict]:
    if not path.exists():
        return []
    sites=[]
    for i, row in enumerate(read_rows(path, {"site_id", "site_name", "latitude", "longitude"})):
        lat, lon = float(row["latitude"]), float(row["longitude"])
        if not (40 <= lat <= 84 and -142 <= lon <= -50):
            raise ValueError(f"Featured site row {i+2}: coordinates outside Canada bounding range")
        sites.append({
            "name": row["site_name"], "center": [lat,lon],
            "kind": row.get("description", "Featured building"),
            "description": row.get("description", ""),
            "photo": row.get("photo_url", ""), "story_url": row.get("story_url", ""),
        })
    return sites


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--analysis-dir", type=Path, default=root / "analysis_export")
    parser.add_argument("--reference", type=Path, default=root / "map_assets" / "fsa_reference.geojson")
    parser.add_argument("--allow-unlocated", action="store_true",
                        help="Keep source FSA totals national but omit FSAs without verified coordinates")
    args = parser.parse_args()
    analysis = args.analysis_dir
    manifest_path = analysis / "data_manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError("Missing analysis_export/data_manifest.json")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    # The old GeoJSON can provide coordinates during development, but a complete
    # national FSA reference is needed to map new NL/YT rows accurately.
    reference_path = args.reference if args.reference.exists() else root / "dist" / "data" / "fsa-events.geojson"
    reference = load_fsa_reference(reference_path)
    fsa_rows = read_rows(analysis / "fsa_annual.csv", FSA_REQUIRED)
    national_rows = read_rows(analysis / "national_annual.csv", set(NATIONAL_FIELDS) | {"year"})
    source_fsas = {row["fsa"].strip().upper() for row in fsa_rows}
    unlocated = sorted(source_fsas - set(reference))
    if unlocated and not args.allow_unlocated:
        raise ValueError(
            f"{len(unlocated)} source FSAs lack reliable coordinates; add them to "
            "map_assets/fsa_reference.geojson or explicitly pass --allow-unlocated. "
            f"Examples: {', '.join(unlocated[:12])}"
        )
    mapped_rows = [row for row in fsa_rows if row["fsa"].strip().upper() in reference]
    excluded_homes = sum(int(row["unique_qualifying_homes"]) for row in fsa_rows
                         if row["fsa"].strip().upper() not in reference)
    geojson, map_totals = build_fsa(mapped_rows, reference, manifest)
    geojson["metadata"].update({
        "source_fsa_count": len(source_fsas),
        "unlocated_fsa_count": len(unlocated),
        "unlocated_fsa_codes": unlocated,
        "unlocated_unique_qualifying_homes": excluded_homes,
        "coordinate_sources": "GeoNames Canada and 2021 Statistics Canada Census FSA",
    })
    national = build_national(national_rows, map_totals)
    data_dir = root / "dist" / "data"
    output_json(data_dir / "fsa-events.geojson", geojson)
    output_json(data_dir / "national-annual.json", national)
    config_path = data_dir / "map-config.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config.update({"schema_version": "2.0", "fsa_data": "./data/fsa-events.geojson",
                   "national_data": "./data/national-annual.json",
                   "data_version": manifest.get("data_version", "unversioned"),
                   "preview_only": False,
                   "note": "Annual totals from CEBO v06 analysis_export; national counters retain "
                           "source FSAs without verified map positions. See detailed methodology."})
    featured = build_featured(root / "map_assets" / "featured_sites.csv")
    if featured:
        output_json(data_dir / "featured-sites.json", {"sites": featured})
        config["featured_sites"] = "./data/featured-sites.json"
    output_json(config_path, config)
    print(f"Built {len(geojson['features']):,} FSAs, {len(national['rows'])} national years and {len(featured)} featured sites")
    if unlocated:
        print(f"Spatial QA: {len(unlocated)} unlocated FSA codes containing "
              f"{excluded_homes:,} unique qualifying home activities; included in national counters")
    print("Review analysis_export/qa_report.md and map metadata before publication.")


if __name__ == "__main__":
    main()
