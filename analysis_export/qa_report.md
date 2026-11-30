# CEBO v0.6 map-data quality and reconciliation

## Definition and boundary

Counts are **annual newly qualifying activities**, not cumulative totals. 2025 cumulative counts below sum 2015–2025 additions. Home totals are estimated distinct dwelling units; CAGBC and Passive House counts use available dwelling-unit evidence. Certified buildings have no assigned energy or GHG benefit.

## National versus mapped counts

| Metric | National 2025 cumulative | FSA-mapped | Without FSA |
|---|---:|---:|---:|
| unique_qualifying_homes | 473,667 | 473,420 | 247 |
| retrofit_homes | 410,360 | 410,360 | 0 |
| new_efficient_homes | 60,947 | 60,946 | 1 |
| high_performance_residential_units | 2,360 | 2,114 | 246 |
| high_performance_buildings | 1,813 | 1,559 | 254 |
| rooftop_solar_installations_energuide | 54,478 | 54,478 | 0 |

National heat-pump additions after the 2015 stock baseline: **1,461,000**. First observed EnerGuide heat-pump homes: **341,484**, of which **341,484** have FSAs. These measure different universes; do not equate or scale the map subset.

## Annual reconciliation

| Year | Unique homes national | Unique homes mapped | EnerGuide HP mapped / national observed homes | Solar mapped / national EnerGuide |
|---|---:|---:|---:|---:|
| 2015 | 15,925 | 15,905 | 8,367 / 8,367 | 0 / 0 |
| 2016 | 25,017 | 24,998 | 9,845 / 9,845 | 0 / 0 |
| 2017 | 32,614 | 32,593 | 13,398 / 13,398 | 0 / 0 |
| 2018 | 27,792 | 27,768 | 12,486 / 12,486 | 0 / 0 |
| 2019 | 26,932 | 26,908 | 25,176 / 25,176 | 0 / 0 |
| 2020 | 21,710 | 21,685 | 16,135 / 16,135 | 3 / 3 |
| 2021 | 24,915 | 24,888 | 13,150 / 13,150 | 779 / 779 |
| 2022 | 50,559 | 50,544 | 36,414 / 36,414 | 6,379 / 6,379 |
| 2023 | 108,574 | 108,548 | 99,726 / 99,726 | 13,363 / 13,363 |
| 2024 | 96,940 | 96,914 | 83,505 / 83,505 | 20,470 / 20,470 |
| 2025 | 42,689 | 42,669 | 23,282 / 23,282 | 13,484 / 13,484 |

## Material limitations and pending validation

- CAGBC: 1,647 eligible certified project IDs. 123 ZCB Design-only projects have no documented construction year in the supplied table and are excluded until completion is verified. LEED below Gold is excluded. CAGBC physical building count assumed one for 479 eligible records without a reported building count.
- Passive House: 153 user-reviewed included projects, including completed listings without formal certification. Spatial map-point-to-2021-FSA assignments are inferred, not address-verified.
- Certified dwelling units: 380 eligible records classified as residential have no supported dwelling count. They remain in building counts but add zero to dwelling units. Single-family CAGBC projects use the supplied one-dwelling provisional basis.
- Exact cross-registry normalized name/FSA matches: 2; recognized unit overlap subtraction: 1. 3 other near-name same-FSA candidates are retained pending manual confirmation. EnerGuide HOUSEIDs cannot be linked to named certified buildings without addresses; the unique-home count may therefore overstate non-overlapping homes by a limited, unquantified amount.
- EnerGuide retrofit multi-unit uplift: +13,394 dwellings beyond one-per-property from reported unit counts. 0 qualified whole-building retrofit properties lack a verified unit count and use a flagged one-property minimum. 5,949 qualifying new-home assessments cover whole buildings with units unavailable in the V05 audit.
- Qualifying retrofit event year: observed first 20% threshold crossing or fossil-heating-switch year where reconstructable. 0 records fall back to last qualifying evaluation year; source records outside 2015–2025 are excluded.
- National heat pumps: 2015 is an installed-stock baseline of 405,000, so the 2015 annual addition is not identified by this source. National additions in 2016–2023 are net installed-stock changes, whereas 2024/25 (270k/261k) are provisional market proxies. The cumulative 1.461 million is therefore an indicative comparison, not a homogeneous audited installation census.
- Heat-pump map events come from first HEAT_PUMP_ADDED=yes episode per HOUSEID, including episodes not meeting the fossil-heating-replacement exception. A heat pump in a modelled multi-unit record is not necessarily one heat-pump device per dwelling.
- Solar is only EnerGuide-observed PV additions. Synthetic/demo solar in analytical export: **zero**.
- Provincial codes NF→NL, YK→YT and PQ→QC normalized. Territories use their own FSA where present. Missing FSAs are kept in national counters and excluded from mapped rows.
- Unique active FSAs are observed in the current data only. Do not compare with the preliminary 1,643 FSA denominator until a matching-version FSA geometry reference is supplied.
- The 20% EnerGuide dashboard remains frozen at v0.5: **457,913 qualifying HOUSEIDs**, including **396,966 retrofits** and **60,947 as-built**. Modelled annual 2025-stock energy reduction: **22.389 PJ/year**. Operational GHG: **1.111 Mt CO₂e/year**, retrofits only. No GHG estimate was made for new builds or certified projects.

## Cross-source counts by year and geography

FSA/year rows: 15,302. Unique mapped FSAs: 1,680. FSA counts represent recorded source coverage, not all Canadian activity.

Source and detailed counting definitions: `data_manifest.json`. Private audits retain property IDs and FSA inference flags.
