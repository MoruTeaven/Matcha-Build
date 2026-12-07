import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

/** 构造一条检查结果 */
export function result(id, category, ok, detail, options = {}) {
  return {
    id,
    category,
    ok,
    detail,
    level: options.level ?? 'error',
    ...(options.skipped ? { skipped: true } : {}),
    ...(options.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
  };
}

export function ok(id, category, detail, options) {
  return result(id, category, true, detail, options);
}

export function fail(id, category, detail, options) {
  return result(id, category, false, detail, options);
}

export function skip(id, category, detail) {
  return result(id, category, true, detail, { skipped: true, level: 'warning' });
}

export async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf-8'));
}

export function existsSyncSafe(file) {
  return existsSync(file);
}

export function rel(rootDir, file) {
  return path.relative(rootDir, file).split(path.sep).join('/');
}
