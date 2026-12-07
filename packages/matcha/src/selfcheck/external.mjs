import { execa } from 'execa';
import { ok, fail, skip } from './util.mjs';

/**
 * 外部端工具执行（如 uTools 的 npx skills add uTools-Labs/utools-plugin-selfcheck-skill）。
 * 框架只负责执行/超时/汇总，命令由项目配置提供——只运行你信任的命令。
 */
export async function runExternal(ctx, externalList, activeTargets) {
  const results = [];
  for (const spec of externalList) {
    const id = spec.id || spec.command;
    if (!spec.command || typeof spec.command !== 'string') {
      results.push(fail(`external.${id}`, 'external', '外部工具缺少 command'));
      continue;
    }
    // 端过滤：spec.targets 为空=所有端；否则当前构建的端有交集才跑
    const targets = Array.isArray(spec.targets) ? spec.targets : [];
    const applicable = targets.length === 0 || targets.some((t) => activeTargets.includes(t));
    if (!applicable) {
      results.push(skip(`external.${id}`, 'external', `不适用于当前端（需要 ${targets.join('/')}）`));
      continue;
    }

    const started = Date.now();
    const timeout = Number.isFinite(spec.timeout) ? spec.timeout : 120000;
    try {
      const command = Array.isArray(spec.command)
        ? { file: spec.command[0], args: spec.command.slice(1) }
        : { file: spec.command, args: [] };
      const { stdout } = await execa(command.file, command.args, {
        cwd: ctx.rootDir,
        shell: spec.shell !== false && typeof spec.command === 'string',
        timeout,
        env: { ...process.env, ...(spec.env ?? {}) },
      });
      const tail = stdout.trim().split('\n').slice(-3).join(' | ');
      results.push(
        ok(`external.${id}`, 'external', `命令通过：${spec.command}${tail ? ` — ${tail}` : ''}`, {
          level: spec.level === 'warning' ? 'warning' : 'error',
          durationMs: Date.now() - started,
        }),
      );
    } catch (error) {
      const detail = error.timedOut
        ? `命令超时（${timeout}ms）：${spec.command}`
        : `命令失败：${spec.command} — ${(error.message || String(error)).split('\n')[0]}`;
      results.push(
        fail(`external.${id}`, 'external', detail, {
          level: spec.level === 'warning' ? 'warning' : 'error',
          durationMs: Date.now() - started,
        }),
      );
    }
  }
  return results;
}
