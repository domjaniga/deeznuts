import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fortunaAdapter } from '../../src/parser/formats/fortuna';
import { computeNets } from '../../src/parser/net';
import { stateAt } from '../../src/replay/state';

const dir = join(__dirname, '..', 'fixtures', 'anonymised');
const files = ['fixture-1.xml', 'fixture-2.xml', 'fixture-3.xml', 'fixture-4.xml', 'fixture-5.xml'];

describe('R9: replay state over every fixture hand', () => {
  for (const file of files) {
    it(`${file}: final stacks = start + net, pot paid out, chips conserved at every step`, () => {
      const r = fortunaAdapter.parse(readFileSync(join(dir, file), 'utf8'), {
        heroNames: ['Hero'],
      });
      for (const hand of r.hands) {
        const nets = computeNets(
          hand.players.map((p) => ({
            name: p.name,
            bet: p.bet,
            win: p.win,
            ...(p.dead ? { dead: p.dead } : {}),
          })),
        );
        const total = hand.players.reduce((n, p) => n + p.startStack, 0);
        let previousBoard = 0;
        for (let step = 0; step <= hand.actions.length; step++) {
          const s = stateAt(hand, step, 'Hero');
          const inPlay =
            s.players.reduce((n, p) => n + p.stack + p.bet, 0) +
            (s.final ? 0 : s.pot - s.players.reduce((n, p) => n + p.bet, 0));
          if (!s.final) expect(inPlay, `${hand.id} step ${step}`).toBe(total);
          expect(
            s.players.every((p) => p.stack >= 0),
            `${hand.id} step ${step}: negative stack`,
          ).toBe(true);
          expect(s.board.length).toBeGreaterThanOrEqual(previousBoard);
          previousBoard = s.board.length;
        }
        const end = stateAt(hand, hand.actions.length, 'Hero');
        expect(end.pot).toBe(0);
        for (const p of end.players) {
          const start = hand.players.find((x) => x.name === p.name)!.startStack;
          expect(p.stack, `${hand.id} ${p.name}`).toBe(start + (nets.get(p.name) ?? 0));
        }
      }
    });
  }
});
