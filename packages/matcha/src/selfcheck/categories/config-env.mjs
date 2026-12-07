import { execa } from 'execa';
import { runDoctor } from '../../steps/doctor.mjs';
import { ok, fail, skip } from '../util.mjs';

/** config.load —— 配置已在 loadConfig 阶段校验，能进到这里即通过 */
export function checkConfigLoad(ctx) {
  const { config } = ctx;
  const targets = Object.keys(config.targets);
  return ok('config.load', 'config-env', `配置加载成功，共 ${targets.length} 个 target：${targets.join(' / ')}`);
}

/** env.tools —— 复用 doctor 的环境检查 */
export async function checkEnvTools(ctx) {
  const checks = await runDoctor(ctx);
  const results = [];
  for (const c of checks) {
    results.push(
      c.ok
        ? ok(`env.tools.${c.id}`, 'config-env', `${c.name}：${c.detail}`)
        : c.level === 'warning'
          ? skip(`env.tools.${c.id}`, 'config-env', `${c.name}：${c.detail}`)
          : fail(`env.tools.${c.id}`, 'config-env', `${c.name}：${c.detail}`),
    );
  }
  return results;
}

/**
 * env.custom —— 项目自定义命令检查器（如 tsc --noEmit）
 * opt 形如 { commands: ['pnpm exec tsc --noEmit'] }
 */
export async function checkCustomCommands(ctx, opt) {
  const commands = Array.isArray(opt?.commands) ? opt.commands : [];
  if (commands.length === 0) return [];
  const results = [];
  for (const command of commands) {
    const started = Date.now();
    try {
      await execa(command, { cwd: ctx.rootDir, shell: true });
      results.push(ok(`env.custom:${command}`, 'config-env', `命令通过：${command}`, { durationMs: Date.now() - started }));
    } catch (error) {
      results.push(fail(`env.custom:${command}`, 'config-env', `命令失败：${command} — ${error.message.split('\n')[0]}`, { durationMs: Date.now() - started }));
    }
  }
  return results;
}

/** env.disk 已在 env.tools 的 doctor 里包含，单独项留空占位以便配置开关命名一致 */
export async function checkDisk() {
  return [];
}
