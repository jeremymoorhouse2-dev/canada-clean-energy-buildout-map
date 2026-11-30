#!/usr/bin/env python3
"""Extract Canadian outline and province boundaries from Natural Earth GeoJSON.

Usage:
    python scripts/build_boundaries.py /path/ne_50m_admin_0_countries.geojson /path/ne_50m_admin_1_states_provinces.geojson

Source: https://www.naturalearthdata.com/ (public domain)
"""
import json
import sys
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent.parent / "dist" / "data" / "canada-boundaries.geojson"


def rounded(value):
    if isinstance(value, float):
        return round(value, 4)
    if isinstance(value, list):
        return [rounded(v) for v in value]
    return value


def run(country_path, admin_path):
    countries = json.loads(Path(country_path).read_text(encoding="utf-8"))
    provinces = json.loads(Path(admin_path).read_text(encoding="utf-8"))
    result = []
    for feature in countries["features"]:
        if feature["properties"].get("ADMIN") == "Canada":
            result.append({"type":"Feature", "properties":{"layer":"country", "name":"Canada"}, "geometry":rounded(feature["geometry"])})
    for feature in provinces["features"]:
        if feature["properties"].get("admin") == "Canada":
            result.append({"type":"Feature", "properties":{"layer":"province", "name":feature["properties"].get("name")}, "geometry":rounded(feature["geometry"])})
    OUTPUT.parent.mkdir(parents=True,exist_ok=True)
    OUTPUT.write_text(json.dumps({"type":"FeatureCollection","features":result},separators=(",",":")),encoding="utf-8")
    print(f"Exported {len(result)} Canadian boundary features to {OUTPUT}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python scripts/build_boundaries.py COUNTRY.geojson PROVINCE.geojson")
    run(sys.argv[1],sys.argv[2])
