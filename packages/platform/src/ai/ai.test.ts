import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../memory/memoryStorage';
import { exportData } from '../store/exportImport';
import { saveSettings } from '../store/settings';
import { AnthropicBrowserProvider, toAiError } from './anthropic';
import { AiError, FakeAiProvider, type AiRequest } from './provider';
import {
  MemoryKeyValue,
  aiReady,
  loadAiSettings,
  maskKey,
  saveAiSettings,
  AI_SETTINGS_STORAGE_KEY,
} from './settings';

const req: AiRequest = {
  model: 'claude-opus-5-5',
  system: 's',
  user: 'u',
  maxOutputTokens: 10,
  schema: {},
};

describe('SR3: AI settings and key store', () => {
  it('is off with no key by default', () => {
    const s = loadAiSettings(new MemoryKeyValue());
    expect(s).toEqual({ enabled: false, apiKey: '', model: 'claude-opus-5-5' });
    expect(aiReady(s)).toBe(false);
  });

  it('saves a patch, trims the key, falls back for an unknown model, survives junk', () => {
    const kv = new MemoryKeyValue();
    saveAiSettings(kv, { enabled: true, apiKey: '  sk-ant-abc  ', model: 'nope' });
    expect(loadAiSettings(kv)).toEqual({
      enabled: true,
      apiKey: 'sk-ant-abc',
      model: 'claude-opus-5-5',
    });
    expect(aiReady(loadAiSettings(kv))).toBe(true);
    saveAiSettings(kv, { model: 'claude-haiku-5-5' });
    expect(loadAiSettings(kv).apiKey).toBe('sk-ant-abc');
    kv.setItem(AI_SETTINGS_STORAGE_KEY, '{oops');
    expect(loadAiSettings(kv).enabled).toBe(false);
  });

  it('keeps the key out of the database and its exports', async () => {
    const kv = new MemoryKeyValue();
    const db = new MemoryStorage();
    saveAiSettings(kv, { enabled: true, apiKey: 'sk-ant-SECRETKEY1234' });
    await saveSettings(db, { heroNames: ['x'] });
    expect(await exportData(db, { anonymise: false })).not.toContain('SECRETKEY');
    expect(maskKey('sk-ant-SECRETKEY1234')).toBe('sk-ant-…1234');
    expect(maskKey('short')).toBe('••••');
  });
});

describe('SR3: providers', () => {
  it('the fake provider returns scripted text, errors and records requests', async () => {
    const fake = new FakeAiProvider('{"a":1}', new AiError('rate-limit', 'slow down'));
    expect((await fake.complete(req)).text).toBe('{"a":1}');
    await expect(fake.complete(req)).rejects.toMatchObject({ kind: 'rate-limit' });
    expect(fake.requests).toHaveLength(2);
  });

  it('the Claude provider refuses to run without a key and sends nothing', async () => {
    let made = 0;
    const p = new AnthropicBrowserProvider(
      () => '',
      () => {
        made++;
        return new Anthropic({ apiKey: 'x', dangerouslyAllowBrowser: true });
      },
    );
    await expect(p.complete(req)).rejects.toMatchObject({ kind: 'no-key' });
    expect(made).toBe(0);
  });

  it('the Claude provider sends the model, schema and caps, and reads text and usage', async () => {
    let body: Record<string, unknown> = {};
    const client = {
      beta: {
        messages: {
          create: (b: Record<string, unknown>) => {
            body = b;
            return Promise.resolve({
              stop_reason: 'end_turn',
              model: 'claude-opus-5-5',
              content: [{ type: 'thinking' }, { type: 'text', text: '{"ok":true}' }],
              usage: { input_tokens: 1200, output_tokens: 300 },
            });
          },
        },
      },
    } as unknown as Anthropic;
    const p = new AnthropicBrowserProvider(
      () => 'sk-ant-k',
      () => client,
    );
    const r = await p.complete({ ...req, schema: { type: 'object' } });
    expect(r).toEqual({
      text: '{"ok":true}',
      inputTokens: 1200,
      outputTokens: 300,
      model: 'claude-opus-5-5',
    });
    expect(body['max_tokens']).toBe(10);
    expect(body['model']).toBe('claude-opus-5-5');
    expect(JSON.stringify(body)).toContain('json_schema');
  });

  it('maps refusals and cut-off answers to clear errors', async () => {
    const make = (stop: string) =>
      ({
        beta: {
          messages: {
            create: () => Promise.resolve({ stop_reason: stop, content: [], usage: {} }),
          },
        },
      }) as unknown as Anthropic;
    await expect(
      new AnthropicBrowserProvider(
        () => 'k',
        () => make('refusal'),
      ).complete(req),
    ).rejects.toMatchObject({ kind: 'refusal' });
    await expect(
      new AnthropicBrowserProvider(
        () => 'k',
        () => make('max_tokens'),
      ).complete(req),
    ).rejects.toMatchObject({ kind: 'truncated' });
  });

  it('maps SDK errors without leaking the key', () => {
    const auth = toAiError(
      new Anthropic.AuthenticationError(401, {}, 'bad key sk-ant-LEAK', new Headers()),
    );
    expect(auth.kind).toBe('auth');
    expect(auth.message).not.toContain('LEAK');
    expect(toAiError(new Anthropic.APIConnectionError({ message: 'offline' })).kind).toBe(
      'network',
    );
    expect(toAiError(new Error('x')).kind).toBe('other');
  });
});
