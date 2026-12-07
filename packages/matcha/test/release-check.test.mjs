import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { execa } from 'execa';
import { registerPlugins } from '../src/runner.mjs';
import { versionLayer, worktreeLayer, artifactLayer, runReleaseCheck } from '../src/steps/release-check.mjs';

/** 构造一个最小临时工作树 */
async function makeTempRoot({ version, changelogVersion, changelogDate, manifests = {} } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'matcha-rc-'));
  const dist = path.join(root, 'dist');
  await fs.mkdir(dist, { recursive: true });

  if (changelogVersion) {
    const date = changelogDate ?? new Date().toISOString().slice(0, 10);
    await fs.writeFile(
      path.join(root, 'CHANGELOG.md'),
      `# 更新记录\n\n## ${changelogVersion} — ${date}\n\n- [added] 测试条目\n`,
      'utf-8',
    );
  }

  const targets = {};
  for (const [id, pluginVersion] of Object.entries(manifests)) {
    const outDir = path.join(dist, id);
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(outDir, 'plugin.json'), JSON.stringify({ version: pluginVersion }), 'utf-8');
    targets[id] = {
      id,
      outDirAbs: outDir,
      dirAbs: path.join(root, 'clients', id),
      changelog: false,
      gates: [],
      manifest: undefined,
      unavailable: null,
    };
  }

  const config = {
    version: version ?? '1.0.0',
    outDirAbs: dist,
    targets,
    gates: { enabled: [], options: {} },
  };
  const manifest = {
    version: version ?? '1.0.0',
    env: 'prod',
    git: { commit: 'abc1234', dirty: false },
    failed: [],
    skipped: [],
    gates: [],
  };
  return { root, config, manifest, ctx: { rootDir: root, config, env: 'prod' } };
}

function byId(checks, id) {
  return checks.find((c) => c.id === id);
}

test('版本层：正式版版本号 + 清单一致 + CHANGELOG 当天 → 全绿', async () => {
  const t = await makeTempRoot({ changelogVersion: '1.0.0' });
  const { checks } = await versionLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'version.format').ok, true);
  assert.equal(byId(checks, 'version.manifest').ok, true);
  assert.equal(byId(checks, 'version.env').ok, true);
  assert.equal(byId(checks, 'version.changelog').ok, true);
  assert.equal(byId(checks, 'version.changelog.date').ok, true);
});

test('版本层：dev 预发布版本号被拦截', async () => {
  const t = await makeTempRoot({ version: '0.1.0-dev.1', changelogVersion: '0.1.0-dev.1' });
  const { checks } = await versionLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'version.format').ok, false);
  assert.match(byId(checks, 'version.format').detail, /预发布/);
});

test('版本层：平台清单版本手写漂移被拦截', async () => {
  const t = await makeTempRoot({ changelogVersion: '1.0.0', manifests: { utools: '0.1.0' } });
  const { checks } = await versionLayer(t.ctx, t.manifest);
  const c = byId(checks, 'version.manifest.utools');
  assert.equal(c.ok, false);
  assert.match(c.detail, /禁止手写/);
});

test('版本层：平台清单版本一致时通过', async () => {
  const t = await makeTempRoot({ changelogVersion: '1.0.0', manifests: { utools: '1.0.0' } });
  const { checks } = await versionLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'version.manifest.utools').ok, true);
});

test('版本层：CHANGELOG 版本与日期不匹配被拦截', async () => {
  const t = await makeTempRoot({ changelogVersion: '0.9.0', changelogDate: '2020-01-01' });
  const { checks } = await versionLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'version.changelog').ok, false);
  assert.equal(byId(checks, 'version.changelog.date').ok, false);
});

test('版本层：非 prod 构建被拦截', async () => {
  const t = await makeTempRoot({ changelogVersion: '1.0.0' });
  t.manifest.env = 'dev';
  const { checks } = await versionLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'version.env').ok, false);
});

test('工作树层：干净 + 可追溯 → 全绿', async () => {
  const t = await makeTempRoot();
  const checks = await worktreeLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'worktree.dirty').ok, true);
  assert.equal(byId(checks, 'worktree.commit').ok, true);
});

test('工作树层：构建时 dirty 被拦截', async () => {
  const t = await makeTempRoot();
  t.manifest.git.dirty = true;
  const checks = await worktreeLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'worktree.dirty').ok, false);
});

test('工作树层：缺少 commit 被拦截', async () => {
  const t = await makeTempRoot();
  t.manifest.git.commit = null;
  const checks = await worktreeLayer(t.ctx, t.manifest);
  assert.equal(byId(checks, 'worktree.commit').ok, false);
});

test('产物层：缺 manifest 时直接拦截', async () => {
  const t = await makeTempRoot();
  const { checks } = await artifactLayer(t.ctx, null, {});
  assert.equal(byId(checks, 'artifact.manifest').ok, false);
});

test('端到端：干净正式版工作树 → 放行（passed=true，0 失败）', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'matcha-rc-ok-'));
  const dist = path.join(root, 'dist');
  const outDir = path.join(dist, 'web');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'index.html'), '<html></html>', 'utf-8');
  await fs.writeFile(
    path.join(root, 'CHANGELOG.md'),
    `# 更新记录\n\n## 1.0.0 — ${new Date().toISOString().slice(0, 10)}\n\n- [added] 正式版\n`,
    'utf-8',
  );
  // dist 是产物目录，真实项目会 gitignore；否则 release-check.json 落盘会让工作树变脏
  await fs.writeFile(path.join(root, '.gitignore'), 'dist/\n', 'utf-8');

  // 初始化干净 git 仓库
  await execa('git', ['init', '-q'], { cwd: root });
  await execa('git', ['config', 'user.email', 'test@example.com'], { cwd: root });
  await execa('git', ['config', 'user.name', 'Test'], { cwd: root });
  await execa('git', ['add', '.'], { cwd: root });
  await execa('git', ['commit', '-q', '-m', 'init'], { cwd: root });

  const config = {
    version: '1.0.0',
    outDirAbs: dist,
    targets: {
      web: {
        id: 'web',
        runner: 'vite',
        outDirAbs: outDir,
        dirAbs: path.join(root, 'clients', 'web'),
        unavailable: null,
        gates: [],
        changelog: false,
      },
    },
    gates: { enabled: [], options: {} },
  };
  const manifest = {
    version: '1.0.0',
    env: 'prod',
    git: { commit: 'abc1234', dirty: false },
    failed: [],
    skipped: [],
    gates: [],
  };
  await fs.writeFile(path.join(dist, 'build-manifest.json'), JSON.stringify(manifest), 'utf-8');

  registerPlugins([]);
  const report = await runReleaseCheck({ rootDir: root, config, env: 'prod' }, {});
  assert.equal(report.passed, true);
  assert.equal(report.summary.failed, 0);
  assert.equal(report.layers.env.passed, true);
  assert.equal(report.layers.version.passed, true);
  assert.equal(report.layers.worktree.passed, true);
  assert.equal(report.layers.artifacts.passed, true);
});

test('产物层：端产物缺失默认拦截，--allow-skip 豁免为 warning', async () => {
  const t = await makeTempRoot();
  t.config.targets.taro = {
    id: 'taro',
    outDirAbs: path.join(t.config.outDirAbs, 'taro-nonexistent'),
    dirAbs: path.join(t.root, 'clients', 'taro'),
    changelog: false,
    gates: [],
    unavailable: null,
  };

  const strict = await artifactLayer(t.ctx, t.manifest, {});
  assert.equal(byId(strict.checks, 'artifact.target.taro.skip').ok, false);

  const waived = await artifactLayer(t.ctx, t.manifest, { allowSkip: ['taro'] });
  const c = byId(waived.checks, 'artifact.target.taro.skip');
  assert.equal(c.ok, true);
  assert.equal(c.level, 'warning');
});
