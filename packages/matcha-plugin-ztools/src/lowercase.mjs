import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * ZTools 规范：应用 id（plugin.json 的 name，唯一标识）必须为小写。
 * 构建期统一转小写，开发者在源清单里写大写也不会被插件中心审核打回。
 * 只改 name（唯一标识），title（显示名）等其它字段原样保留，中文不受影响。
 */
export function lowercaseAppId(plugin) {
  const name = plugin?.name;
  if (typeof name !== 'string' || name === name.toLowerCase()) return plugin;
  return { ...plugin, name: name.toLowerCase() };
}

/**
 * 把产物 plugin.json 的 name 转小写；plugin.json 不存在或 name 已是小写时不动文件。
 */
export async function applyLowercaseAppId(target) {
  const file = path.join(target.outDirAbs, 'plugin.json');
  if (!existsSync(file)) return;

  const plugin = JSON.parse(await fs.readFile(file, 'utf-8'));
  const next = lowercaseAppId(plugin);
  if (next === plugin) return;

  await fs.writeFile(file, `${JSON.stringify(next, null, 2)}\n`, 'utf-8');
}
