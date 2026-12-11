/**
 * opener 契约回归测试（node:test，零额外依赖）。
 * 用 TypeScript 的 transpileModule 把 opener.ts / capability.ts 转成 ESM 后加载，
 * 保持与 storage.test.mjs 同一套零依赖测试方式。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tmp = mkdtempSync(path.join(tmpdir(), 'mocha-opener-test-'));
function loadModule(relativePath) {
  const source = readFileSync(path.resolve(relativePath), 'utf-8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const entry = path.join(tmp, `${relativePath.replace(/[\\/]/g, '_')}.mjs`);
  writeFileSync(entry, js, 'utf-8');
  return import(pathToFileURL(entry).href);
}

const { assertExternalUrl, isExternalUrl, InvalidExternalUrlError } = await loadModule(
  'core/src/platform/opener.ts',
);
const { createCapabilityRegistry } = await loadModule(
  'core/src/platform/capability.ts',
);

test('isExternalUrl 接受 http/https/mailto，拒绝对其他协议', () => {
  assert.equal(isExternalUrl('https://example.com/mocha'), true);
  assert.equal(isExternalUrl('http://example.com'), true);
  assert.equal(isExternalUrl('mailto:me@example.com'), true);
  assert.equal(isExternalUrl('javascript:alert(1)'), false);
  assert.equal(isExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isExternalUrl('not a url'), false);
});

test('assertExternalUrl 归一化 URL 并拒绝危险协议', () => {
  assert.equal(assertExternalUrl('https://example.com'), 'https://example.com/');
  assert.equal(assertExternalUrl('mailto:me@example.com'), 'mailto:me@example.com');
  assert.throws(
    () => assertExternalUrl('javascript:alert(1)'),
    InvalidExternalUrlError,
  );
  assert.throws(() => assertExternalUrl('https://'), InvalidExternalUrlError);
});

test('opener 能力注册表：get 返回实现，缺失返回 null', async () => {
  const opener = {
    id: 'opener',
    async openExternal() {},
  };
  const registry = createCapabilityRegistry({ opener });
  assert.equal(registry.has('opener'), true);
  assert.equal(registry.get('opener'), opener);
  assert.deepEqual(registry.available, ['opener']);

  const empty = createCapabilityRegistry({});
  assert.equal(empty.has('opener'), false);
  assert.equal(empty.get('opener'), null);
  assert.deepEqual(empty.available, []);
});
