"""Refresh published SHR counts from the local victim-level master CSV."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime
from functools import cache
import json
from pathlib import Path
import subprocess
from typing import NamedTuple

from prepare_shr_geography import BASE, PRIMARY, PUBLIC, ROOT, sha, write_csv, write_json

OBSERVED = 'total_victims'
WITHOUT_COUNTY = 'qualifying_without_mapped_county'
FIELDS = '''incident_key victim_num year victim_sex victim_is_female homicide_type
    any_male_offender first_offender_is_male n_male_offenders last_update
    fips_state_code state_abb state fips_state_county_code fips_county_code'''.split()


class Victim(NamedTuple):
    year: int
    state: str
    county: str
    unmatched: tuple[str, str] | None
    qualifies: bool | None
    updated: str


def revision(value):
    return datetime.strptime(value.zfill(6), '%m%d%y') if value else datetime.min


def choose_revision(previous, current):
    if previous[:4] != current[:4]:
        raise ValueError('Repeated victim key has conflicting geography or year')
    previous_date, current_date = revision(previous.updated), revision(current.updated)
    if previous_date > current_date:
        return previous
    if current_date > previous_date:
        return current
    if previous.qualifies != current.qualifies:
        return current._replace(qualifies=None)
    return current


def geography(state_code, abbreviation, name, county, county_part, states, by_abbreviation, by_name, counties):
    candidates = {s for s in (state_code if state_code in states else '',
                               by_abbreviation.get(abbreviation), by_name.get(name.casefold())) if s}
    if len(candidates) != 1 or (state_code and state_code not in candidates):
        return '', '', ('conflicting_state' if candidates else 'missing_or_unknown_state', county)
    state, = candidates
    if not county:
        return state, '', ('missing_county', county_part)
    if county != state + county_part:
        return state, '', ('conflicting_county', county)
    if county not in counties:
        return state, '', ('unknown_county', county)
    return state, county, None


def read_victims(source, states, counties):
    by_abbreviation = {p['state_abb']: fips for fips, p in states.items()}
    by_name = {p['name'].casefold(): fips for fips, p in states.items()}
    # The master uses this short territorial name without a FIPS or abbreviation.
    if '78' in states:
        by_name['virgin islands'] = '78'
    @cache
    def resolve(state_code, abbreviation, name, county, county_part):
        return geography(state_code, abbreviation, name, county, county_part,
                         states, by_abbreviation, by_name, counties)

    victims, repeated, conflicting = {}, set(), set()
    audit = Counter()
    with source.open(encoding='utf-8-sig', newline='') as file:
        reader = csv.reader(file)
        header = next(reader)
        if missing := set(FIELDS) - set(header):
            raise ValueError(f'Missing master columns: {sorted(missing)}')
        columns = [header.index(name) for name in FIELDS]
        for row in reader:
            audit['source_rows'] += 1
            (incident, victim, year, sex, is_female, homicide, any_male, first_male,
             male_count, updated, state_fips, abbreviation, name, county_fips,
             county_part) = (row[i] for i in columns)
            if homicide.replace('-', '') != 'murder and nonnegligent manslaughter':
                audit['out_of_scope_homicide_rows'] += 1
                continue
            if not incident or not victim.isdecimal() or int(victim) < 1 or len(year) != 4 or not year.isdecimal():
                raise ValueError('Missing or invalid victim identity or year')
            female = sex == 'female'
            qualified = female and any_male == 'true'
            if is_female != str(female).lower() or any_male != str(int(male_count) > 0).lower():
                raise ValueError('Victim sex or offender summary disagrees with source fields')
            audit['qualifying_rows_before_deduplication'] += qualified
            if county_fips:
                audit['county_coded_rows'] += 1
                audit['county_coded_first_male_rows'] += female and first_male == 'true'
                audit['county_coded_any_male_rows'] += qualified
            state, county, unmatched = resolve(state_fips, abbreviation, name, county_fips, county_part)
            audit['state_resolved_without_fips_rows'] += bool(state and not state_fips)
            key = (incident, int(victim))
            current = Victim(int(year), state, county, unmatched, qualified, updated)
            if previous := victims.get(key):
                audit['duplicate_key_rows'] += 1
                repeated.add(key)
                if previous.qualifies != current.qualifies:
                    conflicting.add(key)
                current = choose_revision(previous, current)
            victims[key] = current
    audit['repeated_victim_keys'] = len(repeated)
    audit['conflicting_eligibility_keys'] = len(conflicting)
    audit['unresolved_eligibility_keys'] = sum(v.qualifies is None for v in victims.values())
    audit['unique_victim_keys'] = len(victims)
    return victims.values(), dict(audit)


def roll_up(year_rows, fips_column, extra=()):
    by_fips = defaultdict(list)
    for row in year_rows:
        by_fips[row[fips_column]].append(row)
    return [{
        fips_column: fips, 'state_fips': group[0]['state_fips'], 'state_abb': group[0]['state_abb'],
        **{key: group[0][key] for key in extra},
        'observed_years': len(group), 'year_min': group[0]['year'], 'year_max': group[-1]['year'],
        **{key: sum(row[key] for row in group)
           for key in (OBSERVED, PRIMARY, WITHOUT_COUNTY) if key in group[0]},
    } for fips, group in sorted(by_fips.items())]


def baseline_file(ref, path):
    return subprocess.check_output(
        ['git', 'show', f'{ref}:{path.relative_to(ROOT).as_posix()}'], cwd=ROOT
    ).decode('utf-8-sig')


def prepare_master(source, baseline_ref):
    index = json.loads((PUBLIC / 'index.json').read_text(encoding='utf-8'))
    states = {f['id']: f['properties'] for f in index['states']['features']}
    layers = {s: json.loads((PUBLIC / f'counties/{s}.geojson').read_text(encoding='utf-8')) for s in states}
    counties = {f['id']: f['properties'] for layer in layers.values() for f in layer['features']}
    source_hash = sha(source)
    victims, audit = read_victims(source, states, counties)
    by_state_year, by_county_year, unmatched = defaultdict(Counter), defaultdict(Counter), defaultdict(Counter)
    national = Counter()
    years = set()
    for victim in victims:
        year, state, county, issue, qualified, _ = victim
        count = int(qualified is True)
        years.add(year)
        national.update({OBSERVED: 1, PRIMARY: count})
        if state:
            by_state_year[state, year].update({OBSERVED: 1, PRIMARY: count, WITHOUT_COUNTY: count if not county else 0})
        if county:
            by_county_year[county, year].update({OBSERVED: 1, PRIMARY: count})
        if issue:
            unmatched[state, year, *issue].update({OBSERVED: 1, PRIMARY: count})

    def state_fields(state):
        return {'state_fips': state, 'state_abb': states[state]['state_abb']}

    state_year = [{**state_fields(s), 'state_name': states[s]['name'], 'year': y, **counts}
                  for (s, y), counts in sorted(by_state_year.items())]
    county_year = [{'county_fips': c, **state_fields(c[:2]), 'county_name': counties[c]['name'],
                    'boundary_vintage': counties[c]['boundary_vintage'], 'year': y, **counts}
                   for (c, y), counts in sorted(by_county_year.items())]
    state_totals = roll_up(state_year, 'state_fips', ('state_name',))
    county_totals = roll_up(county_year, 'county_fips', ('county_name', 'boundary_vintage'))
    state_lookup = {r['state_fips']: r for r in state_totals}
    county_lookup = {r['county_fips']: r for r in county_totals}
    unassigned = [{'state_fips': s, 'state_abb': states[s]['state_abb'] if s else '', 'year': y,
                   'reason': reason, 'reported_county_code': c, **counts}
                  for (s, y, reason, c), counts in sorted(unmatched.items())]
    missing_state = sum(row[PRIMARY] for row in unassigned if not row['state_fips'])
    missing_county = sum(row[WITHOUT_COUNTY] for row in state_totals)
    mapped = sum(row[PRIMARY] for row in county_totals)
    assert national[PRIMARY] == mapped + missing_county + missing_state
    assert national[OBSERVED] == sum(row[OBSERVED] for row in county_totals) + sum(row[OBSERVED] for row in unassigned)
    assert sum(row[PRIMARY] for row in unassigned) == missing_county + missing_state
    county_by_state = Counter()
    for row in county_totals:
        county_by_state[row['state_fips']] += row[PRIMARY]
    for s, row in state_lookup.items():
        assert row[PRIMARY] == county_by_state[s] + row[WITHOUT_COUNTY]

    out = BASE / 'processed'
    old_report = json.loads(baseline_file(baseline_ref, out / 'validation_report.json'))
    comparison = []

    def compare(level, fips, before, after):
        comparison.append({'level': level, 'fips': fips, 'previous': before, 'updated': after,
                           'change': after - before if before is not None and after is not None else None})

    compare('national', '', old_report['national_totals'][PRIMARY], national[PRIMARY])
    for level, lookup in [('state', state_lookup), ('county', county_lookup)]:
        key = f'{level}_fips'
        old_counts = {r[key]: int(r[PRIMARY]) for r in csv.DictReader(
            baseline_file(baseline_ref, out / f'{level}_totals.csv').splitlines())}
        for fips in sorted(old_counts.keys() | lookup.keys()):
            compare(level, fips, old_counts.get(fips), lookup.get(fips, {}).get(PRIMARY))

    report = {**audit, 'source_file': source.name, 'source_sha256': source_hash, 'years': sorted(years),
              'previous': {'git_ref': baseline_ref, 'source_file': old_report['source_file'],
                           'source_rows': old_report['source_rows'], 'years': old_report['years'],
                           'national_count': old_report['national_totals'][PRIMARY],
                           'counties_with_data': old_report['unique_counties'], 'states_with_data': old_report['states_with_data']},
              'states_with_data': len(state_totals), 'counties_with_data': len(county_totals),
              'state_county_totals_reconciled': True, 'national_totals': dict(national),
              'qualified_with_mapped_county': mapped, 'qualified_with_state_only': missing_county,
              'qualified_without_state': missing_state,
              'county_boundary_vintage': old_report['county_boundary_vintage'],
              'boundary_sources': old_report['boundary_sources'], 'city_association': old_report['city_association']}

    def set_counts(feature, totals):
        row = totals.get(feature['id'])
        feature['properties'].update(count=row[PRIMARY] if row else None,
                                     observed_years=row['observed_years'] if row else 0)

    for feature in index['states']['features']:
        set_counts(feature, state_lookup)
    for layer in layers.values():
        for feature in layer['features']:
            set_counts(feature, county_lookup)
    index['metadata'].update(source='SHR victim-level master dataset', sourceFile=source.name,
                             sourceSha256=source_hash, yearMin=min(years), yearMax=max(years),
                             metricLabel='Reported female homicide victims with at least one recorded male offender',
                             count=national[PRIMARY], withoutState=missing_state,
                             withoutCounty=missing_county + missing_state,
                             unmatchedFips=sorted({r['reported_county_code'] for r in unassigned
                                                   if r['reason'] == 'unknown_county'}))
    for name, rows in [('county_year', county_year), ('county_totals', county_totals),
                       ('state_year', state_year), ('state_totals', state_totals),
                       ('unmatched_fips', unassigned), ('count_comparison', comparison)]:
        write_csv(out / f'{name}.csv', rows, list(rows[0]) if rows else
                  ['state_fips', 'state_abb', 'year', 'reason', 'reported_county_code', OBSERVED, PRIMARY])
    write_json(out / 'validation_report.json', report)
    for s, layer in layers.items():
        write_json(PUBLIC / f'counties/{s}.geojson', layer)
    write_json(PUBLIC / 'index.json', index)
    print(json.dumps({k: v for k, v in report.items() if k not in ('boundary_sources', 'city_association', 'years')}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--baseline-ref', required=True, help='Git revision containing the previous county-year release')
    args = parser.parse_args()
    prepare_master(args.source.resolve(), args.baseline_ref)
