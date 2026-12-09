import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { heroDecisionSteps, firstPlayStep, type Hand } from '@felt/core';
import type { Storage } from '@felt/platform';
import { screen, setup, waitFor } from './support';

const HERO = 'Hero';

/** A hand with several players and several hero decisions, so every control has something to do. */
async function richHand(storage: Storage): Promise<Hand> {
  const hands = (await storage.hands.all())
    .filter(
      (h) =>
        h.players.length >= 4 &&
        heroDecisionSteps(h, HERO).length >= 3 &&
        h.players.some((p) => p.name === HERO && p.cards),
    )
    .sort((a, b) => b.actions.length - a.actions.length || a.id.localeCompare(b.id));
  return hands[0]!;
}

const open = async (hand: Hand) => {
  window.location.hash = `#/replay/${encodeURIComponent(hand.id)}`;
  await screen.findByTestId('table');
};
const stepText = () => screen.getByTestId('step').textContent ?? '';
const seatStack = (name: string) =>
  Number(screen.getByTestId(`seat-${name}`).getAttribute('data-stack'));

describe('replayer page', () => {
  it('starts after the blinds with every player seated and the hero cards shown', async () => {
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    expect(stepText()).toContain(`Step ${firstPlayStep(hand)} of ${hand.actions.length}`);
    for (const p of hand.players) expect(screen.getByTestId(`seat-${p.name}`)).toBeTruthy();
    expect(within(screen.getByTestId(`seat-${HERO}`)).getAllByLabelText(/ of /).length).toBe(2);
  });

  it('R2: the last step shows start stack plus net for the hero', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    await user.click(screen.getByRole('button', { name: 'End' }));
    const start = hand.players.find((p) => p.name === HERO)!.startStack;
    expect(seatStack(HERO)).toBe(start + hand.heroNet!);
    expect(screen.getByTestId('pot').getAttribute('data-pot')).toBe('0');
  });

  it('steps forward and back and goes to the start', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    const first = firstPlayStep(hand);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(stepText()).toContain(`Step ${first + 1} of`);
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(stepText()).toContain(`Step ${first} of`);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(stepText()).toContain('Step 0 of');
    expect(screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled')).toBe(true);
  });

  it('R6: arrow keys, Home and End work and focus stays where it was', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    const before = document.activeElement;
    const first = firstPlayStep(hand);
    await user.keyboard('{ArrowRight}');
    expect(stepText()).toContain(`Step ${first + 1} of`);
    await user.keyboard('{ArrowLeft}');
    expect(stepText()).toContain(`Step ${first} of`);
    await user.keyboard('{End}');
    expect(stepText()).toContain(`Step ${hand.actions.length} of`);
    await user.keyboard('{Home}');
    expect(stepText()).toContain('Step 0 of');
    expect(document.activeElement).toBe(before);
  });

  it('R4: amounts switch between big blinds and money', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    expect(screen.getByTestId(`seat-${HERO}`).textContent).toMatch(/\d+\.\d bb/);
    expect(screen.getByTestId('pot').textContent).toMatch(/Pot \d+\.\d bb/);
    await user.click(screen.getByRole('button', { name: 'Show in money' }));
    await waitFor(() => expect(screen.getByTestId(`seat-${HERO}`).textContent).toMatch(/[€$]/));
    expect(screen.getByTestId(`seat-${HERO}`).textContent).not.toMatch(/ bb/);
  });

  it('lists the actions as a log, and clicking one jumps there', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    const log = screen.getByRole('list', { name: 'Actions' });
    const items = within(log).getAllByRole('listitem');
    expect(items).toHaveLength(hand.actions.length);
    await user.click(within(items[3]!).getByRole('button'));
    expect(stepText()).toContain('Step 4 of');
  });

  it('links back to the session and to the neighbouring hands', async () => {
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    expect(screen.getByRole('link', { name: /back to session/i })).toBeTruthy();
    expect(
      screen.getAllByRole('link', { name: /previous hand|next hand/i }).length,
    ).toBeGreaterThan(0);
  });

  it('says so when the hand does not exist', async () => {
    await setup({ imported: true });
    window.location.hash = '#/replay/fortuna%3A1';
    expect(await screen.findByText(/hand not found/i)).toBeTruthy();
  });
});

describe('R3: pause before my decision', () => {
  it('hides everything after the current step and asks before each hero action', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true });
    const hand = await richHand(storage);
    await open(hand);
    await user.click(screen.getByRole('checkbox', { name: 'Pause before my decisions' }));
    const decisions = heroDecisionSteps(hand, HERO);
    const log = () =>
      within(screen.getByRole('list', { name: 'Actions' })).queryAllByRole('listitem');
    expect(log().length).toBeLessThanOrEqual(firstPlayStep(hand));

    // advance until the prompt appears
    for (
      let i = 0;
      i < hand.actions.length && !screen.queryByRole('group', { name: 'Your decision' });
      i++
    ) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    const prompt = screen.getByRole('group', { name: 'Your decision' });
    const step = Number(stepText().match(/Step (\d+)/)![1]);
    expect(step).toBe(decisions[0]);
    expect(log()).toHaveLength(step); // the hero action is not in the log yet
    expect(screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')).toBe(true);

    await user.click(within(prompt).getAllByRole('button')[0]!);
    expect(screen.getByText(/In the game you/)).toBeTruthy();
    expect(log()).toHaveLength(step); // still hidden until the user moves on
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(log()).toHaveLength(step + 1);
  });
});
