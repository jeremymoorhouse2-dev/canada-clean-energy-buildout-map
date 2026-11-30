# Canada's Clean Energy Build-Out — Home by Home (V2)

Private working preview of an interactive, animated FSA-level Canada map for
2015–2025. It is a static website, requiring no application server or backend.
The **original V1 project is separate and unchanged**.

## Preview status

V2 currently uses the previous EnerGuide FSA extract: 441,362 mapped qualifying
home records across 1,564 FSAs. The rooftop-solar series is **synthetic demo
data**, high-performance building records are not yet available, and the current
heat-pump counter uses only EnerGuide-mapped records (not the final national
installation series). NL and Yukon are missing from the old extract because of
province/territory code normalization problems; they must be restored in the
updated analysis. Do **not** use V2 preview figures as final national totals.

## Run locally or put on GitHub Pages

```bash
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. This repository includes
`.github/workflows/deploy-pages.yml`; in GitHub repository settings choose
**Pages → Build and deployment → Source: GitHub Actions**. Each push to `main`
then publishes only the contents of `dist/`.

All JS, CSS, icons and reference GeoJSON are local files. The map uses the
published `Canada_BuildOut_BaseMap` style by `jmoorhouse` via the Mapbox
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
  fsa_reference.geojson     # optional for existing FSAs; REQUIRED for new coordinates
  featured_sites.csv        # optional curated sites; photos and URLs
  featured_photos/          # optional permitted photographs
private_analysis/
  record_audit.csv          # NEVER publish or commit
```

The complete approved CSV schema is in the separate handoff specification
`canada_buildings_map_v2_data_contract.md`. After copying the validated exports
into `analysis_export/`, run:

```bash
python3 scripts/build_v2_data.py
```

This validates row grain, years and nonnegative integer counts; it refuses to
silently drop FSAs without coordinates. It writes only aggregated browser assets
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

## Interaction and performance

- 42-second automatic guided tour: national → urban British Columbia → rural
  Alberta → Québec → Atlantic Canada → national, including southern Yukon.
- Five categories with matching map and legend symbols, growing around each
  FSA centre dot; toggle individual layers or click for cumulative FSA values.
- One short, soft-green activity glow per FSA per active year, not per dwelling.
- Symbols are cached Canvas sprites drawn at ~30 fps; there are no per-home
  DOM elements or persistent pulsing ring objects. Numbers refresh on a separate
  lower-frequency budget to keep the animation responsive.
- Featured building markers live in a separate top overlay, pulse gently only
  after the tour, and accept a photo, description and story URL. Until curated,
  markers and photos are unmistakably labelled demonstration placeholders.
- `?embed=1` suppresses page chrome for partner websites.

## Sources and disclosure

The working map includes an “About this map” box, a more detailed methodology
page, and an AI-use statement. The methodology describes intended sources:
NRCan EnerGuide, NRCan CEUD, Government of Canada Budget 2026, CaGBC certified
project database and the Passive House certified buildings map. Geographic
coordinates from GeoNames (CC BY 4.0), boundaries from Natural Earth (public
domain), the project's Mapbox Studio map style (using OpenStreetMap
attribution), and bundled Leaflet 1.9.4 (BSD-2-Clause).

This source directory does not contain the property-level audit. Store that
outside public hosting and version control.
