import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { applyManifest } from '../src/steps/manifest.mjs';
import { manifestIntegrityGate } from '../src/gates/manifest-integrity.mjs';

async function makeRoot(plugin) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'matcha-manifest-'));
  const clientDir = path.join(root, 'clients', 'utools');
  const outDir = path.join(root, 'dist', 'uTools');
  await fs.mkdir(clientDir, { recursive: true });
  await fs.mkdir(outDir, { recursive: true });

  await fs.writeFile(path.join(clientDir, 'plugin.json'), JSON.stringify(plugin, null, 2), 'utf-8');
  // 清单引用的三个文件都要在产物里真实存在，否则引用校验失败
  for (const file of ['index.html', 'logo.png', 'preload.js']) {
    await fs.writeFile(path.join(outDir, file), '', 'utf-8');
  }
  return { root, clientDir, outDir };
}

function makeTarget(clientDir, outDir) {
  return {
    id: 'utools',
    dir: 'clients/utools',
    dirAbs: clientDir,
    outDir: 'dist/uTools',
    outDirAbs: outDir,
    manifest: {
      copy: ['plugin.json'],
      generate: { 'package.json': { type: 'commonjs' } },
      require: ['plugin.json', 'preload.js', 'logo.png'],
    },
  };
}

function makeCtx(root, version) {
  return { rootDir: root, env: 'prod', config: { rootDir: root, version } };
}

async function readPlugin(outDir) {
  return JSON.parse(await fs.readFile(path.join(outDir, 'plugin.json'), 'utf-8'));
}

test('applyManifest：把根版本同步写入产物 plugin.json，保留其它字段与 UTF-8 中文', async () => {
  const src = {
    main: 'index.html',
    logo: 'logo.png',
    preload: 'preload.js',
    pluginName: '摩卡',
    description: '一套代码，多端运行',
    version: '0.1.0',
    features: [{ code: 'mocha', explain: '摩卡 · 多端演示', cmds: ['mocha', '摩卡'] }],
  };
  const { root, clientDir, outDir } = await makeRoot(src);

  await applyManifest(makeTarget(clientDir, outDir), makeCtx(root, '1.2.3-dev.4'));

  const out = await readPlugin(outDir);
  assert.equal(out.version, '1.2.3-dev.4', '版本应为根版本');
  assert.equal(out.pluginName, '摩卡', '中文未乱码');
  assert.equal(out.description, '一套代码，多端运行');
  assert.deepEqual(out.features, src.features, '其它字段原样保留');
  assert.equal(out.main, 'index.html');
  // 生成的 package.json 仍照旧
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(outDir, 'package.json'), 'utf-8')), { type: 'commonjs' });
});

test('applyManifest：源文件不传 ctx 时保持旧行为，不改动 version', async () => {
  const { clientDir, outDir } = await makeRoot({ main: 'index.html', version: '0.1.0' });

  await applyManifest(makeTarget(clientDir, outDir));

  assert.equal((await readPlugin(outDir)).version, '0.1.0', '未传 ctx 不覆盖版本');
});

test('applyManifest：缺引用文件时仍按原逻辑失败', async () => {
  const { root, clientDir, outDir } = await makeRoot({ main: 'index.html', version: '0.1.0' });
  await fs.rm(path.join(outDir, 'logo.png'));

  await assert.rejects(
    applyManifest(makeTarget(clientDir, outDir), makeCtx(root, '1.0.0')),
    /产物缺少必需文件：logo\.png/,
  );
});

function makeGateTarget(clientDir, outDir, manifest) {
  return { id: 'ztools', dir: 'clients/ztools', dirAbs: clientDir, outDir: 'dist/ZTools', outDirAbs: outDir, manifest };
}

test('manifest-integrity：声明的必填字段缺失时失败（ZTools 的 name/title）', async () => {
  // 复现本次线上问题：清单只有 uTools 的 pluginName，没有 ZTools 的 name/title
  const { clientDir, outDir } = await makeRoot({ pluginName: 'mocha', main: 'index.html', logo: 'logo.png', preload: 'preload.js' });
  const target = makeGateTarget(clientDir, outDir, {
    copy: ['plugin.json'],
    require: ['plugin.json'],
    fields: ['name', 'title', 'main', 'logo', 'preload'],
  });
  await applyManifest(target);

  await assert.rejects(manifestIntegrityGate.check(target), /清单缺少必填字段：name, title/);
});

test('manifest-integrity：必填字段齐全时通过', async () => {
  const { clientDir, outDir } = await makeRoot({ name: 'mocha', title: '摩卡', main: 'index.html', logo: 'logo.png', preload: 'preload.js' });
  const target = makeGateTarget(clientDir, outDir, {
    copy: ['plugin.json'],
    require: ['plugin.json'],
    fields: ['name', 'title', 'main', 'logo', 'preload'],
  });
  await applyManifest(target);

  assert.equal(await manifestIntegrityGate.check(target), '清单引用完整');
});

test('manifest-integrity：声明了必填字段但产物没有 plugin.json 时失败', async () => {
  const { clientDir, outDir } = await makeRoot({ name: 'mocha', title: '摩卡' });
  const target = makeGateTarget(clientDir, outDir, { copy: ['plugin.json'], fields: ['name', 'title'] });
  await applyManifest(target);
  await fs.rm(path.join(outDir, 'plugin.json'));

  await assert.rejects(manifestIntegrityGate.check(target), /plugin\.json 不存在/);
});
