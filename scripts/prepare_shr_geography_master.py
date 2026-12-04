"""Refresh published SHR counts from the local victim-level master CSV."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import csv
from functools import cache
import json
from pathlib import Path
import subprocess
from typing import NamedTuple

from prepare_shr_geography import BASE, PRIMARY, PUBLIC, ROOT, sha, write_csv, write_json

OBSERVED = 'total_victims'
WITHOUT_COUNTY = 'qualifying_without_mapped_county'
DEMOGRAPHICS_REFERENCE = ROOT / 'web/public/data/demographics_state_year_counts_1976_2024.csv'
FIELDS = '''incident_key victim_num year victim_sex victim_is_female homicide_type
    any_male_offender n_male_offenders in_50_states_dc
    fips_state_code state_abb state fips_state_county_code fips_county_code'''.split()


class Victim(NamedTuple):
    year: int
    state: str
    county: str
    unmatched: tuple[str, str] | None
    qualifies: bool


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

    victims = []
    qualifying_keys = Counter()
    excluded = defaultdict(Counter)
    audit = Counter()
    with source.open(encoding='utf-8-sig', newline='') as file:
        reader = csv.reader(file)
        header = next(reader)
        if missing := set(FIELDS) - set(header):
            raise ValueError(f'Missing master columns: {sorted(missing)}')
        columns = [header.index(name) for name in FIELDS]
        for row in reader:
            audit['source_rows'] += 1
            (incident, victim, year, sex, is_female, homicide, any_male,
             male_count, scope, state_fips, abbreviation, name, county_fips,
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
            year = int(year)
            if not 1976 <= year <= 2024:
                audit['out_of_period_rows'] += 1
                continue
            state, county, unmatched = resolve(state_fips, abbreviation, name, county_fips, county_part)
            if not state:
                reason = 'unresolved_state'
            elif int(state) > 56:
                reason = 'territory'
            elif scope != 'true':
                reason = 'outside_demographics_scope'
            else:
                # Demographics aggregates qualifying source rows, including repeated keys.
                if qualified:
                    qualifying_keys[incident, int(victim)] += 1
                victims.append(Victim(year, state, county, unmatched, qualified))
                continue
            excluded[reason, state].update({OBSERVED: 1, PRIMARY: int(qualified)})
    return victims, {
        **audit,
        'counting_unit': 'qualifying source row, consistent with the demographics aggregate',
        'qualifying_rows_with_repeated_key_beyond_first': sum(n - 1 for n in qualifying_keys.values()),
        'repeated_qualifying_keys': sum(n > 1 for n in qualifying_keys.values()),
        'excluded_geography': [
            {'reason': reason, 'state_fips': state, 'state_abb': states[state]['state_abb'] if state else '', **counts}
            for (reason, state), counts in sorted(excluded.items())
        ],
    }


def reconcile_demographics(state_year, reference=DEMOGRAPHICS_REFERENCE):
    expected = Counter()
    with reference.open(encoding='utf-8-sig', newline='') as source:
        for row in csv.DictReader(source):
            expected[row['state_abb'], int(row['year'])] += int(row['female_victim_records'])
    actual = Counter({(r['state_abb'], r['year']): r[PRIMARY] for r in state_year})
    mismatches = [(key, expected[key], actual[key]) for key in sorted(expected.keys() | actual.keys())
                  if expected[key] != actual[key]]
    if mismatches:
        raise ValueError(f'{len(mismatches)} state-year totals differ from demographics (key, reference, map): {mismatches[:10]}')
    return {'file': reference.name, 'sha256': sha(reference), 'state_years_with_qualifying_records': len(+expected),
            'states': len({state for state, _ in expected}), 'qualifying_records': expected.total(), 'mismatches': 0}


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
        year, state, county, issue, qualified = victim
        count = int(qualified)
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
    reference = reconcile_demographics(state_year)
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
    missing_county = sum(row[WITHOUT_COUNTY] for row in state_totals)
    mapped = sum(row[PRIMARY] for row in county_totals)
    assert (national[OBSERVED] + sum(row[OBSERVED] for row in audit['excluded_geography'])
            + audit.get('out_of_scope_homicide_rows', 0) + audit.get('out_of_period_rows', 0)) == audit['source_rows']
    assert national[PRIMARY] == mapped + missing_county == reference['qualifying_records']
    assert national[OBSERVED] == sum(row[OBSERVED] for row in county_totals) + sum(row[OBSERVED] for row in unassigned)
    assert sum(row[PRIMARY] for row in unassigned) == missing_county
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
                           'counties_with_data': old_report['counties_with_data'], 'states_with_data': old_report['states_with_data']},
              'demographics_reference': reference,
              'states_with_data': len(state_totals), 'counties_with_data': len(county_totals),
              'state_county_totals_reconciled': True, 'national_totals': dict(national),
              'qualified_with_mapped_county': mapped, 'qualified_with_state_only': missing_county,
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
                             metricLabel='Reported female homicide victim records with at least one recorded male offender',
                             count=national[PRIMARY], withoutState=0, withoutCounty=missing_county,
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
    parser.add_argument('--baseline-ref', required=True, help='Git revision containing the previous map count release')
    args = parser.parse_args()
    prepare_master(args.source.resolve(), args.baseline_ref)
