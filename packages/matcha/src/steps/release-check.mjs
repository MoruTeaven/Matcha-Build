import fs from 'node:fs/promises';
import path from 'node:path';
import { execa } from 'execa';
import { DEFAULT_GATES, runGates } from '../gates/index.mjs';
import { walkFiles } from '../utils/fs.mjs';
import { runDoctor } from './doctor.mjs';

/**
 * 发布前自检（release-check）：在 build / verify 之上的最外层发布门禁。
 *
 * 四层检查：
 *   A 环境   —— 复用 runDoctor
 *   B 版本   —— 正式版版本号 / manifest / 平台清单 / CHANGELOG 版本与日期
 *   C 工作树 —— 干净、可追溯、无 build 后改动
 *   D 产物   —— 各端非空、无缺席、门禁全绿、无构建失败、changelog.json
 *
 * 每项返回 { id, ok, detail, level }，level='error' | 'warning'；
 * 产物层门禁失败单独汇总，CLI 据此返回退出码 3。
 */

const VERSION_HEADING = /^##\s+(\S+)\s+[—-]\s+(\S+)/;
const FINAL_VERSION = /^\d+\.\d+\.\d+$/;

function item(id, detail, ok = true, level = 'error') {
  return { id, ok, detail, level };
}

function fail(id, detail, level = 'error') {
  return item(id, detail, false, level);
}

function readJson(file) {
  return fs.readFile(file, 'utf-8').then((raw) => JSON.parse(raw));
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

/** 本地时区当天日期 YYYY-MM-DD（发布当天判定用，避免 UTC 跨日误判） */
function todayLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 解析 CHANGELOG 顶部版本节：返回 { version, date } 或 null */
async function readTopChangelogVersion(rootDir) {
  const file = path.join(rootDir, 'CHANGELOG.md');
  if (!(await exists(file))) return null;
  const raw = await fs.readFile(file, 'utf-8');
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(VERSION_HEADING);
    if (match) return { version: match[1], date: match[2] };
  }
  return null;
}

/** 实时 git 状态（防 build 后又改源码） */
async function liveGitStatus(rootDir) {
  try {
    const { stdout: commit } = await execa('git', ['rev-parse', '--short', 'HEAD'], { cwd: rootDir });
    const { stdout: status } = await execa('git', ['status', '--porcelain'], { cwd: rootDir });
    return { commit: commit.trim(), dirty: status.trim().length > 0 };
  } catch {
    return { commit: null, dirty: null };
  }
}

/** B 版本与元数据层（导出便于单测） */
export async function versionLayer(ctx, manifest) {
  const { rootDir, config } = ctx;
  const version = config.version;
  const checks = [];

  // 正式版版本号：不得带预发布标识
  checks.push(
    FINAL_VERSION.test(version)
      ? item('version.format', `正式版版本号 ${version}`, true)
      : fail('version.format', `版本号 ${version} 是预发布版本，正式版必须用 x.y.z（无 -dev 等标识）`),
  );

  if (!manifest) {
    checks.push(fail('version.manifest', '缺少 dist/build-manifest.json，请先运行 pnpm build'));
    return { checks, manifestMissing: true };
  }

  checks.push(
    manifest.version === version
      ? item('version.manifest', `manifest 版本 ${manifest.version} 与根版本一致`, true)
      : fail('version.manifest', `manifest 版本 ${manifest.version} ≠ 根版本 ${version}，请重新构建`),
  );

  checks.push(
    manifest.env === 'prod'
      ? item('version.env', '构建环境 prod', true)
      : fail('version.env', `构建环境是 ${manifest.env}，正式版必须 prod 构建`),
  );

  // 平台清单版本：读产物里的 plugin.json（构建器应从根版本同步写入）
  for (const [id, target] of Object.entries(config.targets)) {
    const pluginFile = path.join(target.outDirAbs, 'plugin.json');
    if (!(await exists(pluginFile))) continue;
    let plugin;
    try {
      plugin = await readJson(pluginFile);
    } catch (error) {
      checks.push(fail(`version.manifest.${id}`, `${id} plugin.json 解析失败：${error.message}`));
      continue;
    }
    checks.push(
      plugin.version === version
        ? item(`version.manifest.${id}`, `${id} 清单版本 ${version} 一致`, true)
        : fail(
            `version.manifest.${id}`,
            `${id} 清单版本 ${plugin.version ?? '（缺失）'} ≠ 根版本 ${version}，平台清单版本必须由构建器同步写入，禁止手写`,
          ),
    );
  }

  // CHANGELOG 顶部版本节 = 当前版本，日期 = 发布当天
  const top = await readTopChangelogVersion(rootDir);
  if (!top) {
    checks.push(fail('version.changelog', 'CHANGELOG.md 找不到版本节（## x.y.z — 日期）'));
  } else {
    checks.push(
      top.version === version
        ? item('version.changelog', `CHANGELOG 顶部版本 ${top.version} 一致`, true)
        : fail('version.changelog', `CHANGELOG 顶部版本 ${top.version} ≠ 当前版本 ${version}，请先更新更新记录`),
    );
    const today = todayLocal();
    checks.push(
      top.date === today
        ? item('version.changelog.date', `CHANGELOG 日期 ${top.date} = 发布当天`, true)
        : fail('version.changelog.date', `CHANGELOG 日期 ${top.date} ≠ 发布当天 ${today}（正式版日期必须是发布当天）`),
    );
  }

  return { checks, manifestMissing: false };
}

/** C 工作树与可复现层（导出便于单测） */
export async function worktreeLayer(ctx, manifest) {
  const { rootDir } = ctx;
  const checks = [];
  const live = await liveGitStatus(rootDir);

  if (!manifest) {
    checks.push(fail('worktree.manifest', '缺少 build-manifest.json，无法核对构建时工作树状态'));
    return checks;
  }

  checks.push(
    manifest.git?.dirty === false
      ? item('worktree.dirty', '构建时工作树干净', true)
      : fail('worktree.dirty', `构建时工作树不干净（git.dirty=${manifest.git?.dirty}），dirty 产物不得用于正式分发`),
  );

  const commit = manifest.git?.commit ?? null;
  checks.push(
    commit
      ? item('worktree.commit', `构建可追溯：${commit}`, true)
      : fail('worktree.commit', '构建缺少 git commit，无法追溯发布来源'),
  );

  checks.push(
    live.dirty === false
      ? item('worktree.live', '当前工作树干净', true)
      : fail('worktree.live', `当前工作树不干净（live status=${live.dirty ?? '无法读取'}），构建后又有改动`),
  );

  return checks;
}

/** D 产物完整性层（复用 verify + gates，导出便于单测） */
export async function artifactLayer(ctx, manifest, options) {
  const { rootDir, config } = ctx;
  const checks = [];
  const allowSkip = new Set(options.allowSkip ?? []);

  if (!manifest) {
    checks.push(fail('artifact.manifest', '缺少 build-manifest.json，无法核对产物'));
    return { checks, gateFailed: false };
  }

  checks.push(
    (Array.isArray(manifest.failed) && manifest.failed.length === 0)
      ? item('artifact.build', '构建无失败项', true)
      : fail('artifact.build', `构建有失败项：${JSON.stringify(manifest.failed ?? [])}`),
  );

  const gateFailed = (manifest.gates ?? []).some((gate) => !gate.ok);
  checks.push(
    !gateFailed
      ? item('artifact.gates', `构建门禁全绿（${(manifest.gates ?? []).length} 条记录）`, true)
      : fail('artifact.gates', '构建门禁存在失败项，详见 build-manifest.json'),
  );

  // 实时跑一遍门禁（verify 语义），防止 build 后产物被改
  for (const [id, target] of Object.entries(config.targets)) {
    const produced = await walkFiles(target.outDirAbs);
    if (produced.length === 0) {
      const waived = allowSkip.has(id);
      checks.push(
        waived
          ? item(`artifact.target.${id}.skip`, `${id} 产物缺失（已 --allow-skip 豁免）`, true, 'warning')
          : fail(`artifact.target.${id}.skip`, `${id} 产物缺失或为空：${target.outDir}（如确需缺席，用 --allow-skip ${id} 显式豁免）`),
      );
      continue;
    }

    const enabled = config.gates.enabled.length > 0 ? config.gates.enabled : DEFAULT_GATES;
    const gates = await runGates(target, ctx, enabled);
    const bad = gates.filter((gate) => !gate.ok);
    checks.push(
      bad.length === 0
        ? item(`artifact.target.${id}.gates`, `${id} 门禁全绿（${gates.length} 条）`, true)
        : fail(`artifact.target.${id}.gates`, `${id} 门禁失败：${bad.map((g) => `${g.id}(${g.detail})`).join('; ')}`),
    );

    // skipped 记录（构建时被跳过的端）
    if ((manifest.skipped ?? []).some((s) => s.id === id) && !allowSkip.has(id)) {
      checks.push(fail(`artifact.target.${id}.skipped`, `${id} 构建时被跳过：${manifest.skipped.find((s) => s.id === id).reason}`));
    }

    // changelog.json（changelog:false 的端不要求）
    if (target.changelog !== false && !(await exists(path.join(target.outDirAbs, 'changelog.json')))) {
      checks.push(fail(`artifact.target.${id}.changelog`, `${id} 缺少 changelog.json`));
    }
  }

  return { checks, gateFailed };
}

/**
 * 主入口：返回结构化报告（不抛错，除非配置层错误由 CLI 处理）
 */
export async function runReleaseCheck(ctx, options = {}) {
  const { rootDir, config } = ctx;
  const manifestFile = path.join(config.outDirAbs, 'build-manifest.json');
  const manifest = (await exists(manifestFile)) ? await readJson(manifestFile) : null;

  const env = await runDoctor(ctx);
  const { checks: version, manifestMissing } = await versionLayer(ctx, manifest);
  const worktree = await worktreeLayer(ctx, manifest);
  const { checks: artifacts, gateFailed } = await artifactLayer(ctx, manifest, options);

  // 统计与总判定：--strict 下 warning 也算失败
  const all = [...env, ...version, ...worktree, ...artifacts];
  const strict = options.strict === true;
  const isFatal = (c) => !c.ok && (c.level === 'error' || strict);
  const isWaived = (c) => !c.ok && c.level === 'warning' && !strict;

  const layerOf = (checks) => ({
    passed: checks.every((c) => c.ok || isWaived(c)),
    checks,
  });
  const layers = {
    env: layerOf(env),
    version: layerOf(version),
    worktree: layerOf(worktree),
    artifacts: layerOf(artifacts),
  };

  const failed = all.filter(isFatal);
  const waived = all.filter(isWaived);
  const passed = all.length - failed.length - waived.length;
  for (const c of all) c.waived = isWaived(c);

  const report = {
    version: config.version,
    checkedAt: new Date().toISOString(),
    git: manifest ? { commit: manifest.git?.commit ?? null, dirty: manifest.git?.dirty ?? null } : null,
    passed: failed.length === 0,
    layers,
    waivers: waived.map((c) => ({ id: c.id, detail: c.detail })),
    summary: {
      passed,
      failed: failed.length,
      waived: waived.length,
      manifestMissing,
      gateFailed,
    },
  };

  // 写 JSON 报告到 dist/release-check.json
  const outFile = path.join(config.outDirAbs, 'release-check.json');
  await fs.mkdir(config.outDirAbs, { recursive: true });
  await fs.writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  report.reportFile = outFile;

  return report;
}
