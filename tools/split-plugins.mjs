/**
 * 一次性迁移脚本：把四个端插件拆成独立 GitHub 仓库。
 * 各 worktree 已由 git subtree split 生成（含历史），本脚本：
 * 1. 补 package.json 的 repository / bugs 字段
 * 2. 写独立 CHANGELOG.md
 * 3. 写独立发布 workflow（npm 与 GitHub Release 同版同步）
 * 4. 在各自 worktree 提交并推送到对应 GitHub 仓库
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function git(wt, args) {
  const r = spawnSync('git', args, { cwd: wt, encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  }
  return r.stdout;
}

/** 网络抖动重试：fetch / push 这类对外操作失败后最多重试 4 次 */
function gitRetry(wt, args, { tries = 4, sleepMs = 8000 } = {}) {
  let last;
  for (let i = 1; i <= tries; i++) {
    last = spawnSync('git', args, { cwd: wt, encoding: 'utf8' });
    if (last.status === 0 || !/handshake|ECONNRESET|Connection timed out|Failed to connect/i.test(last.stderr || '')) {
      return last;
    }
    console.log(`git ${args[1]} attempt ${i} network error, retrying...`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, sleepMs);
  }
  return last;
}

const ids = ['taro', 'tauri', 'utools', 'ztools'];
const staging = 'F:\\Code\\SplitStaging';

const workflow = (name) =>
  [
    'name: Release',
    '',
    '# 正式版发布：tag v<x.y.z> 触发，npm 发布与 GitHub Release 同版同步（各仓库独立流水线）。',
    '# 前置：仓库 Secrets 配 NPM_TOKEN（npmjs.org 发布凭证）。-dev 版本不触发本流程。',
    '',
    'on:',
    '  push:',
    "    tags:",
    "      - 'v*'",
    '',
    'permissions:',
    '  contents: write',
    '',
    'jobs:',
    '  release:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: pnpm/action-setup@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    '          node-version: 22',
    '          registry-url: https://registry.npmjs.org',
    '      - name: 校验正式版号',
    '        id: ver',
    '        run: |',
    '          VERSION="${GITHUB_REF_NAME#v}"',
    '          PKG="$(node -p "require(\'./package.json\').version")"',
    '          echo "触发版本: $VERSION / package.json: $PKG"',
    '          if [ "$VERSION" != "$PKG" ]; then echo "::error::版本不一致"; exit 1; fi',
    '          if echo "$VERSION" | grep -q -- "-"; then echo "::error::预发布版本不得走公开发布"; exit 1; fi',
    '          echo "version=$VERSION" >> "$GITHUB_OUTPUT"',
    '      - name: 发布 npm',
    '        run: npm publish --access public',
    '        env:',
    '          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}',
    '      - name: 核验 npm 已发布',
    '        run: |',
    "          node -e \"fetch('https://registry.npmjs.org/' + encodeURIComponent('" +
      name +
      "'), {headers:{Accept:'application/json'}}).then(r=>r.json()).then(d=>{if(!d.versions||!('${{ steps.ver.outputs.version }}' in d.versions)) process.exit(1)}).catch(()=>process.exit(1))\"",
    '      - name: 创建 GitHub Release',
    '        uses: softprops/action-gh-release@v2',
    '        with:',
    "          tag_name: v${{ steps.ver.outputs.version }}",
    '          name: ' +
      name +
      ' v${{ steps.ver.outputs.version }}',
    '          generate_release_notes: true',
    '          fail_on_unmatched_files: true',
    '',
  ].join('\n');

for (const id of ids) {
  const wt = path.join(staging, `matcha-build-plugin-${id}`);
  const pj = JSON.parse(fs.readFileSync(path.join(wt, 'package.json'), 'utf8'));

  pj.repository = {
    type: 'git',
    url: `git+https://github.com/MoruTeaven/matcha-build-plugin-${id}.git`,
  };
  pj.bugs = { url: `https://github.com/MoruTeaven/matcha-build-plugin-${id}/issues` };
  fs.writeFileSync(path.join(wt, 'package.json'), JSON.stringify(pj, null, 2) + '\n');

  fs.writeFileSync(
    path.join(wt, 'CHANGELOG.md'),
    [
      '# 更新记录',
      '',
      '> 格式：`## <SemVer> — <日期>`；条目按 新增 / 修复 / 优化 / 调整 / 移除 分类，只写用户可见内容；已发布条目一字不可改。',
      '',
      '## 1.0.1 — 2026-12-11',
      '',
      '- [调整] 本插件独立为单独 GitHub 仓库维护，与内核 matcha-build 分开发版；包内容与能力不变。',
      '',
    ].join('\n'),
    'utf8',
  );

  fs.mkdirSync(path.join(wt, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(wt, '.github', 'workflows', 'release.yml'), workflow(pj.name), 'utf8');

  git(wt, ['add', '-A']);
  // 幂等：无可提交内容时跳过 commit（重跑安全）
  const staged = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: wt, encoding: 'utf8' });
  if (staged.status === 1) {
    git(wt, ['commit', '-m', 'chore: 独立仓库首发迁移（保留历史，版本不变）']);
  } else if (staged.status !== 0) {
    throw new Error(`git diff --cached failed in ${wt}`);
  }
  const remote = `https://github.com/MoruTeaven/matcha-build-plugin-${id}.git`;
  git(wt, ['remote', 'remove', 'origin']);
  git(wt, ['remote', 'add', 'origin', remote]);
  const fetch = gitRetry(wt, ['fetch', 'origin']);
  if (fetch.status !== 0) {
    throw new Error(`git fetch origin failed: ${fetch.stderr || fetch.stdout}`);
  }
  // 安全守卫：仅当远端 main 仍是我们自己创建时的自动 README 占位时才允许强推；
  // 远端为空则普通推送；远端存在其它提交则中止，交人工处理。
  let remoteMain;
  try {
    remoteMain = git(wt, ['rev-parse', '--verify', 'origin/main']);
  } catch {
    remoteMain = '';
  }
  let force = false;
  if (remoteMain) {
    const remoteFiles = git(wt, ['ls-tree', '--name-only', 'origin/main']).trim().split('\n').filter(Boolean);
    if (remoteFiles.length !== 1 || remoteFiles[0] !== 'README.md') {
      throw new Error(`remote ${id} has unexpected files ${JSON.stringify(remoteFiles)}; aborting force push`);
    }
    force = true;
  }
  const pushArgs = ['push'];
  if (force) pushArgs.push('--force');
  pushArgs.push('-u', 'origin', 'HEAD:main');
  const push = gitRetry(wt, pushArgs);
  const line = (push.stdout || push.stderr || '').split('\n').filter(Boolean)[0] || '';
  if (push.status !== 0 && !/up to date|Everything up-to-date/i.test(line)) {
    throw new Error(`push failed for ${id}: ${line}`);
  }
  console.log(`${id}: pushed ${line}`);
}