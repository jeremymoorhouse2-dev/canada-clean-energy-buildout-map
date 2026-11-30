#!/usr/bin/env python3
"""Merge verified FSA points from the V2 map, GeoNames and 2021 Census CFSAs.

The existing published map points retain their positions. Official GeoNames
postal-code coordinates fill gaps; Statistics Canada's 2021 CFSA point-on-
surface locations fill remaining gaps. No coordinates are fabricated.

Example (external source files are deliberately not committed):
  python3 scripts/build_fsa_reference.py \
    --geonames ../map-temp/CA.zip \
    --statcan ../map-temp/statcan_fsa_points.geojson
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import zipfile
from pathlib import Path

FSA = re.compile(r"^[ABCEGHJKLMNPRSTVXY][0-9][A-Z]$")
PROVINCES = {
    "Newfoundland and Labrador": "NL", "Prince Edward Island": "PE",
    "Nova Scotia": "NS", "New Brunswick": "NB", "Quebec": "QC",
    "Québec": "QC", "Ontario": "ON", "Manitoba": "MB",
    "Saskatchewan": "SK", "Alberta": "AB", "British Columbia": "BC",
    "Yukon": "YT", "Northwest Territories": "NT", "Nunavut": "NU",
}


def feature(fsa: str, lon: float, lat: float, name: str, province: str, source: str) -> dict:
    if not (-145 < lon < -45 and 40 < lat < 85):
        raise ValueError(f"Coordinates outside Canadian range: {fsa}: {lon}, {lat}")
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
        "properties": {"fsa": fsa, "name": name or fsa, "province": province,
                       "coordinate_source": source},
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--legacy", type=Path, default=root / "dist/data/fsa-events.geojson")
    parser.add_argument("--geonames", type=Path, required=True, help="GeoNames Canada CA.zip")
    parser.add_argument("--statcan", type=Path, required=True, help="2021 CFSA point-on-surface GeoJSON, EPSG:4326")
    parser.add_argument("--output", type=Path, default=root / "map_assets/fsa_reference.geojson")
    args = parser.parse_args()

    points: dict[str, dict] = {}
    stats = {"legacy": 0, "geonames": 0, "statcan_2021": 0}
    # Preserve the map's geographic layout where it is already working.
    for row in json.loads(args.legacy.read_text(encoding="utf-8"))["features"]:
        props = row["properties"]
        code = str(props.get("fsa", "")).upper()
        if FSA.fullmatch(code) and row["geometry"]["type"] == "Point":
            lon, lat = row["geometry"]["coordinates"][:2]
            points[code] = feature(code, lon, lat, props.get("name", ""),
                                   props.get("province", ""), "GeoNames (V2 reference)")
            stats["legacy"] += 1

    with zipfile.ZipFile(args.geonames) as archive:
        for row in csv.reader(io.TextIOWrapper(archive.open("CA.txt"), encoding="utf-8"), delimiter="\t"):
            if len(row) < 12:
                continue
            code = row[1].strip().upper()
            if not FSA.fullmatch(code) or code in points:
                continue
            lon, lat = float(row[10]), float(row[9])
            if not (-145 < lon < -45 and 40 < lat < 85):
                # E.g. Santa's H0H coordinate at the North Pole is not a geographic FSA.
                continue
            points[code] = feature(code, lon, lat, row[2], row[4],
                                   "GeoNames Canada postal codes")
            stats["geonames"] += 1

    census = json.loads(args.statcan.read_text(encoding="utf-8"))
    for row in census["features"]:
        props = row["properties"]
        code = str(props.get("CFSAUID", "")).upper()
        if not FSA.fullmatch(code) or code in points or row["geometry"]["type"] != "Point":
            continue
        lon, lat = row["geometry"]["coordinates"][:2]
        province = str(props.get("PRNAME", ""))
        points[code] = feature(code, lon, lat, code, PROVINCES.get(province, province),
                               "Statistics Canada 2021 CFSA (point on surface)")
        stats["statcan_2021"] += 1

    result = {"type": "FeatureCollection", "features": [points[f] for f in sorted(points)],
              "metadata": {"source": "GeoNames Canada and Statistics Canada 2021 CFSA boundary",
                           "coordinate_sources": stats,
                           "accuracy_note": "FSA representative points only, not dwelling locations. "
                           "Statistics Canada points were derived from 2021 CFSA cartographic polygons."}}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Saved {len(points):,} FSA reference points ({stats})")


if __name__ == "__main__":
    main()
