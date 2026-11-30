#!/usr/bin/env python3
"""Check that generated browser data matches the public analysis handoff."""

from __future__ import annotations

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
YEARS = list(range(2015, 2026))
FSA_COLUMNS = (
    "retrofit_homes", "new_efficient_homes", "heat_pump_homes_energuide",
    "rooftop_solar_installations_energuide", "high_performance_buildings",
)
NATIONAL_COLUMNS = (
    "unique_qualifying_homes", "retrofit_homes", "new_efficient_homes",
    "high_performance_residential_units", "high_performance_buildings",
    "heat_pumps_installed_national", "rooftop_solar_installations_energuide",
)


def read_csv(filename: str) -> list[dict]:
    with (ROOT / "analysis_export" / filename).open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def main() -> None:
    geo = json.loads((ROOT / "dist/data/fsa-events.geojson").read_text(encoding="utf-8"))
    national = json.loads((ROOT / "dist/data/national-annual.json").read_text(encoding="utf-8"))
    config = json.loads((ROOT / "dist/data/map-config.json").read_text(encoding="utf-8"))
    source_fsa = read_csv("fsa_annual.csv")
    source_national = read_csv("national_annual.csv")
    manifest = json.loads((ROOT / "analysis_export/data_manifest.json").read_text(encoding="utf-8"))

    assert config.get("data_version") == manifest.get("data_version")
    assert config.get("national_data") == "./data/national-annual.json"
    assert national.get("schema_version") == "2.0"
    assert len(national.get("rows", [])) == len(source_national) == len(YEARS)
    for published, original, year in zip(national["rows"], source_national, YEARS):
        assert published["year"] == int(original["year"]) == year
        for column in NATIONAL_COLUMNS:
            assert published[column] == int(original[column]), (column, year)

    records = {}
    for row in source_fsa:
        key = (row["fsa"].strip().upper(), int(row["year"]))
        assert key not in records, f"Duplicate source FSA/year: {key}"
        records[key] = [int(row[c]) for c in FSA_COLUMNS]

    mapped = set()
    for feature in geo["features"]:
        fsa = feature["properties"]["fsa"]
        assert fsa not in mapped, f"Duplicate mapped FSA: {fsa}"
        mapped.add(fsa)
        lon, lat = feature["geometry"]["coordinates"][:2]
        assert -145 < lon < -45 and 40 < lat < 85, f"Invalid point {fsa}"
        for year, values in zip(YEARS, feature["properties"]["years"]):
            assert len(values) == len(FSA_COLUMNS)
            assert values == records.get((fsa, year), [0] * len(FSA_COLUMNS)), (fsa, year)

    source_codes = {fsa for fsa, year in records}
    missing = source_codes - mapped
    missing_homes = sum(int(row["unique_qualifying_homes"]) for row in source_fsa
                        if row["fsa"].strip().upper() in missing)
    mapped_home_total = sum(int(row["unique_qualifying_homes"]) for row in source_fsa
                            if row["fsa"].strip().upper() in mapped)
    assert len(mapped) == geo["metadata"]["number_of_fsas"]
    assert len(missing) == geo["metadata"]["unlocated_fsa_count"]
    assert sorted(missing) == geo["metadata"]["unlocated_fsa_codes"]
    assert missing_homes == geo["metadata"]["unlocated_unique_qualifying_homes"]
    assert mapped_home_total <= sum(row["unique_qualifying_homes"] for row in national["rows"])

    solar_mapped = sum(sum(year[3] for year in f["properties"]["years"]) for f in geo["features"])
    solar_national = sum(row["rooftop_solar_installations_energuide"] for row in national["rows"])
    assert solar_mapped <= solar_national
    print(f"PASS: {len(mapped):,} FSA map points, {len(missing)} unlocated FSAs, "
          f"{mapped_home_total:,} geographically represented homes, "
          f"{solar_mapped:,}/{solar_national:,} mapped/national solar installations")


if __name__ == "__main__":
    main()
