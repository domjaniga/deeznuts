// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { anonymiseXml } from './anonymise.mjs';

const sample = `<?xml version="1.0" encoding="utf-8"?>
<session sessioncode="8762000001">
 <general><tablename>Secretville, 123456</tablename><nickname>realhero</nickname><gametype>Holdem NL €0.02/€0.04</gametype></general>
 <game gamecode="12600000001"><general><players>
  <player bet="€0.04" chips="€4" dealer="1" name="realhero" seat="1" win="€0"/>
  <player bet="€0.04" chips="€4" dealer="0" name="Villain Name" seat="4" win="€0.07"/>
 </players></general>
 <round no="1"><cards player="realhero" type="Pocket">HA SK</cards><action no="1" player="Villain Name" sum="€0" type="0"/></round></game>
 <game gamecode="12600000002"><general><players>
  <player bet="€0" chips="€4" dealer="1" name="realhero" seat="1" win="€0"/>
  <player bet="€0" chips="€4" dealer="0" name="Third" seat="4" win="€0"/>
 </players></general></game>
</session>`;

test('hero becomes Hero and other players become P01, P02 in order of appearance', () => {
  const { text } = anonymiseXml(sample, { fileIndex: 0 });
  assert.ok(text.includes('name="Hero"'));
  assert.ok(text.includes('player="Hero"'));
  assert.ok(text.includes('<nickname>Hero</nickname>'));
  assert.ok(text.includes('name="P01"'));
  assert.ok(text.includes('player="P01"'));
  assert.ok(text.includes('name="P02"'));
});

test('no original name, table or id survives', () => {
  const { text } = anonymiseXml(sample, { fileIndex: 3 });
  for (const secret of [
    'realhero',
    'Villain Name',
    'Third',
    'Secretville',
    '123456',
    '8762000001',
    '12600000001',
    '12600000002',
  ]) {
    assert.ok(!text.includes(secret), `leaked: ${secret}`);
  }
});

test('ids are synthetic, unique per game and distinct between files', () => {
  const a = anonymiseXml(sample, { fileIndex: 0 }).text;
  const b = anonymiseXml(sample, { fileIndex: 1 }).text;
  const codes = (t) => [...t.matchAll(/gamecode="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(codes(a)).size, 2);
  assert.equal(codes(a).filter((c) => codes(b).includes(c)).length, 0);
  assert.match(a, /sessioncode="5\d+"/);
});

test('amounts, cards, seats and structure are untouched', () => {
  const { text } = anonymiseXml(sample, { fileIndex: 0 });
  assert.ok(text.includes('€0.07'));
  assert.ok(text.includes('HA SK'));
  assert.ok(text.includes('seat="4"'));
  assert.ok(text.includes('Holdem NL €0.02/€0.04'));
});

test('the same input gives the same output (deterministic)', () => {
  assert.equal(
    anonymiseXml(sample, { fileIndex: 2 }).text,
    anonymiseXml(sample, { fileIndex: 2 }).text,
  );
});

test('reports the hero name it replaced', () => {
  assert.equal(anonymiseXml(sample, { fileIndex: 0 }).hero, 'realhero');
});
