import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AiError,
  FakeAiProvider,
  MemoryKeyValue,
  loadAiSettings,
  saveAiSettings,
} from '@felt/platform';
import { screen, setup } from './support';

const LONG = { timeout: 30_000 };
const KEY = 'sk-ant-TESTKEY-1234567890';

async function sessionPage(provider: FakeAiProvider, on = true) {
  const store = new MemoryKeyValue();
  if (on) saveAiSettings(store, { enabled: true, apiKey: KEY });
  const ctx = await setup({ imported: true, services: { ai: { store, provider } } });
  const sessions = (await ctx.storage.sessions.all()).sort((a, b) => a.id.localeCompare(b.id));
  window.location.hash = `#/sessions/${encodeURIComponent(sessions[1]!.id)}`;
  return { ...ctx, store };
}

const ANSWER = JSON.stringify({
  summary: 'You called too light on the river.',
  mistakes: [
    { hand: 'H1', title: 'Light river call', explanation: 'No pair.', fix: 'Fold.' },
    { hand: 'H99', title: 'Made up', explanation: 'x', fix: 'y' },
  ],
  leaks: [{ name: 'Calling too wide', evidence: 'L3 fired', advice: 'Fold more.' }],
  strengths: ['Tight preflop'],
  study: [{ topic: 'Pot odds', why: 'Bad calls', drill: 'Odds quiz' }],
});

describe('SR4: AI review panel', () => {
  it('is off by default: no button, a pointer to Settings, nothing sent', async () => {
    const fake = new FakeAiProvider(ANSWER);
    await sessionPage(fake, false);
    const panel = await screen.findByRole('region', { name: 'AI review' });
    expect(within(panel).queryByRole('button')).toBeNull();
    expect(within(panel).getByRole('link', { name: 'Settings' })).toBeTruthy();
    expect(fake.requests).toHaveLength(0);
  });

  it('shows the exact text first, sends only after the click, then shows the answer with links', async () => {
    const user = userEvent.setup();
    const fake = new FakeAiProvider(ANSWER);
    await sessionPage(fake);
    const panel = await screen.findByRole('region', { name: 'AI review' });
    await user.click(await within(panel).findByRole('button', { name: /Review with AI/ }, LONG));
    const dialog = await screen.findByRole('dialog', { name: 'Send to Claude?' });
    const shown = within(dialog).getByLabelText('Text to be sent').textContent ?? '';
    expect(shown).toContain('H1:');
    expect(shown).toContain('Session:');
    expect(fake.requests).toHaveLength(0);

    await user.click(within(dialog).getByRole('button', { name: 'Send to Claude' }));
    const result = await screen.findByLabelText('AI review result');
    expect(fake.requests).toHaveLength(1);
    expect(shown).toBe(
      `SYSTEM:\n${fake.requests[0]!.system}\n\nMESSAGE:\n${fake.requests[0]!.user}`,
    );
    expect(result.textContent).toContain('You called too light on the river.');
    expect(within(result).getByRole('link', { name: 'Open hand' }).getAttribute('href')).toMatch(
      /^#\/replay\//,
    );
    expect(result.textContent).not.toContain('Made up');
    expect(result.textContent).toContain('1 item(s) about hands that were not sent');
    expect(document.body.textContent).not.toContain(KEY);
  }, 60_000);

  it('Cancel sends nothing; the action-log option changes the text that will be sent', async () => {
    const user = userEvent.setup();
    const fake = new FakeAiProvider(ANSWER);
    await sessionPage(fake);
    const panel = await screen.findByRole('region', { name: 'AI review' });
    await user.click(await within(panel).findByRole('button', { name: /Review with AI/ }, LONG));
    const dialog = await screen.findByRole('dialog', { name: 'Send to Claude?' });
    const before = within(dialog).getByLabelText('Text to be sent').textContent ?? '';
    expect(before).not.toContain('Action log');
    await user.click(within(dialog).getByRole('checkbox'));
    expect(within(dialog).getByLabelText('Text to be sent').textContent).toContain('Action log');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Send to Claude?' })).toBeNull();
    expect(fake.requests).toHaveLength(0);
  }, 60_000);

  it('shows provider errors and bad answers without breaking the page', async () => {
    const user = userEvent.setup();
    const fake = new FakeAiProvider(
      new AiError('network', 'Could not reach Anthropic.'),
      'not json',
    );
    await sessionPage(fake);
    const panel = await screen.findByRole('region', { name: 'AI review' });
    const open = async () => {
      await user.click(await within(panel).findByRole('button', { name: /Review with AI/ }, LONG));
      await user.click(await screen.findByRole('button', { name: 'Send to Claude' }));
    };
    await open();
    expect((await within(panel).findByRole('alert')).textContent).toBe(
      'Could not reach Anthropic.',
    );
    await open();
    expect((await within(panel).findByRole('alert')).textContent).toBe(
      'The answer was not valid JSON.',
    );
    expect(screen.getByRole('region', { name: 'Session rating' })).toBeTruthy();
  }, 60_000);
});

describe('SR4: AI settings section', () => {
  it('saves the key and switches on, shows only a masked key, and can remove it', async () => {
    const user = userEvent.setup();
    const store = new MemoryKeyValue();
    await setup({ route: '#/settings', services: { ai: { store } } });
    const section = await screen.findByRole('region', { name: 'AI review' });
    expect(loadAiSettings(store).enabled).toBe(false);
    await user.click(within(section).getByRole('checkbox', { name: /Enable AI review/ }));
    await user.type(within(section).getByLabelText('Anthropic API key'), KEY);
    await user.click(within(section).getByRole('button', { name: 'Save key' }));
    expect(loadAiSettings(store)).toMatchObject({ enabled: true, apiKey: KEY });
    expect(section.textContent).not.toContain(KEY);
    expect(section.textContent).toContain('sk-ant-…7890');
    await user.click(within(section).getByRole('button', { name: 'Remove key' }));
    expect(loadAiSettings(store).apiKey).toBe('');
  });

  it('shows no AI section when the app has no AI services', async () => {
    await setup({ route: '#/settings' });
    await screen.findByRole('heading', { name: 'Settings' });
    expect(screen.queryByRole('region', { name: 'AI review' })).toBeNull();
  });
});
