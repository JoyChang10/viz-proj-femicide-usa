import csv
import json
from pathlib import Path
import tempfile
import unittest

from prepare_shr_geography import ROOT, BASE, PUBLIC, PRIMARY, sha
from prepare_shr_geography_master import FIELDS, OBSERVED, WITHOUT_COUNTY, Victim, choose_revision, read_victims


def read_csv(path):
    with path.open(encoding='utf-8-sig', newline='') as source:
        return list(csv.DictReader(source))


class GeographyIntegrity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = BASE / 'processed'
        cls.report = json.loads((cls.out / 'validation_report.json').read_text(encoding='utf-8'))
        cls.index = json.loads((PUBLIC / 'index.json').read_text(encoding='utf-8'))

    def test_source_and_national_totals(self):
        report = self.report
        self.assertEqual(report['source_rows'] - report['duplicate_key_rows'], report['unique_victim_keys'])
        self.assertEqual(report['previous']['national_count'], report['county_coded_first_male_rows'])
        self.assertEqual(report['national_totals'][PRIMARY], 134556)
        metadata = self.index['metadata']
        self.assertEqual(metadata['count'], report['national_totals'][PRIMARY])
        self.assertEqual((metadata['yearMin'], metadata['yearMax']), (min(report['years']), max(report['years'])))
        self.assertEqual(metadata['sourceSha256'], report['source_sha256'])
        raw = BASE / 'cache' / metadata['sourceFile']
        if raw.exists():
            self.assertEqual(sha(raw), report['source_sha256'])

    def test_state_and_county_year_totals_and_coverage(self):
        for level in ('county', 'state'):
            fips = f'{level}_fips'
            totals = {row[fips]: row for row in read_csv(self.out / f'{level}_totals.csv')}
            year_rows = read_csv(self.out / f'{level}_year.csv')
            self.assertEqual(len(year_rows), len({(row[fips], row['year']) for row in year_rows}))
            metrics = (OBSERVED, PRIMARY, WITHOUT_COUNTY) if level == 'state' else (OBSERVED, PRIMARY)
            states = self.index['states']['features']
            features = states if level == 'state' else [
                feature for state in states
                for feature in json.loads((PUBLIC / f'counties/{state["id"]}.geojson')
                                         .read_text(encoding='utf-8'))['features']
            ]
            ids = {feature['id'] for feature in features}
            self.assertEqual(len(ids), len(features))
            self.assertTrue(totals.keys() <= ids)
            for metric in metrics:
                self.assertEqual(sum(int(r[metric]) for r in totals.values()), sum(int(r[metric]) for r in year_rows))
            for feature in features:
                identifier = feature['id']
                row = totals.get(identifier)
                self.assertRegex(identifier, r'^\d{2}$' if level == 'state' else r'^\d{5}$')
                self.assertEqual(feature['properties']['count'], int(row[PRIMARY]) if row else None)
                self.assertEqual(feature['properties']['observed_years'], int(row['observed_years']) if row else 0)
            self.assertTrue(any(f['properties']['count'] is None for f in features))
            if level == 'county':
                self.assertTrue(any(f['properties']['count'] == 0 for f in features))

    def test_unassigned_and_old_new_comparisons(self):
        counties = read_csv(self.out / 'county_totals.csv')
        states = read_csv(self.out / 'state_totals.csv')
        unmatched = read_csv(self.out / 'unmatched_fips.csv')
        assigned = sum(int(row[PRIMARY]) for row in counties)
        state_only = sum(int(row[WITHOUT_COUNTY]) for row in states)
        without_state = sum(int(row[PRIMARY]) for row in unmatched if not row['state_fips'])
        self.assertEqual((assigned, state_only, without_state), (134281, 211, 64))
        self.assertEqual(assigned + state_only + without_state, self.index['metadata']['count'])
        for state in states:
            fips = state['state_fips']
            mapped = sum(int(row[PRIMARY]) for row in counties if row['state_fips'] == fips)
            no_county = sum(int(row[PRIMARY]) for row in unmatched if row['state_fips'] == fips)
            self.assertEqual(int(state[WITHOUT_COUNTY]), no_county)
            self.assertEqual(int(state[PRIMARY]), mapped + no_county)
        comparisons = {(r['level'], r['fips']): r for r in read_csv(self.out / 'count_comparison.csv')}
        self.assertEqual(comparisons['state', '78']['previous'], '')
        self.assertEqual(comparisons['state', '78']['updated'], '11')
        self.assertEqual(comparisons['county', '48201']['updated'], '2990')

    def test_city_assignments_still_reconcile(self):
        cities = json.loads((ROOT / 'web/public/data/index.json').read_text(encoding='utf-8'))['cities']
        unassigned = {r['city_id'] for r in read_csv(self.out / 'city_county_unassigned.csv')}
        assigned = self.index['cityCounty'].keys()
        self.assertEqual(assigned | unassigned, {c['id'] for c in cities})
        self.assertFalse(assigned & unassigned)

    def test_revisions_use_calendar_dates_and_identify_unresolved_conflicts(self):
        older = Victim(1977, '01', '01001', None, True, '123177')
        later = older._replace(qualifies=False, updated='10178')
        self.assertEqual(choose_revision(older, later), later)
        self.assertEqual(choose_revision(later, older), later)
        self.assertIsNone(choose_revision(later, later._replace(qualifies=True)).qualifies)
        with self.assertRaisesRegex(ValueError, 'geography'):
            choose_revision(older, later._replace(county='01003'))

    def test_victim_reader_preserves_fips_and_counts_male_offenders_beyond_first(self):
        sample = dict.fromkeys(FIELDS, '')
        sample.update(incident_key='local|1980|june|1', victim_num='1', year='1980', victim_sex='female',
                      victim_is_female='true', homicide_type='murder and non-negligent manslaughter',
                      any_male_offender='true', first_offender_is_male='false', n_male_offenders='2',
                      fips_state_code='01', state_abb='AL', state='alabama',
                      fips_state_county_code='01001', fips_county_code='001')
        state_only = dict(sample, victim_num='2', fips_state_code='', fips_state_county_code='', fips_county_code='')
        no_state = dict(state_only, victim_num='3', state_abb='', state='')
        wrong_county = dict(sample, victim_num='4', fips_state_county_code='02001')
        no_male = dict(sample, victim_num='5', any_male_offender='false', n_male_offenders='0')
        states = {'01': {'name': 'Alabama', 'state_abb': 'AL'}}
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'master.csv'
            with path.open('w', encoding='utf-8', newline='') as source:
                writer = csv.DictWriter(source, fieldnames=FIELDS)
                writer.writeheader()
                writer.writerows([sample, sample, state_only, no_state, wrong_county, no_male])
            victims, summary = read_victims(path, states, {'01001'})
        self.assertEqual([(v.state, v.county, v.qualifies) for v in victims],
                         [('01', '01001', True), ('01', '', True), ('', '', True),
                          ('01', '', True), ('01', '01001', False)])
        self.assertEqual(summary['duplicate_key_rows'], 1)


if __name__ == '__main__':
    unittest.main()
