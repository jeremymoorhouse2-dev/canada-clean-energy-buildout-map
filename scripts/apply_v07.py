#!/usr/bin/env python3
"""Rebuild the CEBO v07 handoff exactly from the committed v06 baseline and v07 patches.

Only aggregate FSA/year and national figures enter this repository. Checksums below
refer to files in the user-supplied CEBO_v07_Map_Handoff_2026-12-09(2).zip.
"""
import base64
import csv
import hashlib
import io
import json
from pathlib import Path
import zlib

ROOT = Path(__file__).resolve().parent.parent
EXPORT = ROOT / "analysis_export"
HASHES = {
    "fsa_annual.csv": (
        "fc556d6210e7af4e40cbf464c01e2936895f0be2b74ec89f3ec9b893936b13c9",
        "04a00f9d90bbfedb9f00fa15c9b478aa459747f6c7bce5916d4f5ca9287e84bb"),
    "national_annual.csv": (None, "8d520dfa7808ae4d31734c11a63766a976199ed503b3d8d112ff9475c7a852ab"),
    "data_manifest.json": (None, "a75dc95cff4333078accae4f43aabc853cfd8a8306154fca001f358a6575e526"),
    "qa_report.md": (None, "7fa08c6367e8cda0f71ca7740663a448db4a3a3584d2c07bd34bcb02e79937b1"),
}

def digest(data):
    return hashlib.sha256(data).hexdigest()

def unpack(path):
    data = "".join(path.read_text(encoding="ascii").split())
    return json.loads(zlib.decompress(base64.b64decode(data)).decode("utf-8"))

def main():
    baseline = (EXPORT / "fsa_annual.csv").read_bytes()
    if digest(baseline) != HASHES["fsa_annual.csv"][0]:
        raise ValueError("v06 FSA baseline checksum mismatch; cannot safely apply v07")
    source = list(csv.DictReader(io.StringIO(baseline.decode("utf-8"), newline="")))
    fields = list(source[0])
    records = {(r["fsa"], int(r["year"])): r for r in source}
    if len(source) != len(records):
        raise ValueError("Duplicate baseline FSA/year")
    delta = unpack(EXPORT / "v07_fsa_delta.b64")
    assert (len(delta["changes"]), len(delta["added"]), len(delta["removed"])) == (1465, 16, 61)
    for fsa, year in delta["removed"]:
        records.pop((fsa, year))
    for fsa, year, count in delta["changes"]:
        row = records[(fsa, year)]
        diff = count - int(row["new_efficient_homes"])
        row["new_efficient_homes"] = str(count)
        row["unique_qualifying_homes"] = str(int(row["unique_qualifying_homes"]) + diff)
    for fsa, year, *values in delta["added"]:
        assert (fsa, year) not in records
        records[(fsa, year)] = dict(zip(fields, [fsa, str(year), *map(str, values)]))
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=fields, lineterminator="\r\n")
    writer.writeheader()
    writer.writerows(records[k] for k in sorted(records))
    rebuilt = stream.getvalue().encode("utf-8")
    if digest(rebuilt) != HASHES["fsa_annual.csv"][1]:
        raise ValueError("v07 FSA reconstruction checksum mismatch")
    extra = unpack(EXPORT / "v07_other.b64")
    updates = {"fsa_annual.csv": rebuilt}
    for name in ("national_annual.csv", "data_manifest.json", "qa_report.md"):
        # CSV source has CRLF; other handoff files use LF.
        content = extra[name].replace("\n", "\r\n") if name.endswith(".csv") else extra[name]
        content = content.encode("utf-8")
        if digest(content) != HASHES[name][1]:
            raise ValueError("v07 supporting file checksum mismatch: " + name)
        updates[name] = content
    for name, data in updates.items():
        (EXPORT / name).write_bytes(data)
    print("PASS: v07 supplied handoff reconstructed and verified by SHA256")

if __name__ == "__main__":
    main()
