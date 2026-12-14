/**
 * CapabilityRegistry 契约回归测试（node:test，零额外依赖）。
 * 与 storage.test.mjs 同法：用 TypeScript 的 transpileModule 把 capability.ts
 * 转成 ESM 后加载，不引入 tsx/vitest（BUILD-SPEC §3.1）。
 *
 * 重点守三条探针语义（PLUGIN-STANDARD §9.2）：
 * - get() 只返回 null 或实现，绝不抛异常；
 * - available 必须与实际可返回的能力一致，不虚报；
 * - available 只含 CAPABILITY_IDS 中的 id，未知 key 不得混入。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const source = readFileSync(path.resolve('core/src/platform/capability.ts'), 'utf-8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const tmp = mkdtempSync(path.join(tmpdir(), 'mocha-capability-test-'));
const entry = path.join(tmp, 'capability.mjs');
writeFileSync(entry, js, 'utf-8');
const { CAPABILITY_IDS, createCapabilityRegistry } = await import(pathToFileURL(entry).href);

const fakeStorage = { id: 'storage' };
const fakeOpener = { id: 'opener' };
const fakeClipboard = { id: 'clipboard' };
const fakeFile = { id: 'file' };
const fakeShare = { id: 'share' };
const fakeSystemInfo = { id: 'systemInfo' };
const fakeImage = { id: 'image' };
const fakeVideo = { id: 'video' };

test('CAPABILITY_IDS 覆盖全部已定义能力', () => {
  assert.deepEqual([...CAPABILITY_IDS], [
    'clipboard',
    'file',
    'image',
    'opener',
    'share',
    'storage',
    'systemInfo',
    'video',
  ]);
});

test('空注册：available 为空数组，get 返回 null 不抛', () => {
  const registry = createCapabilityRegistry({});
  assert.deepEqual(registry.available, []);
  for (const id of CAPABILITY_IDS) {
    assert.equal(registry.get(id), null);
    assert.equal(registry.has(id), false);
  }
});

test('只注册部分能力：available 与实际一致，未注册的取 null', () => {
  const registry = createCapabilityRegistry({ storage: fakeStorage });
  assert.deepEqual(registry.available, ['storage']);
  assert.equal(registry.has('storage'), true);
  assert.equal(registry.has('opener'), false);
  assert.equal(registry.get('storage'), fakeStorage);
  assert.equal(registry.get('opener'), null);
});

test('全部注册：available 与 CAPABILITY_IDS 顺序一致', () => {
  const registry = createCapabilityRegistry({
    clipboard: fakeClipboard,
    file: fakeFile,
    image: fakeImage,
    opener: fakeOpener,
    share: fakeShare,
    storage: fakeStorage,
    systemInfo: fakeSystemInfo,
    video: fakeVideo,
  });
  assert.deepEqual(registry.available, [...CAPABILITY_IDS]);
});

test('未知 key 不混入 available（防虚报）', () => {
  const registry = createCapabilityRegistry({ storage: fakeStorage, mystery: {} });
  assert.deepEqual(registry.available, ['storage']);
});
