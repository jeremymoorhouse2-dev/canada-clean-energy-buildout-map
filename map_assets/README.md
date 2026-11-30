The committed `fsa_reference.geojson` contains 1,663 representative FSA points
(`properties.fsa`, `[lon,lat]`), combining the original map's GeoNames points,
additional GeoNames Canada points and Statistics Canada's 2021 Census FSA
point-on-surface positions. It covers 1,630 of the 1,680 active FSA codes in
the CEBO v0.6 handoff, including Newfoundland/Labrador and Yukon.

The 50 unresolved source codes are recorded in the generated FSA GeoJSON
metadata. Do not assign nearby points without a documented geographic basis.
The build script refuses silent omissions; run with `--allow-unlocated` only
after checking the reported missing list and preserving those rows in national
counters. See `scripts/build_fsa_reference.py` for provenance and refresh steps.

Optionally add `featured_sites.csv` with columns:

`site_id,site_name,latitude,longitude,community,province,photo_url,story_url,description`

Photographs should be licensed or supplied by the project author, and should
correspond to the named building. Do not use generic building photos as though
they depict real featured locations.
