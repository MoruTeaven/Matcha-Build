/**
 * 修复四个插件仓库的 devDependencies：
 * monorepo 时代的 "workspace:*" 协议在独立仓库中不被 npm 支持（EUNSUPPORTEDPROTOCOL），
 * 改为 "^1.0.1"（registry 版本）。commits + push 到各自仓库。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ids = ['taro', 'tauri', 'utools', 'ztools'];
const base = 'F:\\Code\\OpenSource';

function git(wt, args) {
  const r = spawnSync('git', args, { cwd: wt, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  return r.stdout;
}

for (const id of ids) {
  const wt = path.join(base, `matcha-build-plugin-${id}`);
  const pjPath = path.join(wt, 'package.json');
  const pj = JSON.parse(fs.readFileSync(pjPath, 'utf8'));
  const dev = pj.devDependencies || {};
  let changed = false;
  for (const [k, v] of Object.entries(dev)) {
    if (v === 'workspace:*') {
      dev[k] = '^1.0.1';
      changed = true;
    }
  }
  if (changed) {
    pj.devDependencies = dev;
    fs.writeFileSync(pjPath, JSON.stringify(pj, null, 2) + '\n', 'utf8');
    git(wt, ['add', '-A']);
    git(wt, ['commit', '-m', 'fix: devDependencies 改用 registry 版本（独立仓库可 npm install）']);
    const push = spawnSync('git', ['push', 'origin', 'HEAD:main'], { cwd: wt, encoding: 'utf8' });
    const line = (push.stdout || push.stderr || '').split('\n').filter(Boolean)[0] || '';
    if (push.status !== 0 && !/up to date|Everything up-to-date/i.test(line)) {
      throw new Error(`push failed for ${id}: ${line}`);
    }
    console.log(`${id}: devDependencies fixed, pushed`);
  } else {
    console.log(`${id}: no workspace:* found, skip`);
  }
}