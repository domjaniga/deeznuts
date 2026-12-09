// Test PL2: lint fails if packages/core imports ui, platform, apps, React or platform APIs.
// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { ESLint } from 'eslint';

const eslint = new ESLint({
  cwd: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
});

async function lint(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.ruleId === 'no-restricted-imports');
}

test('PL2: core may not import ui, platform, web app, react or node/tauri APIs', async () => {
  for (const spec of ['@felt/ui', '@felt/platform', '@felt/web', 'react', 'react-dom', 'node:fs']) {
    const msgs = await lint('packages/core/src/x.ts', `import '${spec}';\n`);
    assert.equal(msgs.length, 1, `expected core to be blocked from importing ${spec}`);
  }
});

test('PL2: core may import itself and plain relative modules', async () => {
  assert.equal((await lint('packages/core/src/x.ts', "import './y';\n")).length, 0);
});

test('PL2: ui may not import platform internals, but may import react', async () => {
  assert.equal(
    (await lint('packages/ui/src/x.tsx', "import '@felt/platform/internal';\n")).length,
    1,
  );
  assert.equal((await lint('packages/ui/src/x.tsx', "import 'react';\n")).length, 0);
});
