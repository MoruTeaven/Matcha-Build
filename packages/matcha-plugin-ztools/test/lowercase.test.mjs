import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { applyLowercaseAppId, lowercaseAppId } from '../src/lowercase.mjs';

test('lowercaseAppId：把 name 转小写，只改 name，保留中文与其它字段', () => {
  const plugin = {
    name: 'Mocha-Build',
    title: '摩卡',
    main: 'index.html',
    features: [{ code: 'Mocha', explain: '摩卡 · 多端演示', cmds: ['Mocha', '摩卡'] }],
  };
  const out = lowercaseAppId(plugin);

  assert.equal(out.name, 'mocha-build');
  assert.equal(out.title, '摩卡');
  assert.equal(out.main, 'index.html');
  assert.deepEqual(out.features, plugin.features, '只改 name（唯一标识）');
  assert.equal(plugin.name, 'Mocha-Build', '不改入参');
});

test('lowercaseAppId：已是小写 / 无 name / 非字符串时原样返回', () => {
  const lower = { name: 'mocha', title: '摩卡' };
  assert.equal(lowercaseAppId(lower), lower, '已是小写时返回同一对象');

  const none = { title: '摩卡' };
  assert.equal(lowercaseAppId(none), none, '无 name 时返回同一对象');

  const num = { name: 123 };
  assert.equal(lowercaseAppId(num), num, 'name 非字符串时返回同一对象');
});

test('applyLowercaseAppId：构建期把产物 plugin.json 的 name 转小写', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ztools-lowercase-'));
  const file = path.join(dir, 'plugin.json');
  await fs.writeFile(file, JSON.stringify({ name: 'Mocha', title: '摩卡' }, null, 2), 'utf-8');

  await applyLowercaseAppId({ outDirAbs: dir });

  const out = JSON.parse(await fs.readFile(file, 'utf-8'));
  assert.equal(out.name, 'mocha');
  assert.equal(out.title, '摩卡');
});

test('applyLowercaseAppId：plugin.json 不存在时静默跳过', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ztools-lowercase-'));
  await applyLowercaseAppId({ outDirAbs: dir });
  assert.equal(await fs.readdir(dir).then((f) => f.length), 0);
});
