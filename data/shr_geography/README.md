# SHR geography preparation

The geographic count layer uses the local `shr_demographics_master_v1.csv`
victim export. The independent national rate choropleth uses its existing
rate file. The source CSV belongs in the gitignored `cache/` directory.

## Outputs

- `processed/county_year.csv` and `processed/state_year.csv` contain observed
  county-years and state-years. The corresponding total files sum across years.
  `total_victims` records the deduplicated homicide observations used to identify
  observed coverage. `female_victims_male_offender` is the published count.
- `processed/unmatched_fips.csv` reports state, year, reason, any supplied
  county code, and aggregate observed and qualifying counts for records without
  a mapped county. State files also include `qualifying_without_mapped_county`.
- `processed/count_comparison.csv` compares the previous and updated national,
  state, and county totals. A blank denotes no coverage or no comparable change.
- `processed/validation_report.json` records provenance, deduplication, and
  reconciliation. `processed/city_county_unassigned.csv` retains the city audit.
- `../../web/public/data/shr/index.json` and `counties/*.geojson` publish the
  index, count metadata, and geography. Only count attributes are refreshed.

All FIPS identifiers are strings. Import those CSV columns as text to preserve
leading zeros. A missing geographic total is `null` in the map assets. Zero
means homicide records were observed with no qualifying victims in that scope.

## Geography and matching

The counting script reuses the published state and county geometry and city
associations produced by the legacy geography preparation script. The county
layer uses 2010 Census boundaries, supplemented with the 2024 Guam boundary.
States use 2024 boundaries. This keeps historical county codes such as the
former Connecticut counties, Shannon County, Bedford city, and Valdez-Cordova.

County matches require the supplied county FIPS and matching state prefix.
State assignment uses a supplied state FIPS, USPS abbreviation or recognized
state name, with agreement among available recognized identifiers. The master
uses “virgin islands” for the U.S. Virgin Islands. Counts with a mapped state
and no matched county remain in state totals. Counts with no resolved state
remain in the national total and the unassigned audit. No county is inferred
from an agency code or assigned to a current successor.

Official cached boundary sources (5m display, 500k association validation):

- [2010 county display boundaries](https://www2.census.gov/geo/tiger/GENZ2010/gz_2010_us_050_00_5m.zip)
- [2010 county detailed boundaries](https://www2.census.gov/geo/tiger/GENZ2010/gz_2010_us_050_00_500k.zip)
- [2024 county validation and Guam](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_5m.zip)
- [2024 state boundaries](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_5m.zip)
- [Census county changes documentation](https://www.census.gov/programs-surveys/geography/technical-documentation/county-changes.html)

Downloads are cached locally and excluded from Git. Cached 2020 boundaries
were inspected when selecting the vintage but are not used in final outputs.
The 1:5,000,000 display polygons are generalized cartographic boundaries, not
survey-grade boundaries.

## Metrics and coverage

The master stores one victim per incident/victim ordinal, with offenders bundled
in that row. Both spellings of murder and nonnegligent manslaughter are accepted.
A victim qualifies when recorded as female and the incident records at least
one male offender. The script checks the sex and offender flags against the
victim sex and male-offender count columns. Repeated incident-key/victim-number
rows are consolidated using the newest reported update date. Equal-date rows
with conflicting eligibility are left unresolved and contribute only to
observed coverage.

The previous export had 73,590 aggregated county-year rows representing
855,832 victim observations. Its published 131,668 count is reproduced by using
the first listed offender on every county-coded row of the new file. Including
any male offender yields 134,319 county-coded qualifying rows before
deduplication. The master has 857,305 victim rows and 857,104 distinct victim
keys. There are 201 repeated-key rows across 188 keys. Sixteen keys have
conflicting eligibility, and three remain unresolved after considering dates.
Of the county totals, 773 increased, 2,299 held steady, and six decreased.
For each decrease, the any-male-offender count before deduplication was at
least as high as the old total. Removing repeated keys and resolving revisions
accounts for the decreases.

Both releases span 1976–2024 and cover 3,078 counties. Geographic coverage grows
from 52 to 53 states or territories because the U.S. Virgin Islands has usable
state-level records. The updated national count is 134,556, comprising 134,281
county-assigned victims, 211 additional state-assigned victims, and 64 victims
with no resolved state. The old file cannot establish individual uniqueness.
The refreshed exports are scoped to the geographic count and observed coverage.
Legacy auxiliary measures, including the first-offender relationship measures,
are available in the preceding release at commit `68b7736`.

## Women Count USA association

For each existing city GeoNames ID, take its administrative county code from
the locally cached GeoNames U.S. dump. Convert the state abbreviation to its
official Census state FIPS. Assign the city only if that five-digit county code
exists in the chosen geography **and** the original representative coordinate
falls within its 1:500,000 Census polygon. There is no nearest-county fallback,
name guessing, or reassignment when the checks disagree.

3,408 cities pass; 75 cities (210 available profiles) remain unassigned and are
not shown in the county exploration layer. They remain accessible through the
main City with individual profiles search above the map,
without assigning them to a county. This includes places whose modern
county-equivalent code does not match the historical layer and points near
generalized boundaries. Detailed source JSON remains intact. Representative
city association is **not a verified victim incident county**. Cities can span
county borders, and these datasets have not been linked record by record.
Do not treat profile totals as an SHR subset or compute coverage percentages.

## Reproduce

From the repository root, with Python 3.10+:

```powershell
python -m pip install --target .tools/geo -r scripts/requirements-geography.txt
python scripts/prepare_shr_geography_master.py --source data/shr_geography/cache/shr_demographics_master_v1.csv --baseline-ref 68b7736
python -m unittest discover -s scripts -p test_*.py
```

The baseline reference is the previous published county-year release. The raw
CSV stays local, and preparation is not run during Cloudflare builds. The
legacy `scripts/prepare_shr_geography.py` documents and can recreate that older
county-year workflow when run with its source and boundary caches.
