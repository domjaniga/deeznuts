import userEvent from '@testing-library/user-event';
import { fireEvent, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { heroDecisionSteps, mulberry32, type Hand } from '@felt/core';
import type { Storage } from '@felt/platform';
import { screen, setup, waitFor } from './support';

const services = { random: mulberry32(4) };
const VERDICT = /Good decision|Bad decision|Close call|Judgement call/;

async function postflopHand(storage: Storage): Promise<Hand> {
  const hands = (await storage.hands.all())
    .filter(
      (h) =>
        heroDecisionSteps(h, 'Hero').length >= 3 &&
        h.actions.some((a) => a.street === 'FLOP') &&
        h.actions.some((a) => a.street === 'TURN'),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  return hands[0]!;
}
const open = async (hand: Hand) => {
  window.location.hash = `#/replay/${encodeURIComponent(hand.id)}`;
  await screen.findByTestId('table');
};
const stepNo = () => Number(/Step (\d+)/.exec(screen.getByTestId('step').textContent!)![1]);

describe('easier navigation', () => {
  it('jumps to a street from the street buttons', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    await open(hand);
    await user.click(screen.getByRole('button', { name: 'Flop' }));
    expect(stepNo()).toBe(hand.actions.findIndex((a) => a.street === 'FLOP'));
    await user.click(screen.getByRole('button', { name: 'Turn' }));
    expect(stepNo()).toBe(hand.actions.findIndex((a) => a.street === 'TURN'));
    await user.click(screen.getByRole('button', { name: 'Preflop' }));
    expect(stepNo()).toBeLessThan(hand.actions.findIndex((a) => a.street === 'FLOP'));
  });

  it('disables a street button when the hand never got there', async () => {
    const { storage } = await setup({ imported: true, services });
    const hand = (await storage.hands.all()).find(
      (h) =>
        !h.actions.some((a) => a.street === 'RIVER') && heroDecisionSteps(h, 'Hero').length > 0,
    )!;
    await open(hand);
    expect(screen.getByRole('button', { name: 'River' }).hasAttribute('disabled')).toBe(true);
  });

  it('jumps between your decisions', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    const decisions = heroDecisionSteps(hand, 'Hero');
    await open(hand);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await user.click(screen.getByRole('button', { name: 'Next decision' }));
    expect(stepNo()).toBe(decisions[0]);
    await user.click(screen.getByRole('button', { name: 'Next decision' }));
    expect(stepNo()).toBe(decisions[1]);
    await user.click(screen.getByRole('button', { name: 'Previous decision' }));
    expect(stepNo()).toBe(decisions[0]);
  });

  it('has a slider for the step', async () => {
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    await open(hand);
    const slider = screen.getByRole('slider', { name: 'Step' }) as HTMLInputElement;
    expect(slider.max).toBe(String(hand.actions.length));
    fireEvent.change(slider, { target: { value: '3' } });
    expect(stepNo()).toBe(3);
  });
});

describe('decision analysis', () => {
  it('shows pot odds, equity, EV and a verdict at your decision', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    await open(hand);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await user.click(screen.getByRole('button', { name: 'Next decision' }));
    const panel = await screen.findByRole('region', { name: 'Decision analysis' });
    await waitFor(() => expect(panel.textContent).toMatch(VERDICT));
    await user.click(screen.getByRole('button', { name: 'Next decision' }));
    await user.click(screen.getByRole('button', { name: 'Next decision' }));
    const later = await screen.findByRole('region', { name: 'Decision analysis' });
    await waitFor(() => expect(later.textContent).toMatch(/equity/i));
    expect(later.textContent).toMatch(/\d+%/);
  });

  it('puts a good/bad badge next to each of your actions in the log', async () => {
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    await open(hand);
    const log = screen.getByRole('list', { name: 'Actions' });
    await waitFor(() =>
      expect(log.querySelectorAll('[data-verdict]').length).toBe(
        heroDecisionSteps(hand, 'Hero').length,
      ),
    );
    for (const b of log.querySelectorAll('[data-verdict]'))
      expect(['good', 'bad', 'close', 'neutral']).toContain(b.getAttribute('data-verdict'));
  });

  it('explains each decision at the bottom: why, what to do, how to spot it', async () => {
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    await open(hand);
    const review = await screen.findByRole('region', { name: 'Hand review' });
    await waitFor(() =>
      expect(within(review).getAllByRole('article').length).toBe(
        heroDecisionSteps(hand, 'Hero').length,
      ),
    );
    const first = within(review).getAllByRole('article')[0]!;
    for (const heading of ['Why', 'What to do', 'How to spot it'])
      expect(within(first).getByRole('heading', { name: heading })).toBeTruthy();
  });

  it('keeps the verdict hidden in pause mode until you have answered', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    await open(hand);
    await user.click(screen.getByRole('checkbox', { name: 'Pause before my decisions' }));
    await user.click(screen.getByRole('button', { name: 'Start' }));
    for (let i = 0; i < 30 && !screen.queryByRole('group', { name: 'Your decision' }); i++)
      await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByText(VERDICT)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Hand review' })?.textContent ?? '').not.toMatch(
      VERDICT,
    );
    await user.click(
      within(screen.getByRole('group', { name: 'Your decision' })).getAllByRole('button')[0]!,
    );
    expect((await screen.findByRole('region', { name: 'Decision analysis' })).textContent).toMatch(
      VERDICT,
    );
  });

  it('cannot jump past an unanswered decision in pause mode', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true, services });
    const hand = await postflopHand(storage);
    const decisions = heroDecisionSteps(hand, 'Hero');
    await open(hand);
    await user.click(screen.getByRole('checkbox', { name: 'Pause before my decisions' }));
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await user.click(screen.getByRole('button', { name: 'End' }));
    expect(stepNo()).toBe(decisions[0]);
  });
});
