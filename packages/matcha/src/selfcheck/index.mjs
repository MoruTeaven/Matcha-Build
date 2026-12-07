import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../config.mjs';
import { normalizeSelfCheck, CATEGORIES } from './config.mjs';
import { checkConfigLoad, checkEnvTools, checkCustomCommands } from './categories/config-env.mjs';
import { checkPresence, checkGates, checkManifest, checkChangelog } from './categories/artifacts.mjs';
import {
  checkVersionFormat, checkManifestVersion, checkManifestEnv, checkChangelogHead,
  checkPluginVersion, checkGitClean, checkGitCommit,
} from './categories/release.mjs';
import {
  checkBundleEval, checkEntryLoad, checkManifestRefs, checkStorageSmoke,
} from './categories/runtime.mjs';
import { runExternal } from './external.mjs';

/**
 * 通用自检（SDK 主入口，纯函数式，不依赖 CLI）
 *
 * @param {object} options
 * @param {string} options.cwd - 项目根目录
 * @param {object} [options.config] - 覆盖 build.config.ts 的 selfcheck 段
 * @param {string[]} [options.targets] - 只检查指定端
 * @param {AbortSignal} [options.signal] - 取消信号
 * @returns {Promise<SelfCheckReport>}
 */
export async function selfcheck(options = {}) {
  const rootDir = path.resolve(options.cwd ?? process.cwd());
  // loadConfig 也注册 runner 插件；配置错误以异常抛出，由调用方捕获
  const config = await loadConfig(rootDir);
  const cfg = normalizeSelfCheck(config.selfcheck ?? {}, options.config ?? {});

  if (options.signal?.aborted) throw new Error('自检已取消');

  const targetIds = options.targets?.length
    ? options.targets.filter((id) => config.targets[id])
    : Object.keys(config.targets);
  for (const id of options.targets ?? []) {
    if (!config.targets[id]) throw new Error(`未知 target：${id}（可用：${Object.keys(config.targets).join(' / ')}）`);
  }

  // 用精简 ctx 跑各检查器（只保留它们需要的字段）
  const ctx = { rootDir, config, env: 'prod' };
  const enabled = cfg.enabled;
  const categories = {};
  const run = async (category, id, fn) => {
    if (enabled(id) === false) return [];
    if (options.signal?.aborted) return [];
    const opt = enabled(id) === true ? undefined : enabled(id);
    try {
      const value = await fn(opt);
      return Array.isArray(value) ? value : [value];
    } catch (error) {
      return [{
        id, category, ok: false, detail: `检查器异常：${error.message}`,
        level: 'error', durationMs: 0,
      }];
    }
  };

  categories['config-env'] = [
    ...(await run('config-env', 'config.load', () => checkConfigLoad(ctx))),
    ...(await run('config-env', 'env.tools', () => checkEnvTools(ctx))),
    ...(await run('config-env', 'env.custom', (opt) => checkCustomCommands(ctx, opt))),
  ];

  categories.artifacts = [
    ...(await run('artifacts', 'artifacts.presence', () => checkPresence(ctx, cfg))),
    ...(await run('artifacts', 'artifacts.gates', () => checkGates(ctx))),
    ...(await run('artifacts', 'artifacts.manifest', () => checkManifest(ctx, cfg))),
    ...(await run('artifacts', 'artifacts.changelog', () => checkChangelog(ctx))),
  ];

  categories.release = [
    ...(await run('release', 'release.version-format', (opt) => checkVersionFormat(ctx, opt))),
    ...(await run('release', 'release.manifest-version', () => checkManifestVersion(ctx))),
    ...(await run('release', 'release.manifest-env', () => checkManifestEnv(ctx, cfg))),
    ...(await run('release', 'release.changelog-head', (opt) => checkChangelogHead(ctx, opt))),
    ...(await run('release', 'release.plugin-version', () => checkPluginVersion(ctx))),
    ...(await run('release', 'release.git-clean', (opt) => checkGitClean(ctx, opt))),
    ...(await run('release', 'release.git-commit', () => checkGitCommit(ctx))),
  ];

  categories.runtime = [
    ...(await run('runtime', 'runtime.bundle-eval', () => checkBundleEval(ctx))),
    ...(await run('runtime', 'runtime.entry-load', () => checkEntryLoad(ctx))),
    ...(await run('runtime', 'runtime.manifest-refs', () => checkManifestRefs(ctx))),
    ...(await run('runtime', 'runtime.storage-smoke', () => checkStorageSmoke(ctx))),
  ];

  categories.external = await runExternal(ctx, cfg.external, targetIds);

  // 分类通过判定：warning 默认豁免，strict 下算失败；skip 不算失败
  const isFatal = (c) => !c.ok && !c.skipped && (c.level === 'error' || cfg.strict);
  const isWaived = (c) => !c.ok && !c.skipped && c.level === 'warning' && !cfg.strict;
  const categoryReport = {};
  let passed = 0, failed = 0, waived = 0, skipped = 0;
  for (const [name, checks] of Object.entries(categories)) {
    for (const c of checks) {
      if (c.skipped) skipped++;
      else if (isFatal(c)) failed++;
      else if (isWaived(c)) waived++;
      else passed++;
      c.waived = isWaived(c);
    }
    categoryReport[name] = {
      passed: checks.every((c) => c.ok || c.skipped || isWaived(c)),
      checks,
    };
  }

  const report = {
    version: config.version,
    checkedAt: new Date().toISOString(),
    passed: failed === 0,
    categories: categoryReport,
    waivers: Object.values(categoryReport).flatMap((c) => c.checks.filter((x) => x.waived).map((x) => ({ id: x.id, detail: x.detail }))),
    summary: { passed, failed, waived, skipped, total: passed + failed + waived + skipped },
  };

  // 写报告（CLI 与 SDK 都写，便于统一消费）
  const reportFile = path.join(config.outDirAbs, 'selfcheck.json');
  await fs.mkdir(config.outDirAbs, { recursive: true });
  await fs.writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  report.reportFile = reportFile;
  report.categoryOrder = CATEGORIES;

  return report;
}

export { normalizeSelfCheck, CATEGORIES } from './config.mjs';
