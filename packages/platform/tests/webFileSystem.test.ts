import { describe, expect, it } from 'vitest';
import {
  WebFileSystem,
  type DirectoryHandleLike,
  type HandleStore,
} from '../src/web/webFileSystem';

const file = (name: string, text: string, lastModified: number) => ({
  kind: 'file' as const,
  name,
  getFile: () =>
    Promise.resolve({ size: text.length, lastModified, text: () => Promise.resolve(text) }),
});

class FakeDir implements DirectoryHandleLike {
  kind = 'directory' as const;
  perm: 'granted' | 'prompt' | 'denied' = 'granted';
  constructor(
    public name: string,
    public children: (ReturnType<typeof file> | FakeDir)[] = [],
  ) {}
  async *values() {
    for (const c of this.children) yield c;
  }
  queryPermission() {
    return Promise.resolve(this.perm);
  }
  requestPermission() {
    if (this.perm === 'prompt') this.perm = 'granted';
    return Promise.resolve(this.perm);
  }
}

const memoryStore = (): HandleStore & {
  rows: Map<string, { label: string; handle: DirectoryHandleLike }>;
} => {
  const rows = new Map<string, { label: string; handle: DirectoryHandleLike }>();
  return {
    rows,
    put: (id, row) => (rows.set(id, row), Promise.resolve()),
    all: () => Promise.resolve([...rows].map(([id, r]) => ({ id, ...r }))),
    delete: (id) => (rows.delete(id), Promise.resolve()),
  };
};

describe('web folder access', () => {
  it('lists files including those in sub-folders, with stable paths', async () => {
    const root = new FakeDir('Tables', [
      file('a.xml', '<a/>', 5),
      new FakeDir('old', [file('b.xml', '<b/>', 7)]),
    ]);
    const fs = new WebFileSystem({
      picker: () => Promise.resolve(root),
      store: memoryStore(),
      newId: () => 'f1',
    });
    const folder = (await fs.pickFolder())!;
    const files = await folder.list();
    expect(files.map((f) => f.path).sort()).toEqual(['f1/a.xml', 'f1/old/b.xml']);
    expect(files.find((f) => f.name === 'a.xml')).toMatchObject({ size: 4, lastModified: 5 });
    expect(await files[0]!.read()).toMatch(/^</);
  });

  it('returns undefined when the user cancels the picker', async () => {
    const fs = new WebFileSystem({
      picker: () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })),
      store: memoryStore(),
    });
    expect(await fs.pickFolder()).toBeUndefined();
  });

  it('I6: remembers folders and asks for permission again after a restart', async () => {
    const root = new FakeDir('Tables', [file('a.xml', '<a/>', 5)]);
    const store = memoryStore();
    await new WebFileSystem({
      picker: () => Promise.resolve(root),
      store,
      newId: () => 'f1',
    }).pickFolder();
    root.perm = 'prompt'; // the browser forgot the grant
    const restored = await new WebFileSystem({
      picker: () => Promise.resolve(root),
      store,
    }).restore();
    expect(restored).toHaveLength(1);
    expect(await restored[0]!.permission(false)).toBe('prompt');
    expect(await restored[0]!.permission(true)).toBe('granted');
  });

  it('forget removes the remembered folder', async () => {
    const store = memoryStore();
    const fs = new WebFileSystem({
      picker: () => Promise.resolve(new FakeDir('T')),
      store,
      newId: () => 'f1',
    });
    await fs.pickFolder();
    await fs.forget('f1');
    expect(await fs.restore()).toEqual([]);
  });
});
