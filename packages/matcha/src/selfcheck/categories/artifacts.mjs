import { DEFAULT_GATES, runGates } from '../../gates/index.mjs';
import { walkFiles } from '../../utils/fs.mjs';
import { ok, fail, skip, exists, readJson, rel } from '../util.mjs';

/** artifacts.presence —— 各 target 产物目录非空 */
export async function checkPresence(ctx, cfg) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    const files = await walkFiles(target.outDirAbs);
    if (files.length > 0) {
      results.push(ok(`artifacts.presence.${id}`, 'artifacts', `${id}：${files.length} 个文件`));
    } else if (cfg.allowSkip.includes(id)) {
      results.push(skip(`artifacts.presence.${id}`, 'artifacts', `${id}：产物缺失（已 allow-skip 豁免）`));
    } else {
      results.push(fail(`artifacts.presence.${id}`, 'artifacts', `${id}：产物缺失或为空 ${rel(ctx.rootDir, target.outDirAbs)}（可用 --allow-skip ${id} 豁免）`));
    }
  }
  return results;
}

/** artifacts.gates —— 复用现有门禁 */
export async function checkGates(ctx) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    const files = await walkFiles(target.outDirAbs);
    if (files.length === 0) continue; // presence 已处理缺席
    const enabled = ctx.config.gates.enabled.length > 0 ? ctx.config.gates.enabled : DEFAULT_GATES;
    const gates = await runGates(target, ctx, enabled);
    const bad = gates.filter((g) => !g.ok);
    results.push(
      bad.length === 0
        ? ok(`artifacts.gates.${id}`, 'artifacts', `${id}：${gates.length} 条门禁全绿`)
        : fail(`artifacts.gates.${id}`, 'artifacts', `${id}：${bad.map((g) => `${g.id}(${g.detail})`).join('; ')}`),
    );
  }
  return results;
}

/** artifacts.manifest —— build-manifest.json 存在、无失败、无未声明 skipped */
export async function checkManifest(ctx, cfg) {
  const file = `${ctx.config.outDirAbs}/build-manifest.json`.replace(/\\/g, '/');
  const results = [];
  if (!(await exists(file))) {
    results.push(fail('artifacts.manifest', 'artifacts', '缺少 build-manifest.json，请先运行 matcha build'));
    return results;
  }
  let manifest;
  try {
    manifest = await readJson(file);
  } catch (error) {
    results.push(fail('artifacts.manifest', 'artifacts', `build-manifest.json 解析失败：${error.message}`));
    return results;
  }
  results.push(
    (manifest.failed ?? []).length === 0
      ? ok('artifacts.manifest.failed', 'artifacts', '构建无失败项')
      : fail('artifacts.manifest.failed', 'artifacts', `构建有失败项：${JSON.stringify(manifest.failed)}`),
  );
  const skipped = (manifest.skipped ?? []).filter((s) => !cfg.allowSkip.includes(s.id));
  results.push(
    skipped.length === 0
      ? ok('artifacts.manifest.skipped', 'artifacts', '无未声明的跳过端')
      : fail('artifacts.manifest.skipped', 'artifacts', `构建时跳过了端：${skipped.map((s) => `${s.id}(${s.reason})`).join(', ')}`),
  );
  return results;
}

/** artifacts.changelog —— 各端 changelog.json（changelog:false 的端不要求） */
export async function checkChangelog(ctx) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    if (target.changelog === false) continue;
    const files = await walkFiles(target.outDirAbs);
    if (files.length === 0) continue;
    const file = `${target.outDirAbs}/changelog.json`.replace(/\\/g, '/');
    results.push(
      (await exists(file))
        ? ok(`artifacts.changelog.${id}`, 'artifacts', `${id}：changelog.json 存在`)
        : fail(`artifacts.changelog.${id}`, 'artifacts', `${id}：缺少 changelog.json`),
    );
  }
  return results;
}
