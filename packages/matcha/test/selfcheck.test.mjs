import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { normalizeSelfCheck, CATEGORIES, CHECK_DEFAULTS } from '../src/selfcheck/config.mjs';
import { runExternal } from '../src/selfcheck/external.mjs';
import { checkVersionFormat, checkGitClean, checkChangelogHead } from '../src/selfcheck/categories/release.mjs';
import { checkPresence } from '../src/selfcheck/categories/artifacts.mjs';
import { selfcheck } from '../src/selfcheck/index.mjs';
import { registerPlugins } from '../src/runner.mjs';

function makeCtx(root, extra = {}) {
  return {
    rootDir: root,
    config: {
      version: '1.0.0',
      outDirAbs: path.join(root, 'dist'),
      targets: {},
      gates: { enabled: [], options: {} },
      ...extra,
    },
    env: 'prod',
  };
}

test('配置：默认四类 + 通用规则开、mocha 专属规则关', () => {
  const cfg = normalizeSelfCheck();
  assert.deepEqual(cfg.categories, CATEGORIES);
  assert.equal(cfg.enabled('artifacts.gates'), true);
  assert.equal(CHECK_DEFAULTS['release.git-clean'], false);
  assert.equal(cfg.enabled('release.git-clean'), false);
  assert.equal(cfg.enabled('release.changelog-head'), false);
  assert.equal(cfg.enabled('runtime.storage-smoke'), false);
});

test('配置：项目可开启 git-clean 并传参', () => {
  const cfg = normalizeSelfCheck({ checks: { 'release.git-clean': { when: 'live' } } });
  const v = cfg.enabled('release.git-clean');
  assert.deepEqual(v, { when: 'live' });
});

test('配置：categories 过滤其它分类的 checker', () => {
  const cfg = normalizeSelfCheck({ categories: ['artifacts'] });
  assert.equal(cfg.enabled('env.tools'), false);
  assert.equal(cfg.enabled('artifacts.gates'), true);
  assert.equal(cfg.enabled('release.version-format'), false);
});

test('配置：未知分类报错', () => {
  assert.throws(() => normalizeSelfCheck({ categories: ['unknown'] }), /未知自检分类/);
});

test('配置：SDK overrides 覆盖项目配置', () => {
  const cfg = normalizeSelfCheck({ strict: false }, { strict: true, allowSkip: ['taro'] });
  assert.equal(cfg.strict, true);
  assert.deepEqual(cfg.allowSkip, ['taro']);
});

test('release.version-format：正式版通过，预发布被拦', () => {
  const ctx = makeCtx('/tmp');
  assert.equal(checkVersionFormat(ctx).ok, true);
  ctx.config.version = '1.0.0-beta.1';
  assert.equal(checkVersionFormat(ctx).ok, false);
  // 项目可自定义正则允许预发布
  assert.equal(checkVersionFormat(ctx, { pattern: '^\\d+\\.\\d+\\.\\d+.*$' }).ok, true);
});

test('release.git-clean：默认 both 检查构建时与实时（无 manifest 时构建时失败）', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-git-'));
  const ctx = makeCtx(root);
  const results = await checkGitClean(ctx, { when: 'both' });
  assert.ok(results.some((r) => r.id === 'release.git-clean.build' && !r.ok));
  assert.ok(results.some((r) => r.id === 'release.git-clean.live'));
});

test('release.changelog-head：版本与日期分别检查', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-log-'));
  const today = new Date().toISOString().slice(0, 10);
  await fs.writeFile(path.join(root, 'CHANGELOG.md'), `## 1.0.0 — ${today}\n\n- [added] x\n`, 'utf-8');
  const ctx = makeCtx(root);
  const results = await checkChangelogHead(ctx, { date: true });
  assert.ok(results.every((r) => r.ok));
  ctx.config.version = '2.0.0';
  const mismatch = await checkChangelogHead(ctx, { date: true });
  assert.ok(mismatch.some((r) => r.id === 'release.changelog-head.version' && !r.ok));
});

test('artifacts.presence：缺失默认拦截，allowSkip 豁免', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-art-'));
  const ctx = makeCtx(root, { targets: { taro: { id: 'taro', outDirAbs: path.join(root, 'dist/taro'), outDir: 'dist/taro' } } });
  const blocked = await checkPresence(ctx, { allowSkip: [] });
  assert.equal(blocked[0].ok, false);
  const waived = await checkPresence(ctx, { allowSkip: ['taro'] });
  assert.equal(waived[0].ok, true);
  assert.equal(waived[0].skipped, true);
});

test('external：按 targets 过滤、不适用时跳过', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-ext-'));
  const ctx = makeCtx(root);
  const results = await runExternal(ctx, [
    { id: 'utools-skill', command: 'echo hello', targets: ['utools'], level: 'warning' },
  ], ['web']);
  assert.equal(results.length, 1);
  assert.equal(results[0].skipped, true);
});

test('external：命令执行与失败汇总（用假命令验证）', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-ext-'));
  const ctx = makeCtx(root);
  const okResults = await runExternal(ctx, [{ id: 'echo', command: 'echo hello' }], ['web']);
  assert.equal(okResults[0].ok, true);
  assert.match(okResults[0].detail, /hello/);
  const failResults = await runExternal(ctx, [{ id: 'bad', command: 'exit 7' }], ['web']);
  assert.equal(failResults[0].ok, false);
});

test('SDK：干净最小项目零配置出报告（含四类），passed=true', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-sdk-'));
  const dist = path.join(root, 'dist');
  const web = path.join(dist, 'web');
  await fs.mkdir(path.join(web, 'assets'), { recursive: true });
  await fs.writeFile(path.join(web, 'index.html'), '<html><script src="/assets/a.js"></script></html>', 'utf-8');
  await fs.writeFile(path.join(web, 'assets', 'a.js'), 'console.log("ok")', 'utf-8');
  await fs.writeFile(path.join(web, 'changelog.json'), JSON.stringify({ versions: [] }), 'utf-8');
  await fs.writeFile(path.join(dist, 'build-manifest.json'), JSON.stringify({
    version: '1.0.0', env: 'prod', git: { commit: 'abc', dirty: false }, failed: [], skipped: [], gates: [],
  }), 'utf-8');
  await fs.writeFile(path.join(root, 'package.json'), JSON.stringify({ version: '1.0.0' }), 'utf-8');
  await fs.writeFile(path.join(root, 'build.config.mjs'),
    `export default { app: { name: 'demo' }, targets: { web: { runner: 'static', dir: 'clients/web', outDir: 'dist/web' } } };`, 'utf-8');
  await fs.writeFile(path.join(root, '.gitignore'), 'dist/\n', 'utf-8');

  registerPlugins([]);
  const report = await selfcheck({ cwd: root, config: { categories: ['artifacts', 'release', 'runtime'] } });
  assert.equal(report.passed, true);
  assert.equal(report.summary.failed, 0);
  for (const key of ['config-env', 'artifacts', 'release', 'runtime', 'external']) {
    assert.ok(report.categories[key], `缺少分类 ${key}`);
  }
});

test('SDK：未知 target 抛错', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sc-sdk-'));
  await fs.writeFile(path.join(root, 'package.json'), JSON.stringify({ version: '1.0.0' }), 'utf-8');
  await fs.writeFile(path.join(root, 'build.config.mjs'),
    `export default { app: { name: 'demo' }, targets: {} };`, 'utf-8');
  await assert.rejects(() => selfcheck({ cwd: root, targets: ['nope'] }), /未知 target/);
});
