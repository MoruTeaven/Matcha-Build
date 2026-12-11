/**
 * 一次性修复：四个插件仓库的 release.yml 加幂等守卫——
 * npm 版本已存在时跳过发布（重打已发布 tag 不再 E409 失败），仍执行 registry 核验与 GitHub Release。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ids = ['taro', 'tauri', 'utools', 'ztools'];
const staging = 'F:\\Code\\SplitStaging';

function git(wt, args) {
  const r = spawnSync('git', args, { cwd: wt, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  return r.stdout;
}

for (const id of ids) {
  const wt = path.join(staging, `matcha-build-plugin-${id}`);
  const wfPath = path.join(wt, '.github', 'workflows', 'release.yml');
  let wf = fs.readFileSync(wfPath, 'utf8');

  // 幂等守卫：npm 版本已存在则跳过 publish（其余流程不变）
  const pkg = `@moruteaven/matcha-build-plugin-${id}`;
  const oldPublish = [
    '      - name: 发布 npm',
    '        run: npm publish --access public',
    '        env:',
    '          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}',
  ].join('\n');

  const newPublish = [
    '      - name: 发布 npm（已发布则跳过）',
    '        run: |',
    '          VERSION="${{ steps.ver.outputs.version }}"',
    '          if npm view "' + pkg + '@$VERSION" version --registry=https://registry.npmjs.org >/dev/null 2>&1; then',
    '            echo "::notice::npm 版本 $VERSION 已存在，跳过发布"',
    '          else',
    '            npm publish --access public',
    '          fi',
    '        env:',
    '          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}',
  ].join('\n');

  if (!wf.includes(oldPublish)) {
    console.log(`${id}: publish step pattern not found, skipping`);
    continue;
  }
  wf = wf.replace(oldPublish, newPublish);
  fs.writeFileSync(wfPath, wf, 'utf8');

  git(wt, ['add', '-A']);
  git(wt, ['commit', '-m', 'fix: npm 已发布版本跳过重发（tag 重推幂等）']);
  // worktree 共享主仓库配置，直接用显式 URL 推送，避免 remote 互相覆盖
  const url = `https://github.com/MoruTeaven/matcha-build-plugin-${id}.git`;
  const push = spawnSync('git', ['push', url, 'HEAD:main'], { cwd: wt, encoding: 'utf8' });
  const line = (push.stdout || push.stderr || '').split('\n').filter(Boolean)[0] || '';
  if (push.status !== 0 && !/up to date|Everything up-to-date/i.test(line)) {
    throw new Error(`push failed for ${id}: ${line}`);
  }
  console.log(`${id}: workflow fixed, pushed`);
}