import fs from 'node:fs/promises';
import { execa } from 'execa';
import { getRunner } from '../runner.mjs';

/**
 * 环境自检（matcha doctor 的检查内核，release-check 复用）。
 *
 * 返回结构化检查数组：[{ id, name, detail, ok, level }]
 * - level='error'：失败即拦截发布
 * - level='warning'：默认放行，release-check --strict 下才拦截
 *
 * 注意 runner.preflight 的契约是「缺依赖时抛出可操作的错误」，
 * 因此「不抛错 = 就绪」，返回值仅作为补充信息展示。
 */
function item(id, name, detail, ok, level = 'error') {
  return { id, name, detail, ok, level };
}

export async function runDoctor(ctx) {
  const { rootDir, config } = ctx;
  const checks = [];

  checks.push(item('env.node', 'Node', process.version, true));

  // pnpm 自检：pnpm run 的子进程里 PATH 不含 pnpm 自身的 bin 目录，
  // spawn pnpm 会误报「未安装」；优先读运行时注入的 npm_config_user_agent。
  const pnpmFromAgent = process.env.npm_config_user_agent?.match(/pnpm\/([\w.-]+)/)?.[1];
  if (pnpmFromAgent) {
    checks.push(item('env.pnpm', 'pnpm', `v${pnpmFromAgent}`, true));
  } else {
    try {
      const { stdout } = await execa('pnpm', ['--version']);
      checks.push(item('env.pnpm', 'pnpm', stdout.trim(), true));
    } catch {
      checks.push(item('env.pnpm', 'pnpm', '未检测到（PATH 中无 pnpm）', false));
    }
  }

  try {
    await import('vite');
    checks.push(item('env.vite', 'vite', '可解析', true));
  } catch {
    checks.push(item('env.vite', 'vite', '不可解析，请安装 vite', false));
  }

  for (const [id, target] of Object.entries(config.targets)) {
    if (target.unavailable) {
      checks.push(item(`env.target.${id}`, `target ${id}`, target.unavailable, false));
      continue;
    }
    try {
      const runner = getRunner(target.runner);
      const preflight = await runner.preflight?.(target, { ...ctx, env: 'dev' });
      // preflight 不抛错即就绪；返回值（字符串 / {message}）作为补充信息
      let detail = '就绪';
      if (typeof preflight === 'string' && preflight.trim()) detail = preflight.trim();
      else if (preflight && typeof preflight === 'object' && preflight.message) detail = preflight.message;
      checks.push(item(`env.target.${id}`, `target ${id}`, detail, true));
    } catch (error) {
      checks.push(item(`env.target.${id}`, `target ${id}`, error.message ?? String(error), false));
    }
  }

  try {
    const stats = await fs.statfs(rootDir);
    const freeGB = (stats.bfree * stats.bsize) / 1024 ** 3;
    checks.push(item('env.disk', '磁盘剩余', `${freeGB.toFixed(2)} GB`, freeGB > 2, 'warning'));
  } catch {
    checks.push(item('env.disk', '磁盘剩余', '无法读取', false, 'warning'));
  }

  return checks;
}
