These are the aggregated CEBO v0.6 analysis inputs dated 30 November 2026:
`fsa_annual.csv`, `national_annual.csv`, `data_manifest.json` and `qa_report.md`.
No private property IDs or addresses are included. Regenerate the browser assets
with `python3 scripts/build_v2_data.py --allow-unlocated` from the project root.
The QA report documents data limitations; the source FSA CSV also contains
50 codes for which the current geographic reference has no reliable point.
