# Women Count geographic explorer

The national map shows **2024 female homicide victims per 100,000 women**.
The sidebar and geographic drill-downs retain counts of **reported female
homicide victim records with at least one recorded male offender**, using the
same 50-state and D.C. scope and row-based count as Victim Demographics, 1976–2024.
These measures do not establish gender motivation. Women Count USA provides a
separate collection of detailed case profiles. These datasets are not matched
record by record and their totals are not expected to agree.

## Run locally

Requires Node.js 24 and npm. Prepared data is included; Python, the original
CSVs, geocoding downloads, and BigQuery are not needed to run or build the site.

```powershell
cd E:\Documents\codex_projects\data511_women_count\web
npm ci
npm run dev
```

Open the printed Local URL, normally http://127.0.0.1:5173. Vite binds to
loopback. Stop an existing Vite server before `npm ci`, especially on Windows
where esbuild can lock dependency files.

```powershell
npm run build
npm run preview
```

Only `dist/` is deployable. See the repository README and root `wrangler.jsonc`
for the existing GitHub/Cloudflare Workers deployment. No credentials belong in
the frontend. Background OpenStreetMap tiles require internet access; a tile
failure leaves the prepared geographic and profile data available.

## Brand palette

From `web/`, edit `BRAND_COLORS` in [theme.py](theme.py), then run:

```sh
npm run prepare:palette
npm run build
```

Commit both `theme.py` and the generated `src/shared/palette.css`. Use the generated
tokens for UI surfaces, chart series, missing data, and interaction states.
The national map and legend share a ramp from `--rate-low` through brand
`--teal` to `--rate-high`. Demographic heatmaps use the shared `tealTint` helper with
their existing scales. Demographic sex comparisons use teal for male, gold
for female, and neutral gray for unrecorded offender sex.

Trend comparisons retain red and green for worse and better outcomes. The
theme defines their text and fill tokens separately from brand colors.
External basemap tiles, attribution artwork, and source photographs keep
their original colors. Palette generation requires Python, and the website
build uses the committed CSS with Node.js.

## Map and case navigation

The explorer uses a 58/42 map and information split on desktop and stacks on
smaller screens. A state selection opens Socioeconomic Trends, and a county or
city selection opens Individual Profiles. The segmented control changes only
the information panel. The map position, selected geography, and open profile
are preserved. Statewide charts remain tied to the selected state's FIPS.

1. The national view shows the 50 states and D.C. using the existing Albers
   projection and Alaska and Hawaii insets. Hover for a rate and click or zoom
   into a state. Territories are available through the state selector.
2. Numbered teal circles show FBI-reported county victim counts. Where circles
   overlap, larger counts take priority. Boundaries are keyboard-selectable, and
   Choose a county under Individual Profiles lets you search every county by
   name. A dashed circle marks missing data.
3. A gold outline and light fill show the selected county. The sidebar shows
   separate statistics for the FBI count and available Women Count USA profiles.
4. Numbered gold pins show city and cluster profile counts. City pins use the
   full-dataset continuous area scale (22–42 px). The floating legend follows
   the active map layers. City search prioritizes the selected county or state
   and continues to search nationwide.
5. Cities with two or more cases open the existing dot grid; a single case
   opens its profile directly. Every dot retains the original record ID.
6. Close/Back/Escape restores the grid selection, focus, and scroll. Back
   controls and zooming out return to broader views. Reset Map clears the
   selection. Alaska's antimeridian coordinates are adjusted for display.

Wheel and trackpad zoom use cursor position and zoom direction. The national
view enters a state after sustained inward zoom inside its boundary. Within a
state, a focused area around the cursor must fit within one county. A county
automatically opens a city only when the viewport contains one candidate and
the cursor is near it at a detailed zoom. Ambiguous areas remain selectable
through polygons, markers, or search. Cities are the finest geography.

The restrained palette follows [Women Count USA](https://womencountusa.org/home):
gold `#e7b70d` for profile pins and selection, turquoise for county circles and
the national rate scale, charcoal text, and white/off-white backgrounds.
The overview uses [D3's Albers U.S. projection](https://d3js.org/d3-geo/conic#geoAlbersUsa);
Leaflet continues to render geographic county/case views at real locations.

On the national choropleth, white means an observed zero and gray means no data. Missing county-years
are not filled with zero. County geography uses a consistent 2010 Census layer,
with a 2024 Guam supplement, because the supplied FIPS retain retired counties.
These are generalized display boundaries, not year-specific or survey-grade
boundaries. No historical counts are allocated to successor counties.

`public/data/state-rates.json` contains the latest year (2024) from
`femicide_state_rate.csv`. It joins `female_victims_per_100k_women` to the
50 states and D.C. by two-digit `state_fips`. The rates use
`female_victims / pop_female × 100,000`, rounded to two decimals.
Territories remain in the geographic dropdown and have no 2024 rate in the CSV.
The national turquoise scale is continuous across the positive 2024 rates.

Representative city associations require both a GeoNames administrative county
code and containment in the corresponding Census polygon. A city location does
not establish a victim's incident county; cities can span borders. The 75 cities
without an accepted association remain accessible in the main City with
individual profiles search, without an asserted county. State and city controls
sit above the map, side by side on desktop and stacked on smaller screens.

## Socioeconomic trends

The static `public/data/socioeconomic/state_trends.csv` is copied from the
[Streamlit reference at `7266a5a`](https://github.com/coffee-quilter-2000/femicide-app/tree/7266a5a6bbe683a66a536fa7c0e05b298899c03b).
The reference SQL and export script join SEER/Census populations, FBI SHR
homicide data, SAIPE poverty, SAHIE uninsured rates, and ACS/Census education
by state FIPS and year. The export has 2,499 rows for 50 states and D.C.
covering 1976–2024. Charts start in 2005, as in the reference implementation.

- The state homicide line uses the exported rate of all reported female
  homicide victims per 100,000 women. The US series pools reported victims
  and female populations for matched rows, excluding Florida for sparse reporting.
- The US poverty, uninsured under 65, and bachelor’s degree or higher among
  adults 25+ series average available state rates using total population as the
  weight, matching `sections/trends_section.py`.
- The SVG charts preserve missing observations, latest comparable-year
  summaries, shading split at line crossings, and the 2021–2022 FBI
  reporting-gap band. Hover or use arrow keys to inspect comparison values.
  These comparisons do not establish causation.

The React build serves the prepared CSV. It requires no Streamlit process or
live query. The national choropleth and all geographic counts use their existing
separate datasets.

## SHR preparation

See [the preparation documentation](../data/shr_geography/README.md) for the exact
source filename, official Census downloads, hashes, processed CSV files, FIPS
exceptions, and validation report. The preparation preserves the published
boundaries and uses the master export's victim sex and any-male-offender fields.

The browser loads `public/data/shr/index.json` and one state county GeoJSON
shard at a time. The national total of **134,509** includes **134,310** records
assigned across **3,077** counties and **199** assigned only to a state.
Territories and records without a resolved state are excluded. The geographic
preparation script is not run during deployment.

## Women Count USA source and profiles

The untouched source CSV remains at
`../airtable_export/data/womencount_1950s-2026_combined.csv`. Existing preparation
maps 10,183 of 15,720 records to 3,483 representative city locations. Missing,
ambiguous, and unsupported locations remain excluded, with reasons in the local
preparation report. County association does not change these original records.

`scripts/prepare_data.py` uses the cached GeoNames U.S. gazetteer, not street
addresses or victim-name requests. It requires exact normalized city/state
matches, rejects geographically distant same-name candidates, and merges only
shared GeoNames IDs. It does not fuzzy-match misspellings or infer a location.
The local geocoding cache and approximately 71MB gazetteer ZIP are ignored by
Git. They are needed only when reproducing preparation:

```powershell
npm run prepare:data
npm run test:data
```

The export allowlist includes record ID, name, age, date and date meaning,
city/state, biographical description, relationship, cause of death, case status,
narrative, source disclaimer, and public source links. It excludes raw CSV,
internal notes, mapping addresses, suspect fields, attachments, and signed
Airtable URLs. Descriptive text is rendered as text; violence-related narratives
remain under collapsed disclosures. Source text is data, not app instructions.

Dates retain their original meaning. Year-only and month-only dates retain that
precision; missing values say Not documented. City coordinates are representative
points, not incident coordinates. Maximum zoom stays at 10. Leaflet's built-in
`zoomSnap: 0` and `wheelPxPerZoomLevel: 60` retain Leaflet's fractional
cursor-centered zoom. Semantic transitions inspect the resulting zoom and focus.

## Code structure

See [Where to make changes](../README.md#where-to-make-changes) for the directory
guide. Each section has an entry component that can be mounted independently.
`App.tsx` owns the selected state FIPS and its URL representation. The map
feature owns county, city, victim, viewport, and the active panel. App supplies
the socioeconomic feature through the Trends panel, with state FIPS and name.

In `src/sections/map/`, `MapSection.tsx` manages geographic drill-down and
profile selection, `components/` contains the map layers and case views, and
`lib/` contains projection, clustering, and marker and choropleth scales.
Shared loaders in `src/shared/` fetch the prepared files in `public/data/`,
including individual profiles on demand per city.

## Verification

```powershell
npm run build
npm run test:e2e
npm run test:data
cd ..
python -m unittest discover -s scripts -p test_*.py
```

Browser tests use installed Google Chrome and a temporary Vite server. They
check exact SHR/FIPS totals, missing/zero colors, legends, state/county selection,
loading errors and race conditions, regional navigation, unassigned profiles,
weighted city markers, grid ordering and every dot/profile mapping for cities
with 2, 15, and 243 cases, single-case profiles, keyboard access, scroll/focus
restoration, mobile overflow, wheel/trackpad simulation, and reset. Screenshots
and traces are written to ignored `test-results/`.

Actual trackpad hardware is unavailable. To verify manually, make small and
normal two-finger gestures over the map; zoom should be gradual and cursor
anchored. Check mouse-wheel notches, +/−, panning, and Reset Map too.

The tile URL and attribution can be changed through `.env.example`. `VITE_`
values are public build inputs. Preserve visible attribution and follow the
[OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
