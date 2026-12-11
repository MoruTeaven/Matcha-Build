# mocha 构建与发布链路

## 分工

| 通道 | 用途 | 触发 | 产物去向 | 负责人 |
| --- | --- | --- | --- | --- |
| uTools 本地构建 | 日常功能测试 | 本地 `pnpm build:utools` | 本地 `dist/uTools` | 另一个自检对话 |
| npm | **正式版包分发** | 与 GitHub Release 同版发布 | npmjs.org | 本仓库维护者 |
| GitHub Actions | **正式版发行版与桌面端发布** | git tag `v<x.y.z>` 或手动派发 | GitHub Release（含桌面安装包） | 本仓库维护者 |
| 阿里云效 | **内部/测试版**桌面端构建 | 云效流水线手动/定时触发 | 内部渠道，不公开发布 | 本仓库维护者 |

三条通道互不覆盖：测试不发版，正式版只走 GitHub Release 与 npmjs.org，内部版只走云效。

> **注意**：四个插件于 2026-12-11 拆为独立仓库后，主仓库以 registry 版本（`^1.0.1`）消费插件。若本机 `~/.npmrc` 的 `@moruteaven:registry` 仍指向阿里云错误渠道（见看板 `t-mxiwwdkw-6s88j9`），安装时需带覆盖：`pnpm install --config.@moruteaven:registry=https://registry.npmjs.org/`。插件本地联调时可在对应插件仓库开发后发布，或临时改回 `workspace:*`。

### 本地工作区布局（2026-12-12 起）

统一目录 `F:\Code\OpenSource\matcha\` 下，每个项目一个子目录，互不依赖 monorepo 内部链接：

| 工作区 | 路径 | 说明 |
| --- | --- | --- |
| 内核 | `F:\Code\OpenSource\matcha\mocha` | 本仓库（matcha-build 主仓库），消费 npm 上的四个插件 |
| taro 插件 | `F:\Code\OpenSource\matcha\matcha-build-plugin-taro` | 独立 clone，独立发版 |
| tauri 插件 | `F:\Code\OpenSource\matcha\matcha-build-plugin-tauri` | 独立 clone，独立发版 |
| utools 插件 | `F:\Code\OpenSource\matcha\matcha-build-plugin-utools` | 独立 clone，独立发版 |
| ztools 插件 | `F:\Code\OpenSource\matcha\matcha-build-plugin-ztools` | 独立 clone，独立发版 |

各插件工作区执行 `npm install`（走 npmjs.org）即可获得内核 peer 与依赖；已验证与工作区外完全独立。

### 正式版同步发布规则（2026-12-11 定）

- **版本同步**：npm 发布与**该包所属 GitHub 仓库**的 Release 必须同步进行，使用同一个正式版本号（如 `1.0.1`）；GitHub tag 使用 `v1.0.1`。
- **仓库边界**：内核 `@moruteaven/matcha-build` 与四个端插件包各自使用独立 GitHub 仓库、独立 CI 与 Release；不得用内核仓库的单一发布动作捆绑发布四个插件。
- **顺序**：先完成构建与门禁，再发布 npm 包并核验 registry，最后在该包仓库创建同版本 GitHub Release；只有两者均核实成功，本次正式版发布才算完成。
- **包范围**：四个端插件包独立编号、独立发版；无实质更新不跟随内核增量发布。某轮公开发布只包含本轮实际发布的包；每个包的 npm 版本与其自身仓库 Release 版本必须一致，不要求不同包之间版本相同。
- **失败处理**：任一渠道失败，不宣称发布完成；记录失败渠道与已完成状态，修复后继续同一版本，不静默换号。

---

## 一、GitHub Actions：正式版发布

工作流文件：`.github/workflows/release-tauri.yml`。

### 一次性前置（需人工）

1. **绑定 GitHub remote**：本仓库当前没有 `git remote`，必须先建仓并推送源码，否则 Actions 无从触发。
2. **准备正式版号**：正式版号由维护者命名。打 tag 前，把以下两处同步为同一个 `x.y.z`（无 `-dev` 等预发布标识）：
   - `package.json` 的 `version`
   - `CHANGELOG.md` 顶部版本节的标题与日期（日期 = 发布当天，且只能新增条目、不改已发布条目）
3. **可选签名**：如需安装包签名升级，在仓库 Secrets 配 `TAURI_SIGNING_PRIVATE_KEY` 与 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。工作流会在构建时把桌面端清单版本同步为正式版号。

### 触发与流程

- 触发：`git tag v0.1.0 && git push origin v0.1.0`；或在 Actions 页面手动派发并输入版本号。
- 校验：触发版本必须与 `package.json` 一致、且为正式版号（含 `-` 直接失败）。
- 构建：Windows / Linux / macOS 三平台原生构建，分别安装各自系统依赖与 Rust 工具链。
- 门禁：`pnpm typecheck` + `pnpm exec matcha verify tauri`。
- 发布：收集 `.exe / .msi / .dmg / .AppImage / .deb / .rpm`，用 `softprops/action-gh-release` 发到对应 tag 的 Release。

> 注意：`build.config.ts` 中 tauri 的 `optional` 已设为 `false`。缺 Rust / CLI 时构建直接失败，杜绝「只出前端资源却报成功」的假阳性。

---

## 二、阿里云效：内部版本构建

### 构建入口

```
node tools/build-tauri-internal.mjs
```

脚本做的事：读版本 → 校验 CLI 依赖 → `pnpm build:tauri` → 收集安装包 → 写 `dist/build-internal-report.json` 留痕。**不做公开发布**。

### 云效流水线配置清单（在云效控制台创建）

1. **代码源**：绑定本仓库的云效 Codeup 镜像（与 GitHub 同源码，内部版本在此构建）。
2. **触发**：手动触发或定时触发；不要绑定 tag，避免与正式版混淆。
3. **构建环境**：选 Windows / Linux / macOS 构建集群（Tauri 需按目标平台原生构建）；预装 Node 22、pnpm、Rust stable 与对应系统依赖（Linux 需 `libwebkit2gtk-4.1-dev` 等，见 GitHub workflow）。
4. **构建命令**：
   ```bash
   pnpm install --frozen-lockfile
   node tools/build-tauri-internal.mjs
   ```
5. **环境变量 / 凭据**（全部走云效「变量/凭据管理」，禁止写入仓库）：
   - `CARGO_TARGET_DIR`：F 盘空间紧张时指到 C 盘（如 `C:\cargo-target`），避免 cargo 产物撑爆 F 盘。
   - `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`：可选，安装包签名。
6. **产物归档**：把 `dist/build-internal-report.json` 与 `clients/tauri/src-tauri/target/release/bundle/` 下的安装包作为流水线制品上传，仅内部可见。
7. **发布**：内部版走私有渠道（对象存储 / 内部下载站），**不发 GitHub Release、不发npm 公开源**。

### 凭证纪律（复用 npm-publish-credential-preflight 经验）

- 渠道真相源：GitHub（正式版 Release）、云效（内部构建）、npmjs.org（公开包）、阿里云 packages（内部包）各自独立，凭据不可混用。
- 密钥只存在于云效凭据管理 / GitHub Secrets / key_panel，不得出现在仓库、流水线日志或产物里。
- 403 语义区分：发布类操作遇到 403 时，先分辨「版本已存在」（凭证有效）还是「无权限」（拿错渠道），不要盲目重试。
- 发布/构建后用 registry REST API 或制品清单兜底核验，不只看命令退出码。
