"""Recreate the annual national recorded female homicide rate used on the website.

From the EXACT file loaded in DemographicsPage.tsx:
  web/public/data/demographics_state_year_counts_1976_2024.csv
The demographics extract includes female murder/nonnegligent-manslaughter
victims in incidents with at least one recorded male offender. Incidents with
unknown-only offender sex are excluded. Unknown age/race/relationship categories
are not necessarily excluded from the annual all-ages national rate.

The denominator is the same annual female population from
  web/public/data/socioeconomic/state_trends.csv
Sum 50 states + D.C. by year. Not age-adjusted. The records are a proxy, not
confirmed gender-motivated femicides; reporting completeness varies by year.
"""
import csv
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]
COUNT_CSV = ROOT / 'web/public/data/demographics_state_year_counts_1976_2024.csv'
POP_CSV = ROOT / 'web/public/data/socioeconomic/state_trends.csv'
OUT = ROOT / 'web/public/data/national_recorded_female_homicide_rates_1976_2024.csv'
STATES = set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split())
YEARS = set(range(1976, 2025))

victims = defaultdict(int)
with COUNT_CSV.open(newline='', encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        state = row['state_abb'].strip().upper()
        year = int(row['year'])
        if state in STATES and year in YEARS:
            victims[year] += int(row['female_victim_records'])

female_population = defaultdict(int)
coverage = defaultdict(set)
with POP_CSV.open(newline='', encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        state = row['state_abb'].strip().upper()
        year = int(row['year'])
        if state in STATES and year in YEARS:
            if state in coverage[year]:
                raise ValueError(f'Duplicate denominator row for {state} {year}')
            coverage[year].add(state)
            female_population[year] += int(row['pop_female'])

for year in YEARS:
    if len(coverage[year]) != 51 or victims[year] <= 0 or female_population[year] <= 0:
        raise ValueError(f'Missing geography or data for {year}')

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open('w', encoding='utf-8', newline='') as f:
    wr = csv.writer(f)
    wr.writerow(['year','victim_records','female_population','rate_per_100k'])
    for year in sorted(YEARS):
        wr.writerow([year, victims[year], female_population[year], f'{victims[year]/female_population[year]*100000:.5f}'])
print(f'Wrote {OUT} with {len(YEARS)} years; 2024 rate: {victims[2024]/female_population[2024]*100000:.3f}')
