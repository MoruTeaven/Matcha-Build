/**
 * storage 契约回归测试（node:test，零额外依赖）。
 * 用 TypeScript 的 transpileModule 把 storage.ts 转成 ESM 后加载，
 * 避免为了跑测试引入 tsx/vitest 等新依赖（BUILD-SPEC §3.1）。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const source = readFileSync(path.resolve('core/src/platform/storage.ts'), 'utf-8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const tmp = mkdtempSync(path.join(tmpdir(), 'mocha-storage-test-'));
const entry = path.join(tmp, 'storage.mjs');
writeFileSync(entry, js, 'utf-8');
const { createStorage } = await import(pathToFileURL(entry).href);

function memoryDriver() {
  const mem = new Map();
  return {
    mem,
    async readRaw(k) { return mem.has(k) ? mem.get(k) : null; },
    async writeRaw(k, v) { mem.set(k, v); },
    async removeRaw(k) { mem.delete(k); },
    async clearRaw() { mem.clear(); },
    async keysRaw() { return [...mem.keys()]; },
  };
}

test('基础读写 / has / remove', async () => {
  const s = createStorage(memoryDriver());
  await s.set('user', { name: 'mocha', n: 7 });
  assert.deepEqual(await s.get('user'), { name: 'mocha', n: 7 });
  assert.equal(await s.has('user'), true);
  await s.remove('user');
  assert.equal(await s.get('user'), null);
  assert.equal(await s.has('user'), false);
});

test('namespace 隔离：同名 key 互不覆盖', async () => {
  const s = createStorage(memoryDriver());
  const a = s.namespace('a');
  const b = s.namespace('b');
  await a.set('user', 'from-a');
  await b.set('user', 'from-b');
  assert.equal(await a.get('user'), 'from-a');
  assert.equal(await b.get('user'), 'from-b');
  assert.deepEqual(await a.keys(), ['user']);
  assert.deepEqual(await s.keys(), ['a:user', 'b:user']);
});

test('namespace().clear() 只清本命名空间，不影响其它模块（回归 t-mx7qsfbz-lojipu）', async () => {
  const driver = memoryDriver();
  const s = createStorage(driver);
  const a = s.namespace('a');
  const b = s.namespace('b');
  await a.set('k1', 'a1');
  await a.set('k2', 'a2');
  await b.set('k1', 'b1');
  await s.set('global', 'g');

  await a.clear();

  assert.equal(await a.get('k1'), null);
  assert.equal(await a.get('k2'), null);
  assert.equal(await b.get('k1'), 'b1', 'b 命名空间的数据必须完好');
  assert.equal(await s.get('global'), 'g', '根作用域的数据必须完好');
  assert.deepEqual(await s.keys(), ['b:k1', 'global']);
});

test('clearAll() 显式全清，无视 namespace', async () => {
  const s = createStorage(memoryDriver());
  await s.namespace('a').set('k', 'v');
  await s.namespace('b').set('k', 'v');
  await s.clearAll();
  assert.deepEqual(await s.keys(), []);
});

test('解构调用 clear() 不丢 this（闭包实现）', async () => {
  const s = createStorage(memoryDriver());
  const a = s.namespace('a');
  await a.set('k', 'v');
  const { clear } = a;
  await clear();
  assert.equal(await a.get('k'), null);
});

test('坏数据 JSON 解析失败时 get 返回 null，不抛异常', async () => {
  const driver = memoryDriver();
  const s = createStorage(driver);
  await driver.writeRaw('broken', '{not-json');
  assert.equal(await s.get('broken'), null);
});
