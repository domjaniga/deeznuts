/**
 * Parse Fortuna XML hand histories and print them in the text format of the earlier PowerShell
 * hand logs, so the output can be diffed against them (test P16).
 *
 *   pnpm exec tsx scripts/parse.ts --hero <nickname> <file.xml> [...]
 *
 * Lives outside @felt/core because it reads files; the core stays free of platform APIs.
 */
import { readFileSync } from 'node:fs';
import {
  fortunaAdapter,
  formatHandText,
  formatSessionHeader,
  heroPlayed,
} from '../packages/core/src';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
let hero: string | undefined;
const files: string[] = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i] as string;
  if (arg === '--hero') hero = args[++i];
  else files.push(arg);
}
if (files.length === 0) fail('usage: parse --hero <nickname> <file.xml> [...]');

for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    fail(`Cannot read ${file}`);
  }
  let result;
  try {
    result = fortunaAdapter.parse(text, { heroNames: hero ? [hero] : [] });
  } catch (error) {
    fail(`${file}: ${error instanceof Error ? error.message : 'parse failed'}`);
  }
  const session = result.sessions[0];
  if (!session) continue;
  const name = hero ?? session.heroName ?? '';
  console.log(formatSessionHeader(session));
  console.log('');
  let dealt = 0;
  let net = 0;
  for (const hand of result.hands) {
    if (!heroPlayed(hand, name)) continue;
    dealt++;
    net += hand.heroNet ?? 0;
    console.log(formatHandText(hand, name, session).join('\n'));
    console.log('');
  }
  const sign = net < 0 ? '-' : '+';
  console.log(
    `Hands dealt to hero: ${dealt}   Total net: ${sign}${(Math.abs(net) / 100).toFixed(2)} EUR`,
  );
}
