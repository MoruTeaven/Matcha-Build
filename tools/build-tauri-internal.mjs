#!/usr/bin/env node
/**
 * 阿里云效内部 Tauri 构建入口（内部/测试版本，非公开发布）。
 *
 * 用法（云效流水线命令行节点）：
 *   node tools/build-tauri-internal.mjs
 *
 * 环境变量（云效流水线里配置，禁止明文写入仓库）：
 *   CARGO_TARGET_DIR   cargo 产物目录；F 盘空间紧张时指到 C 盘，如 C:\cargo-target
 *   TAURI_SIGNING_PRIVATE_KEY        可选，安装包签名私钥
 *   TAURI_SIGNING_PRIVATE_KEY_PASSWORD 可选，私钥密码
 *
 * 分工：本脚本只负责「内部版本构建 + 产物校验 + 留痕」，不做公开发布。
 * 正式版发布走 GitHub Actions（.github/workflows/release-tauri.yml，tag 触发）。
 * uTools 日常测试归另一个自检对话，本脚本不涉及。
 *
 * 凭证纪律（沿用 npm-publish-credential-preflight）：
 *   密钥只从环境变量读取，不得写入仓库、日志或产物；
 *   本脚本不会打印任何密钥值，只检查存在性。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const tauriDir = path.join(root, 'clients', 'tauri');
const bundleDir = path.join(tauriDir, 'src-tauri', 'target', 'release', 'bundle');
const reportFile = path.join(root, 'dist', 'build-internal-report.json');

const PKG_EXT = /\.(exe|msi|dmg|AppImage|deb|rpm)$/i;

function onlyPresence(name) {
  const v = process.env[name];
  return v ? `present (${v.length} chars)` : 'absent';
}

function walk(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function main() {
  console.log('=== 阿里云效 · 内部 Tauri 构建 ===');
  console.log('仓库:', root);
  console.log('Node:', process.version);

  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const conf = JSON.parse(readFileSync(path.join(tauriDir, 'src-tauri', 'tauri.conf.json'), 'utf8'));
  console.log('版本:', pkg.version, '/ 桌面端清单:', conf.version);
  console.log('CARGO_TARGET_DIR:', process.env.CARGO_TARGET_DIR ?? '(未设置)');
  console.log('签名私钥:', onlyPresence('TAURI_SIGNING_PRIVATE_KEY'));
  console.log('私钥密码:', onlyPresence('TAURI_SIGNING_PRIVATE_KEY_PASSWORD'));

  if (!existsSync(path.join(tauriDir, 'node_modules', '@tauri-apps', 'cli'))) {
    const anyCli = walk(path.join(root, 'node_modules', '.pnpm')).some((p) => p.includes('@tauri-apps+cli@'));
    if (!anyCli) {
      console.error('缺少 @tauri-apps/cli，请先 pnpm install --frozen-lockfile');
      process.exit(1);
    }
  }

  console.log('--- pnpm build:tauri ---');
  execFileSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['build:tauri'], {
    cwd: root,
    stdio: 'inherit',
  });

  const artifacts = walk(bundleDir).filter((f) => PKG_EXT.test(f));
  if (artifacts.length === 0) {
    console.error(`构建完成但未找到安装包：${bundleDir}`);
    process.exit(1);
  }
  console.log('安装包:');
  for (const a of artifacts) console.log('  -', path.relative(root, a), statSync(a).size, 'bytes');

  mkdirSync(path.dirname(reportFile), { recursive: true });
  writeFileSync(
    reportFile,
    `${JSON.stringify(
      {
        channel: 'aliyun-yunxiao-internal',
        version: pkg.version,
        desktopVersion: conf.version,
        builtAt: new Date().toISOString(),
        commit: (() => {
          try {
            return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
              cwd: root,
              encoding: 'utf8',
            }).trim();
          } catch {
            return null;
          }
        })(),
        artifacts: artifacts.map((a) => ({
          path: path.relative(root, a),
          bytes: statSync(a).size,
        })),
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  console.log('留痕报告:', path.relative(root, reportFile));
  console.log('=== 内部构建完成（不对外发布）===');
}

try {
  main();
} catch (error) {
  console.error(error?.message ?? String(error));
  process.exit(1);
}
