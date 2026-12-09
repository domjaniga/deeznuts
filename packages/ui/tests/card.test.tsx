/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseCard } from '@felt/core';
import { CardView, SUIT_COLOR_VARS } from '../src/components/Card';

const css = readFileSync(join(__dirname, '..', 'src', 'styles.css'), 'utf8');

describe('R10: card colours', () => {
  it('uses spades grey, hearts red, diamonds blue, clubs green', () => {
    expect(SUIT_COLOR_VARS).toEqual({
      s: 'var(--suit-s)',
      h: 'var(--suit-h)',
      d: 'var(--suit-d)',
      c: 'var(--suit-c)',
    });
    const colour = (name: string) =>
      new RegExp(`--suit-${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css)?.[1];
    const [s, h, d, c] = ['s', 'h', 'd', 'c'].map(colour) as [string, string, string, string];
    const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    // grey: channels close together; red/blue/green: that channel clearly dominates
    expect(
      Math.max(...[0, 1, 2].map((i) => channel(s, i))) -
        Math.min(...[0, 1, 2].map((i) => channel(s, i))),
    ).toBeLessThan(40);
    expect(channel(h, 0)).toBeGreaterThan(channel(h, 1) + 60);
    expect(channel(d, 2)).toBeGreaterThan(channel(d, 0) + 60);
    expect(channel(c, 1)).toBeGreaterThan(channel(c, 0) + 40);
  });

  it('renders rank and suit with an accessible name and the suit colour', () => {
    const { getByLabelText } = render(<CardView card={parseCard('Td')} />);
    const el = getByLabelText('Ten of diamonds');
    expect(el.textContent).toBe('10♦');
    expect(el.getAttribute('data-suit')).toBe('d');
    expect((el as HTMLElement).style.color).toBe('var(--suit-d)');
  });

  it('renders a card back when the card is hidden', () => {
    const { getByLabelText } = render(<CardView />);
    expect(getByLabelText('Hidden card')).toBeTruthy();
  });
});
