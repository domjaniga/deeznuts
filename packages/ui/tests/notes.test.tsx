import userEvent from '@testing-library/user-event';
import { cleanup, render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { heroDecisionSteps, type Hand } from '@felt/core';
import { App } from '../src/app/App';
import { screen, setup, waitFor } from './support';

const pick = async (storage: Awaited<ReturnType<typeof setup>>['storage']): Promise<Hand> =>
  (await storage.hands.all())
    .filter((h) => heroDecisionSteps(h, 'Hero').length >= 2)
    .sort((a, b) => a.id.localeCompare(b.id))[0]!;

describe('R7: notes, tags and star', () => {
  it('saves a note, a star and tags, and they are there after a reload', async () => {
    const user = userEvent.setup();
    const ctx = await setup({ imported: true });
    const hand = await pick(ctx.storage);
    window.location.hash = `#/replay/${encodeURIComponent(hand.id)}`;
    await screen.findByTestId('table');

    await user.type(
      screen.getByRole('textbox', { name: 'Notes' }),
      'Should I have folded the river?',
    );
    await user.tab(); // leaving the box saves
    await user.click(screen.getByRole('button', { name: 'Star this hand' }));
    await user.type(screen.getByRole('textbox', { name: 'Add tag' }), 'river decision');
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.click(screen.getByRole('button', { name: 'mistake' }));

    await waitFor(async () => {
      const note = await ctx.storage.notes.get(hand.id);
      expect(note?.text).toBe('Should I have folded the river?');
      expect(note?.starred).toBe(true);
      expect((await ctx.storage.tags.where('handId', hand.id)).map((t) => t.tag).sort()).toEqual([
        'mistake',
        'river decision',
      ]);
    });

    // "reload": a fresh app on the same storage
    cleanup();
    render(<App services={ctx.services} />);
    await screen.findByTestId('table');
    expect((screen.getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement).value).toBe(
      'Should I have folded the river?',
    );
    expect(
      screen.getByRole('button', { name: 'Star this hand' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Remove tag mistake' })).toBeTruthy();
  });

  it('removes a tag and clears the star', async () => {
    const user = userEvent.setup();
    const ctx = await setup({ imported: true });
    const hand = await pick(ctx.storage);
    await ctx.storage.tags.put({ id: `${hand.id}|tilt`, handId: hand.id, tag: 'tilt' });
    await ctx.storage.notes.put({ handId: hand.id, text: '', starred: true, updatedAt: 1 });
    window.location.hash = `#/replay/${encodeURIComponent(hand.id)}`;
    await screen.findByTestId('table');
    await user.click(await screen.findByRole('button', { name: 'Remove tag tilt' }));
    await user.click(screen.getByRole('button', { name: 'Star this hand' }));
    await waitFor(async () => {
      expect(await ctx.storage.tags.where('handId', hand.id)).toEqual([]);
      expect((await ctx.storage.notes.get(hand.id))?.starred).toBe(false);
    });
  });
});

describe('R7: searching notes', () => {
  it('finds hands by note text and by tag, and links to the replay', async () => {
    const user = userEvent.setup();
    const ctx = await setup({ imported: true });
    const hands = (await ctx.storage.hands.all()).sort((a, b) => a.id.localeCompare(b.id));
    await ctx.storage.notes.put({
      handId: hands[0]!.id,
      text: 'villain overbets the river a lot',
      starred: false,
      updatedAt: 1,
    });
    await ctx.storage.notes.put({
      handId: hands[1]!.id,
      text: 'nice hero call',
      starred: true,
      updatedAt: 2,
    });
    await ctx.storage.tags.put({ id: `${hands[2]!.id}|tilt`, handId: hands[2]!.id, tag: 'tilt' });
    window.location.hash = '#/notes';
    const list = await screen.findByRole('list', { name: 'Noted hands' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3));

    await user.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'overbets');
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));
    await user.clear(screen.getByRole('searchbox', { name: 'Search notes' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'TILT');
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));
    expect(
      within(list)
        .getByRole('link', { name: /replay/i })
        .getAttribute('href'),
    ).toContain(encodeURIComponent(hands[2]!.id));
  });

  it('says so when there are no notes yet', async () => {
    await setup({ imported: true, route: '#/notes' });
    expect(await screen.findByText(/no notes yet/i)).toBeTruthy();
  });
});
