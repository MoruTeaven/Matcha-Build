import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { copyFileSafe, ensureDir } from '../utils/fs.mjs';
import { log } from '../utils/log.mjs';

/**
 * 平台清单：从客户端目录拷贝清单文件、把根版本（ctx.config.version）同步写入
 * 产物 plugin.json、生成 package.json（如 type:commonjs），并校验清单内部引用
 * （main / preload / logo）确实存在。版本唯一来源是根 package.json，端清单不手写。
 * 这一步替代了每个端各自的 copy-assets.mjs。
 */
export async function applyManifest(target, ctx) {
  const manifest = target.manifest;
  if (!manifest) return;

  const clientDir = target.dirAbs;
  const outDir = target.outDirAbs;

  for (const relative of manifest.copy ?? []) {
    const from = path.join(clientDir, relative);
    if (!existsSync(from)) throw new Error(`清单文件缺失：${target.dir}/${relative}`);
    await copyFileSafe(from, path.join(outDir, relative));
    log.dim(`  + ${relative}`);
  }

  for (const [name, content] of Object.entries(manifest.generate ?? {})) {
    const file = path.join(outDir, name);
    await ensureDir(path.dirname(file));
    await fs.writeFile(file, `${JSON.stringify(content, null, 2)}\n`, 'utf-8');
    log.dim(`  + ${name}（生成）`);
  }

  const pluginJson = path.join(outDir, 'plugin.json');
  if (existsSync(pluginJson)) {
    const plugin = JSON.parse(await fs.readFile(pluginJson, 'utf-8'));

    // 版本唯一来源：根 package.json（构建期即 ctx.config.version）。
    // 端清单不手写版本，由构建器统一覆盖写回，保持其它字段原样。
    // 仅在拿到 ctx 时同步；老调用方不传 ctx 时保持原行为（不改动清单）。
    if (ctx?.config?.version) {
      plugin.version = ctx.config.version;
      await fs.writeFile(pluginJson, `${JSON.stringify(plugin, null, 2)}\n`, 'utf-8');
      log.dim(`  + plugin.json（版本同步为 ${ctx.config.version}）`);
    }

    for (const key of ['main', 'logo', 'preload']) {
      const value = plugin[key];
      if (!value) continue;
      if (!existsSync(path.join(outDir, value))) {
        throw new Error(`plugin.json 的 ${key} 指向不存在的文件：${value}`);
      }
    }
  }

  for (const relative of manifest.require ?? []) {
    if (!existsSync(path.join(outDir, relative))) {
      throw new Error(`产物缺少必需文件：${relative}（target ${target.id}）`);
    }
  }
}
