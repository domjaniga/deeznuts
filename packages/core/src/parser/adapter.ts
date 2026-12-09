import type { ParseResult, ParseSettings } from '../model/types';

/** One implementation per site/file format. The rest of the app only sees the common model. */
export interface FormatAdapter {
  /** Short lowercase id used as the id prefix, e.g. "fortuna". */
  readonly site: string;
  /** Cheap check on the file name and its first few hundred characters. */
  detect(fileName: string, head: string): boolean;
  /** Parse the whole file text. Must not throw on bad hands: report them as warnings. */
  parse(text: string, settings: ParseSettings): ParseResult;
}

export class AdapterRegistry {
  private readonly adapters: readonly FormatAdapter[];

  constructor(adapters: readonly FormatAdapter[]) {
    const seen = new Set<string>();
    for (const a of adapters) {
      if (seen.has(a.site)) throw new Error(`Duplicate adapter for site "${a.site}"`);
      seen.add(a.site);
    }
    this.adapters = adapters;
  }

  /** First adapter that recognises the file, or undefined (unknown formats are reported, not guessed). */
  find(fileName: string, head: string): FormatAdapter | undefined {
    return this.adapters.find((a) => a.detect(fileName, head));
  }
}
