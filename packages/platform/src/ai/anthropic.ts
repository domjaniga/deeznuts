import Anthropic from '@anthropic-ai/sdk';
import { AiError, type AiProvider, type AiRequest, type AiResponse } from './provider';

/**
 * Calls the Claude API straight from the browser with the user's own key. The SDK calls this opt-in
 * `dangerouslyAllowBrowser`: it is acceptable here because the key belongs to the person running the
 * page and is stored only on their machine. Only used after the user confirmed the exact text to send.
 */
export class AnthropicBrowserProvider implements AiProvider {
  readonly id = 'anthropic-browser';
  readonly label = 'Claude (your own API key)';

  /** `getKey` is read on every call so a changed key in Settings is used at once. */
  constructor(
    private readonly getKey: () => string,
    private readonly make: (apiKey: string) => Anthropic = (apiKey) =>
      new Anthropic({ apiKey, dangerouslyAllowBrowser: true }),
  ) {}

  async complete(request: AiRequest, signal?: AbortSignal): Promise<AiResponse> {
    const key = this.getKey();
    if (key === '') throw new AiError('no-key', 'No API key saved. Add one in Settings.');
    try {
      const response = await this.make(key).beta.messages.create(
        {
          model: request.model,
          max_tokens: request.maxOutputTokens,
          system: request.system,
          messages: [{ role: 'user', content: request.user }],
          output_config: {
            effort: 'medium',
            format: { type: 'json_schema', schema: request.schema as Record<string, unknown> },
          },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        signal ? { signal } : {},
      );
      if (response.stop_reason === 'refusal')
        throw new AiError('refusal', 'The model declined to review this session.');
      if (response.stop_reason === 'max_tokens')
        throw new AiError('truncated', 'The answer was cut off. Try again with fewer hands.');
      const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
      return {
        text,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        model: response.model,
      };
    } catch (error) {
      throw toAiError(error);
    }
  }
}

/** Maps SDK errors to plain kinds; never includes the key or the request in the message. */
export function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  )
    return new AiError('auth', 'Anthropic rejected the API key. Check it in Settings.');
  if (error instanceof Anthropic.RateLimitError)
    return new AiError('rate-limit', 'Rate limited or out of credit. Try again later.');
  if (error instanceof Anthropic.APIConnectionError)
    return new AiError('network', 'Could not reach Anthropic. Check your connection (offline?).');
  if (error instanceof Anthropic.APIError)
    return new AiError('other', `Anthropic returned an error (${error.status ?? '?'}).`);
  return new AiError('other', 'The review failed.');
}
