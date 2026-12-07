import fs from 'node:fs/promises';
import { execa } from 'execa';
import { ok, fail, exists, readJson } from '../util.mjs';

/** 读 build-manifest.json（不存在返回 null） */
async function readManifest(ctx) {
  const file = `${ctx.config.outDirAbs}/build-manifest.json`.replace(/\\/g, '/');
  if (!(await exists(file))) return null;
  try {
    return await readJson(file);
  } catch {
    return null;
  }
}

/** 本地日期 YYYY-MM-DD */
function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 读变更记录顶部版本节，返回 { version, date } */
async function topChangelogVersion(rootDir, file) {
  const target = `${rootDir}/${file}`.replace(/\\/g, '/');
  if (!(await exists(target))) return null;
  const raw = await fs.readFile(target, 'utf-8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^##\s+(\S+)\s+[—-]\s+(\S+)/);
    if (m) return { version: m[1], date: m[2] };
  }
  return null;
}

/** release.version-format —— 版本格式（正则由项目配置，默认 x.y.z） */
export function checkVersionFormat(ctx, opt) {
  const version = ctx.config.version;
  const pattern = opt?.pattern ?? '^\\d+\\.\\d+\\.\\d+$';
  const re = new RegExp(pattern);
  return re.test(version)
    ? ok('release.version-format', 'release', `版本 ${version} 符合格式 ${pattern}`)
    : fail('release.version-format', 'release', `版本 ${version} 不符合格式 ${pattern}（正式版规则由项目配置）`);
}

/** release.manifest-version */
export async function checkManifestVersion(ctx) {
  const manifest = await readManifest(ctx);
  if (!manifest) return [fail('release.manifest-version', 'release', '缺少 build-manifest.json，请先运行 matcha build')];
  const version = ctx.config.version;
  return [
    manifest.version === version
      ? ok('release.manifest-version', 'release', `manifest 版本 ${manifest.version} 与根版本一致`)
      : fail('release.manifest-version', 'release', `manifest 版本 ${manifest.version} ≠ 根版本 ${version}`),
  ];
}

/** release.manifest-env */
export async function checkManifestEnv(ctx, cfg) {
  const manifest = await readManifest(ctx);
  if (!manifest) return [fail('release.manifest-env', 'release', '缺少 build-manifest.json，请先运行 matcha build')];
  const expected = cfg.release?.expectedEnv ?? 'prod';
  return [
    manifest.env === expected
      ? ok('release.manifest-env', 'release', `构建环境 ${expected}`)
      : fail('release.manifest-env', 'release', `构建环境是 ${manifest.env}，期望 ${expected}`),
  ];
}

/** release.changelog-head —— 变更记录顶部版本与日期（默认关闭，由项目开启） */
export async function checkChangelogHead(ctx, opt) {
  const version = ctx.config.version;
  const file = opt?.file ?? 'CHANGELOG.md';
  const requireDate = opt?.date === true;
  const top = await topChangelogVersion(ctx.rootDir, file);
  if (!top) return [fail('release.changelog-head', 'release', `${file} 找不到版本节（## x.y.z — 日期）`)];
  const results = [];
  results.push(
    top.version === version
      ? ok('release.changelog-head.version', 'release', `${file} 顶部版本 ${top.version} 一致`)
      : fail('release.changelog-head.version', 'release', `${file} 顶部版本 ${top.version} ≠ ${version}`),
  );
  if (requireDate) {
    const today = todayLocal();
    results.push(
      top.date === today
        ? ok('release.changelog-head.date', 'release', `变更记录日期 ${top.date} = 今天`)
        : fail('release.changelog-head.date', 'release', `变更记录日期 ${top.date} ≠ 今天 ${today}`),
    );
  }
  return results;
}

/** release.plugin-version —— 各端平台清单版本与根版本一致 */
export async function checkPluginVersion(ctx) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    const file = `${target.outDirAbs}/plugin.json`.replace(/\\/g, '/');
    if (!(await exists(file))) continue;
    let plugin;
    try {
      plugin = await readJson(file);
    } catch (error) {
      results.push(fail(`release.plugin-version.${id}`, 'release', `${id} plugin.json 解析失败：${error.message}`));
      continue;
    }
    results.push(
      plugin.version === ctx.config.version
        ? ok(`release.plugin-version.${id}`, 'release', `${id} 清单版本 ${plugin.version} 一致`)
        : fail(`release.plugin-version.${id}`, 'release', `${id} 清单版本 ${plugin.version ?? '（缺失）'} ≠ 根版本 ${ctx.config.version}`),
    );
  }
  return results;
}

/** release.git-clean —— git 干净（默认关闭；when: build|live|both） */
export async function checkGitClean(ctx, opt) {
  const when = opt?.when ?? 'both';
  const results = [];
  const live = await gitStatus(ctx.rootDir);
  if (when === 'build' || when === 'both') {
    const manifest = await readManifest(ctx);
    if (!manifest) {
      results.push(fail('release.git-clean.build', 'release', '缺少 build-manifest.json，无法核对构建时工作树'));
    } else {
      results.push(
        manifest.git?.dirty === false
          ? ok('release.git-clean.build', 'release', '构建时工作树干净')
          : fail('release.git-clean.build', 'release', `构建时工作树不干净（git.dirty=${manifest.git?.dirty}）`),
      );
    }
  }
  if (when === 'live' || when === 'both') {
    results.push(
      live.dirty === false
        ? ok('release.git-clean.live', 'release', '当前工作树干净')
        : fail('release.git-clean.live', 'release', `当前工作树不干净（live=${live.dirty ?? '无法读取'}）`),
    );
  }
  return results;
}

/** release.git-commit —— 有可追溯 commit */
export async function checkGitCommit(ctx) {
  const manifest = await readManifest(ctx);
  if (!manifest) return [fail('release.git-commit', 'release', '缺少 build-manifest.json')];
  return [
    manifest.git?.commit
      ? ok('release.git-commit', 'release', `可追溯提交 ${manifest.git.commit}`)
      : fail('release.git-commit', 'release', '构建缺少 git commit'),
  ];
}

async function gitStatus(rootDir) {
  try {
    const { stdout: commit } = await execa('git', ['rev-parse', '--short', 'HEAD'], { cwd: rootDir });
    const { stdout: status } = await execa('git', ['status', '--porcelain'], { cwd: rootDir });
    return { commit: commit.trim(), dirty: status.trim().length > 0 };
  } catch {
    return { commit: null, dirty: null };
  }
}
