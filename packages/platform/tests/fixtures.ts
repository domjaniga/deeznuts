import f1 from '../../core/tests/fixtures/anonymised/fixture-1.xml?raw';
import f2 from '../../core/tests/fixtures/anonymised/fixture-2.xml?raw';
import f3 from '../../core/tests/fixtures/anonymised/fixture-3.xml?raw';
import f4 from '../../core/tests/fixtures/anonymised/fixture-4.xml?raw';
import f5 from '../../core/tests/fixtures/anonymised/fixture-5.xml?raw';

/** Anonymised fixture files and how many hands each holds (golden totals in @felt/core). */
export const FIXTURES = [
  { name: 'fixture-1.xml', text: f1, hands: 15 },
  { name: 'fixture-2.xml', text: f2, hands: 36 },
  { name: 'fixture-3.xml', text: f3, hands: 1 },
  { name: 'fixture-4.xml', text: f4, hands: 110 },
  { name: 'fixture-5.xml', text: f5, hands: 26 },
] as const;

export const TOTAL_HANDS = FIXTURES.reduce((n, f) => n + f.hands, 0);
