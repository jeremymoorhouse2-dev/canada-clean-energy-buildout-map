# Canada's Clean Energy Build-Out — Home by Home (V2)

Public interactive, animated FSA-level Canada map for
2015–2025. It is a static website, requiring no application server or backend.
The **original V1 project is separate and unchanged**.

## Data status (9 December 2026)

The public GitHub Pages build reconstructs and validates the CEBO v0.7 handoff from the previously committed v0.6 aggregate baseline plus the two compressed v0.7 patches. The source CSVs in the default branch remain v0.6 until the build runs; the generated and published map data are v0.7. National cumulative 2015–2025 counts are
473,747 unique qualifying homes, 54,478 EnerGuide rooftop-solar installations,
2,360 qualifying high-performance residential units and an *indicative*
1,461,000 national heat-pump additions since the 2015 stock baseline. The heat
pump series mixes installed-stock changes with provisional 2024/25 market
proxies. Featured building markers remain **demonstration placeholders**.
The map locates 1,630 of 1,680 source FSAs using GeoNames and Statistics Canada
reference points; 50 currently unlocatable FSAs have 427 qualifying-home
activities retained in the national counter but not the geographical display.
An additional 247 qualifying homes lack an FSA. This covers over 99.8% of the
national qualifying-home count geographically. Review the v0.7 QA report (reconstructed during the build; stored in `analysis_export/v07_other.b64`)
and the methodology before citing results as final audited figures.

## Run locally or put on GitHub Pages

```bash
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. This repository includes
`.github/workflows/deploy-pages.yml`; in GitHub repository settings choose
**Pages → Build and deployment → Source: GitHub Actions**. Each push to `main`
then publishes only the contents of `dist/`.

All JS, CSS, icons and reference GeoJSON are local files. The map uses the
published `Tour_Map` style by `jmoorhouse` via the Mapbox
Styles Static Tiles API. The source configuration deliberately contains no
token. Set a **repository Actions secret** named `MAPBOX_PUBLIC_TOKEN` containing
a public `pk.` token; the deployment workflow inserts it into the published
browser asset. The token is still visible to browsers, so restrict its allowed
URLs to the intended hosts (including GitHub Pages); never use a secret `sk.`
token. The existing Leaflet map supports
rasterized Mapbox Studio styles; Mapbox Standard/Standard Satellite would
require a Mapbox GL JS renderer. If the Mapbox request cannot load, the map
falls back to a plain geographic boundary view.

The site can also be embedded:

```html
<iframe src="https://YOUR_HOST/PATH/?embed=1"
        title="Canada's Clean Energy Build-Out — Home by Home"
        style="width:100%;height:680px;border:0"
        loading="lazy" allowfullscreen></iframe>
```

The “Copy embed code” button generates this link for the actual host. Download
the aggregate mapped data using the “Download FSA map data” button. Neither the
map nor the download contains property IDs or street addresses.

## Data handoff and update workflow

The separate analysis conversation supplies four files in `analysis_export/`:

```
analysis_export/
  fsa_annual.csv
  national_annual.csv
  data_manifest.json
  qa_report.md
map_assets/
  fsa_reference.geojson     # verified reference points, including NL and Yukon
  featured_sites.csv        # optional curated sites; photos and URLs
  featured_photos/          # optional permitted photographs
private_analysis/
  record_audit.csv          # NEVER publish or commit
```

The complete approved CSV schema is in the separate handoff specification
`canada_buildings_map_v2_data_contract.md`. To reconstruct v0.7 from the committed v0.6 CSV and checksum-verified v0.7 patches, then produce the browser assets, run:

```bash
python3 scripts/apply_v07.py
python3 scripts/build_v2_data.py --allow-unlocated
```

This validates row grain, years and nonnegative integer counts. By default it
refuses to omit any source FSA; the explicit `--allow-unlocated` option reports
the excluded geographic points in GeoJSON metadata and keeps their activity
in the national counter. It writes only aggregated browser assets
into `dist/data/`:

- `fsa-events.geojson`: FSA points with 11 annual arrays, five map categories
  (retrofits, efficient new homes, EnerGuide heat pumps, EnerGuide rooftop solar,
  and certified high-performance buildings).
- `national-annual.json`: deduplicated unique homes, nationally installed heat
  pumps, EnerGuide rooftop-solar installations, and high-performance dwelling
  units for the counters, independently from plotted icons.
- `map-config.json`: flags the new source files as active and preserves the
  configured map style.
- `featured-sites.json`: optional photo/story locations, shown only after the
  animation's final national camera view.

The `unique_qualifying_homes` national total must include eligible certified
building dwelling units **after deduplication**. Do not derive unique homes
from the sum of overlapping technology categories. A triplex counts as three
homes; non-residential certified buildings add no homes. The map's fifth icon
counts **buildings**, while the separate high-performance counter counts
**residential dwelling units**.

Before publication, inspect `analysis_export/qa_report.md` and compare mapped
FSA totals against the national source, including missing FSAs and NL/Yukon.
To rebuild the reference coordinates, `scripts/build_fsa_reference.py` merges
the prior map coordinates, [GeoNames Canada's CA.zip](https://download.geonames.org/export/zip/CA.zip),
and point-on-surface locations derived from Statistics Canada's
[2021 Census FSA cartographic boundary file](https://www150.statcan.gc.ca/n1/en/catalogue/92-179-X2021001).
The large source shapefile is not committed. New or discontinued FSAs can be
verified and added to `map_assets/fsa_reference.geojson` in subsequent releases.

## Interaction and performance

- 32-second automatic guided tour: national → urban British Columbia → rural
  Alberta → Québec → Atlantic Canada → national, including southern Yukon.
- Five categories with matching map and legend symbols, growing around each
  FSA centre dot; toggle individual layers or click for cumulative FSA values.
- One short, soft-green activity glow per FSA per active year, not per dwelling.
- The timeline is fully scrubbable by mouse, touch and keyboard. Scrubbing
  pauses playback, disables automatic camera moves and updates icons and all
  national counters at the selected time.
- A pale outside-Canada mask reduces visual emphasis on the United States.
  The current Mapbox Static Tiles raster style still contains road shields;
  hiding specific highway label layers requires a separately published
  building-map variant of the style in Mapbox Studio.
- Symbols are cached Canvas sprites drawn at ~30 fps; there are no per-home
  DOM elements or persistent pulsing ring objects. Numbers refresh on a separate
  lower-frequency budget to keep the animation responsive.
- Featured building markers live in a separate top overlay, pulse gently only
  after the tour, and accept a photo, description and story URL. Until curated,
  markers and photos are unmistakably labelled demonstration placeholders.
- `?embed=1` suppresses page chrome for partner websites.

## Sources and disclosure

The map includes an “About this map” box, a more detailed methodology
page, and an AI-use statement. The methodology describes the current sources:
NRCan EnerGuide, NRCan CEUD, Government of Canada Budget 2026, CaGBC certified
project database and the Passive House certified buildings map. Geographic
coordinates from GeoNames (CC BY 4.0) and Statistics Canada (2021), boundaries from Natural Earth (public
domain), the project's Mapbox Studio map style (using OpenStreetMap
attribution), and bundled Leaflet 1.9.4 (BSD-2-Clause).

This source directory does not contain the property-level audit. Store that
outside public hosting and version control.
