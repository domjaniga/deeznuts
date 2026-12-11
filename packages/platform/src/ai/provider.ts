/**
 * AI providers for the session review (plan M13.11). The prompt and answer format live in @felt/core;
 * a provider only moves one request to a model and returns the text. A later provider can talk to the
 * local helper server of plan M12.2 without touching the callers.
 */

export interface AiRequest {
  model: string;
  system: string;
  user: string;
  maxOutputTokens: number;
  /** JSON schema the answer must follow (structured output). */
  schema: object;
}

export interface AiResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
  /** The model that actually answered (a fallback may differ from the one asked for). */
  model: string;
}

export type AiErrorKind =
  'no-key' | 'auth' | 'rate-limit' | 'network' | 'refusal' | 'truncated' | 'other';

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export interface AiProvider {
  id: string;
  label: string;
  complete(request: AiRequest, signal?: AbortSignal): Promise<AiResponse>;
}

/** Scripted provider for tests and demos: returns or throws what it was given, records what it saw. */
export class FakeAiProvider implements AiProvider {
  readonly id = 'fake';
  readonly label = 'Fake provider (no network)';
  readonly requests: AiRequest[] = [];
  private readonly queue: (AiResponse | AiError | string)[];

  constructor(...answers: (AiResponse | AiError | string)[]) {
    this.queue = answers;
  }

  complete(request: AiRequest): Promise<AiResponse> {
    this.requests.push(request);
    const next = this.queue.length > 1 ? this.queue.shift() : this.queue[0];
    if (next === undefined) return Promise.reject(new AiError('other', 'No answer scripted.'));
    if (next instanceof AiError) return Promise.reject(next);
    if (typeof next === 'string')
      return Promise.resolve({
        text: next,
        inputTokens: 1000,
        outputTokens: 500,
        model: request.model,
      });
    return Promise.resolve(next);
  }
}
