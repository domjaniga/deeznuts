import { describe, expect, it } from 'vitest';
import { CORE_API_VERSION } from './index';

describe('T1: test runner works', () => {
  it('loads the core package', () => {
    expect(CORE_API_VERSION).toBe(1);
  });
});
