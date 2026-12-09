import { describe, expect, it } from 'vitest';
import { MemoryFileSystem } from '../src/memory/memoryFileSystem';
import { MemoryFolder } from '../src/memory/memoryFiles';

describe('MemoryFileSystem', () => {
  it('hands out the prepared folders one per pick and remembers them', async () => {
    const a = new MemoryFolder('a', 'A', []);
    const b = new MemoryFolder('b', 'B', []);
    const fs = new MemoryFileSystem([a, b]);
    expect(await fs.pickFolder()).toBe(a);
    expect(await fs.restore()).toEqual([a]);
    expect(await fs.pickFolder()).toBe(b);
    expect(await fs.pickFolder()).toBeUndefined();
    await fs.forget('a');
    expect(await fs.restore()).toEqual([b]);
  });
});
