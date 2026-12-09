# Matcha Build 策划书

> 状态：策划稿（v0.1）· 2026-11-09
> 范围：mocha 及后续所有「core + clients/* + dist」形态的项目

## 0. 一句话

一个配置驱动的多端构建编排器：项目只写一份 `build.config.ts`，`matcha build` 一条命令把 `core/` 打到 web / uTools / ZTools / tauri / taro，产出 `dist/<target>`，并按各平台规范校验产物。

## 1. 背景：现状实测

同一父目录下已有 4 个「core + clients/* + dist」结构的仓库，构建方式各自为政：

- **茶柒抠图 - 客户端**：`clients/utools` 与 `clients/ztools` 的 `copy-assets.mjs` 逐字重复（仅注释不同），3 份 `vite.config.ts` 约 90% 相同；taro 产物输出在 `clients/taro/dist`，没有归集到根 `dist`；`dist/utools` 与 `dist/uTools` 命名不统一。
- **比特营地 - 客户端**：pnpm workspace 已有，但每个包自己写 build，根脚本只是 `pnpm --filter` 转发，没有产物契约。
- **图片工具箱 - 客户端**：单仓 `scripts/build.mjs`（612 行）+ 12 道门禁，质量最高但完全绑定该项目，其它仓库无法复用。
- **GC8 ApipSearch - 客户端**：`npm run a && npm run b && npm run c` 长命令链，改一处就漂移。

共同症结：**缺编排层（谁按什么顺序做什么）、缺配置层（每个端有哪些差异）、缺产物契约（产物长什么样、怎么校验）**。Matcha Build 就是补这三层。

## 2. 目标与非目标

### 目标

1. 单一命令构建任意端，单一配置真相源。
2. 产物结构固定、可校验、可被 CI 与部署脚本直接消费。
3. 平台差异收敛到 `adapter` + `manifest` 插件，不再扩散到构建配置。
4. 包本身可复用：`@moruteaven/matcha-build` 发布后，其它仓库只保留 `build.config.ts` 与少量清单文件。

### 非目标

- 不做 monorepo 管理器（交给 pnpm workspace）。
- 不做业务代码共享（那是 `core/` 的职责，见 §10）。
- 不做部署与发布（只产出 `dist/` + `build-manifest.json`，部署层自己读）。
- 不自研打包器（底层固定用 Vite / Taro CLI / Tauri CLI / esbuild 等成熟轮子）。

## 3. 命名

| 项 | 取值 | 备注 |
| --- | --- | --- |
| 项目 | mocha | 当前工作区名 |
| 构建工具 | Matcha Build | 显示名 |
| npm 包 | `@moruteaven/matcha-build` | scope 目前只有 `@moruteaven` |
| CLI | `matcha` | `npx matcha` / `pnpm exec matcha` |
| 配置文件 | `build.config.ts` | 项目根目录 |
| 产物元数据 | `dist/build-manifest.json` | 构建后生成 |

命名可改；改的话影响 §3 全表与包目录名。

## 4. 仓库结构

```
mocha/
├─ package.json                # pnpm workspace root，version 是全局唯一版本源
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ build.config.ts             # ★ 单一构建配置
├─ CHANGELOG.md                # 用户可见更新记录（规则见 §11）
├─ core/                       # 唯一业务与 UI 真相源
│  ├─ package.json             # @moruteaven/mocha-core
│  └─ src/
│     ├─ domain/               # 纯 TS：类型、状态机、纯函数（禁 DOM / 平台 API）
│     ├─ ui/                   # 跨端 React 组件（Taro 兼容子集）
│     ├─ platform/             # PlatformAdapter 接口 + 各端实现的契约
│     └─ index.ts
├─ clients/
│  ├─ web/                     # 纯浏览器 SPA
│  ├─ utools/                  # index.html + preload.js + plugin.json + src/
│  ├─ ztools/                  # 同上
│  ├─ tauri/                   # src/ + src-tauri/
│  └─ taro/                    # config/ + src/（weapp / h5）
├─ packages/
│  └─ matcha/                  # ★ 构建工具本体（@moruteaven/matcha-build）
│     ├─ src/
│     │  ├─ index.ts           # defineBuildConfig + 编程 API
│     │  ├─ cli.ts             # matcha <command>
│     │  ├─ config.ts          # schema 校验 + 默认值合并 + 路径解析
│     │  ├─ plan.ts            # target → 步骤 DAG（依赖排序 / 并发调度）
│     │  ├─ runner.ts          # Runner 接口
│     │  ├─ runners/
│     │  │  ├─ vite.ts         # web / uTools / ZTools 共用配置工厂
│     │  │  ├─ taro.ts         # 调 @tarojs/cli，归集产物
│     │  │  ├─ tauri.ts        # 前端 Vite + @tauri-apps/cli
│     │  │  └─ static.ts       # 无需编译的资源型 target
│     │  ├─ steps/
│     │  │  ├─ clean.ts
│     │  │  ├─ manifest.ts     # 平台清单生成与校验（uTools / ZTools）
│     │  │  ├─ assets.ts       # logo / public / 静态资源统一拷贝规则
│     │  │  ├─ version.ts      # 单一版本源 → define + 产物
│     │  │  ├─ env.ts          # env 白名单与泄漏检查
│     │  │  ├─ report.ts       # build-manifest.json
│     │  │  └─ package.ts      # zip / 安装包 / 上传包
│     │  └─ gates/             # 可插拔门禁（见 §12）
│     └─ package.json
└─ dist/                       # 构建产物，由 matcha 独占
   ├─ web/
   ├─ uTools/
   ├─ ZTools/
   ├─ tauri/
   ├─ taro/{weapp,h5}/
   └─ build-manifest.json
```

约定：**源码目录一律小写**（`clients/utools`、`clients/ztools`），**dist 使用平台规范名**（`dist/uTools`、`dist/ZTools`）。Windows 大小写不敏感，Linux/macOS CI 敏感，这条映射必须写在配置里而不是靠文件系统。

## 5. 配置规范

```ts
// build.config.ts
import { defineBuildConfig } from '@moruteaven/matcha-build';

export default defineBuildConfig({
  app: {
    name: 'mocha',
    versionFrom: 'package.json',      // 全局唯一版本源
    displayName: '摩卡',
  },
  core: {
    root: 'core/src',
    alias: '@moruteaven/mocha-core',             // 由 matcha 注入到各端 Vite / TS paths
  },
  outDir: 'dist',
  targets: {
    web: {
      runner: 'vite',
      dir: 'clients/web',
      outDir: 'dist/web',
      base: '/',
      env: { VITE_PLATFORM: 'web' },
      define: { __PLATFORM__: 'web' },
    },
    utools: {
      runner: 'vite',
      dir: 'clients/utools',
      outDir: 'dist/uTools',
      base: './',
      manifest: {
        kind: 'utools',
        copy: ['plugin.json', 'preload.js'],
        generate: { 'package.json': { type: 'commonjs' } },
        require: ['plugin.json', 'preload.js', 'logo.png'],
      },
      env: { VITE_PLATFORM: 'utools' },
    },
    ztools: {
      runner: 'vite',
      dir: 'clients/ztools',
      outDir: 'dist/ZTools',
      base: './',
      manifest: { kind: 'ztools', /* 同 utools，差异待确认插件规范 */ },
    },
    tauri: {
      runner: 'tauri',
      dir: 'clients/tauri',
      outDir: 'dist/tauri/desktop',
      bundle: ['nsis', 'msi', 'dmg', 'app'],
    },
    taro: {
      runner: 'taro',
      dir: 'clients/taro',
      outDir: 'dist/taro',
      platforms: ['weapp', 'h5'],
    },
  },
  gates: { /* 见 §12 */ },
});
```

### target 字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `runner` | `vite \| taro \| tauri \| static` | 执行器 |
| `dir` | string | 该端源码目录 |
| `outDir` | string | 产物目录（相对仓库根，必须在 `dist/` 下） |
| `base` | string | Vite base；`./` 用于 file:// 加载端 |
| `entry` | string? | 默认 `<dir>/index.html` |
| `env` | Record | 注入 `import.meta.env`，必须白名单前缀 |
| `define` | Record | 编译期常量替换 |
| `manifest` | object? | 平台清单生成规则 |
| `assets` | string[]? | 额外拷贝文件（logo 等） |
| `bundle` / `platforms` | string[] | 打包目标 / 小程序平台 |
| `gates` | string[]? | 该端启用的门禁（覆盖全局） |

### 校验规则（配置加载期就失败，exit 2）

- `outDir` 必须落在 `outDir: 'dist'` 之内，防止产物写散。
- 同 `outDir` 不允许两个 target。
- `base` 为 `./` 时，禁止 `manifest.kind` 为 `web`。
- `env` 键必须匹配 `VITE_|TAURI_|APP_` 前缀。
- 引用不存在的 `dir` / 清单文件直接报错。

## 6. CLI 规范

| 命令 | 说明 |
| --- | --- |
| `matcha build [targets...]` | 默认全部 target；按 DAG 拓扑序并行执行 |
| `matcha dev <target>` | 开发态；多 target 并行（`--parallel`） |
| `matcha package [targets...]` | 产出可分发包（zip / 安装包 / 上传包） |
| `matcha verify [targets...]` | 只跑门禁，不重新构建 |
| `matcha clean [targets...\|all]` | 清空产物（默认 all） |
| `matcha doctor` | 环境自检：Node / pnpm / Rust / Taro / 端口占用 |
| `matcha graph` | 打印 target → 步骤 DAG（调试用） |

全局参数：`--env dev|prod`、`--version`、`--no-gates`、`--concurrency <n>`、`--filter <glob>`、`--json`（机器可读输出）。

退出码：`0` 成功 / `1` 构建失败 / `2` 配置错误 / `3` 门禁失败。CI 只认退出码，报告细节写 `dist/build-manifest.json`。

## 7. Runner 契约

```ts
export interface Runner {
  id: string;
  /** 环境自检：缺 Rust / 缺 Taro 时给出可执行的修复建议 */
  preflight?(target: Target, ctx: BuildContext): Promise<PreflightResult>;
  /** 开发态，长驻 */
  dev?(target: Target, ctx: BuildContext): Promise<void>;
  /** 一次构建，返回产物目录与统计 */
  build(target: Target, ctx: BuildContext): Promise<BuildResult>;
  /** 打包（可选） */
  package?(target: Target, ctx: BuildContext): Promise<Artifact[]>;
}
```

`BuildContext` 提供：解析后的路径、注入的 alias/define/env、logger、`distManifest` 累加器。**Runner 之间不能互相调用**，共享逻辑只允许下沉到 `steps/`。

vite runner 是配置工厂：同构的 web/uTools/ZTools 只差 `base`、`manifest`、`env` 与端口，这三项全部来自配置，不写第二份 `vite.config.ts`。

## 8. 产物契约

`dist/` 由 matcha 独占，构建前先按 target 清空；构建结束写 `dist/build-manifest.json`。

| target | 必须存在 | 校验点 |
| --- | --- | --- |
| `dist/web` | `index.html`、`assets/*` | `base` 正确；无 `../core/` 残留；无 sourcemap（prod） |
| `dist/uTools` | `index.html`、`plugin.json`、`preload.js`、`package.json{type:commonjs}`、`logo.png`、`assets/*` | `plugin.json` 的 `main`/`preload`/`logo` 指向的文件存在 |
| `dist/ZTools` | 同 uTools（按 ZTools 规范确认） | 同上 |
| `dist/tauri/desktop` | 前端产物 + `bundle/` 安装包 | `src-tauri/tauri.conf.json` 的 `frontendDist` 指向正确 |
| `dist/taro/weapp` | `app.json`、`app.js`、`app.wxss`、`pages/**` | `project.config.json` 的 `miniprogramRoot` 对齐 |
| `dist/taro/h5` | `index.html`、`static/**` | `publicPath` 与部署路径一致 |

### build-manifest.json

```json
{
  "app": "mocha",
  "version": "0.1.0-dev.1",
  "commit": "abc1234",
  "dirty": false,
  "builtAt": "2026-11-09T22:42:00+08:00",
  "env": "prod",
  "targets": {
    "utools": {
      "runner": "vite",
      "outDir": "dist/uTools",
      "files": 42,
      "bytes": 1834201,
      "hash": "sha256:…",
      "artifacts": ["mocha-utools-0.1.0-dev.1.zip"]
    }
  },
  "gates": [{ "id": "manifest-integrity", "target": "utools", "ok": true }]
}
```

部署脚本、更新记录、回滚判断都只读这个文件，不再猜目录。

## 9. 平台差异矩阵（决定 core 必须抽象什么）

| 能力 | web | uTools | ZTools | tauri | taro(weapp) |
| --- | --- | --- | --- | --- | --- |
| DOM | 有 | 有 | 有 | 有 | **无** |
| 文件系统 | File API / OPFS | preload 暴露的 Node | preload | `@tauri-apps/plugin-fs` | 小程序 API |
| 剪贴板 | Clipboard API | `utools.copyText` | 待确认 | plugin-clipboard-manager | `Taro.setClipboardData` |
| 路由 | history | memory | memory | hash/memory | 小程序页面栈 |
| 窗口 | `window` | `utools.createBrowserWindow` | 待确认 | Tauri Window | 无 |
| 持久化 | localStorage / IndexedDB | 同上 + 本地文件 | 同上 | 同上 + Rust 侧 | `Taro.setStorage` |

结论：**这些能力一个都不能出现在 `core/domain` 里**，只能经过 `PlatformAdapter`。矩阵里「待确认」的两格（ZTools 能力、清单规范）是 P0 开工前必须实测的。

## 10. 跨端一致性：core 的分层与边界

```
core/src/
├─ domain/    # 纯 TS，禁 DOM、禁平台 SDK、禁 React
├─ ui/        # 跨端 React 组件：只能用 Taro 也支持的子集（div/span/input…→ @tarojs/components 映射）
└─ platform/  # PlatformAdapter 接口定义（不含实现）
```

- 每个 client 只写三样：入口（`main.tsx`）、`AdapterProvider`（实现）、品牌文件（`plugin.json` / `logo.png` / `index.html`）。
- 端专属页面放 `clients/<x>/src/pages/`，由路由或条件渲染挂载；**不允许回灌到 core**。
- 具体机制：`runner: vite` 时 `@moruteaven/mocha-core` 源码直引（HMR 完整）；发布态需要发包时再单独构建 core 产物。两种模式由配置 `core.mode: 'source' | 'built'` 决定。

## 11. 版本与更新记录

- 版本唯一源：根 `package.json` 的 `version`。正式版由用户命名，`-dev` 由 agent 递增（SemVer 预发布标识）。
- 注入点：`__APP_VERSION__` define、各平台清单、`build-manifest.json`。
- `CHANGELOG.md` 只写用户可见内容，删实现细节；dev 版在 dev 条目下追加，正式发布时合并（沿用既有规则）。
- 构建不自动改版本号：`matcha build` 只读版本，`matcha version bump` 由人/CI 显式调用。

## 12. 门禁清单

| 门禁 | 默认 | 作用 |
| --- | --- | --- |
| `manifest-integrity` | 开 | 平台清单引用的文件必须存在 |
| `no-core-leak` | 开 | 产物无 `../core/src/` 重写痕迹、无未解析 `@moruteaven/mocha-core` |
| `env-leak` | 开 | 产物内不含未白名单的环境变量值 |
| `bom` | 开 | 文本文件不得带 UTF-8 BOM（PowerShell 时代的老坑） |
| `size-budget` | 开 | 单端 JS 总量与首屏资源超阈值即失败（阈值在配置） |
| `alias-rewrite` | 开 | 构建产物里没有源码绝对路径泄漏 |
| `preload-smoke` | 可选 | uTools/ZTools 的 preload 在 stub 下能加载；`contextIsolation` 关闭时禁止调 `contextBridge` |
| `bundle-eval` | 可选 | 产物在 Node DOM stub 下能求值并挂载根节点 |

门禁失败一律 exit 3，并输出「哪条断言、哪个文件、期望 vs 实际」。

## 13. 已知坑与对策

1. **Taro 的 `outputRoot` 指向 workspace 外部**需要实测；若不行，taro runner 负责构建后 move 到 `dist/taro/<platform>`（不动 Taro 配置）。
2. **Tauri 的 `frontendDist`** 可以用相对路径指到 `../../dist/tauri/desktop`，但 `beforeBuildCommand` 要改成 `matcha build tauri --frontend-only`，否则递归。
3. **Vite 输出到项目外目录**会警告 `emptyOutDir`；由 matcha 先清空、Vite 传 `emptyOutDir: false`。
4. **uTools/ZTools 的 `preload.js`** 在 `contextIsolation: false` 下禁止调 `contextBridge`，否则每次启动刷错误（图片工具箱踩过）。
5. **`package.json{type:commonjs}`** 必须生成在 dist 里，否则 preload.js 被根 `"type": "module"` 当 ESM 解析。
6. **Windows 路径大小写**：源码小写、dist 规范名，映射写在配置里。
7. **pnpm 11 的 `ERR_PNPM_IGNORED_BUILDS`**：`allowBuilds` 必须在 `pnpm-workspace.yaml`，且 CI 里 `CI=true` 避免交互删除 node_modules。
8. **编码**：所有文本产物 UTF-8 无 BOM；中文乱码问题一律先查文件编码再查源码。
9. **构建工具自身的依赖**：只用 MIT 小包（`zod` 校验、`picocolors` 着色、`tinyglobby` 匹配、`cac` 解析 CLI），不引重型框架。

## 14. 阶段计划与验收

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| P0 | matcha 包骨架（config / CLI / plan / vite runner）+ 三端跑通 + `manifest-integrity`、`no-core-leak` 门禁 + `build-manifest.json` | `matcha build web utools ztools` 成功；三端产物可加载运行；`matcha verify` 全绿 |
| P1 | taro runner（weapp/h5）、tauri runner（前端 + 打包） | `matcha build taro tauri` 产出可用产物；小程序可导入开发者工具；桌面端能出安装包 |
| P2 | `package` 命令、`size-budget` / `preload-smoke` / `bundle-eval` 门禁、`doctor` | `matcha package utools` 出可分发包；门禁在故意破坏时能红 |
| P3 | 发布 `@moruteaven/matcha-build`，迁移现有仓库 | 至少 1 个现有仓库改为只留 `build.config.ts`，构建结果与旧脚本一致 |

### 14.1 实施记录（2026-11-09，P0）

已完成并实测：

- pnpm workspace（`core` / `clients/*` / `packages/*`）+ `@moruteaven/matcha-build` 包。
- `matcha build` / `dev` / `verify` / `clean` / `doctor` / `graph` 六个命令。
- **五个端全部产出**：`dist/web`、`dist/uTools`、`dist/ZTools`、`dist/taro/weapp`、`dist/taro/h5`、`dist/tauri/desktop`（tauri 暂为前端资源，安装包待 Rust 侧）。
- `matcha dev web` 起服务并返回 200（HMR 客户端注入正常）。
- `pnpm build` 全量通过；`pnpm typecheck`（根 + taro）通过。
- 门禁 4 条全绿：manifest-integrity / no-core-leak / env-leak / bom。

实施中踩到并已修的点：

1. `cac` 的 `parse()` 期望完整 `process.argv`（内部会 `slice(2)`），传 `argv.slice(2)` 会导致命令不匹配、静默输出 help。
2. 资源（logo）必须在平台清单校验**之前**就位，否则 `plugin.json` 的 logo 引用校验必然失败——`applyAssets` 要排在 `applyManifest` 前。
3. Windows 上 `execFile('pnpm')` 找不到可执行文件，要用 `pnpm.cmd`。
4. `optional: true` 的 target 在依赖未装时跳过而不让构建失败；装好依赖后必须移除该标记，否则真实故障会被吞。
5. matcha 的 runner 原本只报 "Command failed"，把子进程输出吞掉了。现已改为把 stdout/stderr 尾部带回错误信息——Taro 的编译详情走 stdout，退出信息走 stderr，两边都要看。
6. **webpack 版本分裂**：Taro 4.3.2 的 peer 把 webpack 钉在 5.91.0，但其它包声明 `^5` 会让 pnpm 解析出 5.112（`EntryDependency` 已搬家、`ProgressPlugin` schema 更严），最终出现两个 `@tarojs/webpack5-runner` 实例。`overrides` 只管普通依赖不管 peer 解析，必须**删掉 `node_modules` 与 lockfile 重装**才能让全树只剩一个 webpack 实例。
7. **Taro 需要 babel 处理 core 的 TS 源码**：`compile.include` 必须放在 `mini` 层级（顶层无效），把 `core/src` 纳入编译范围，否则 webpack 报 "no loaders are configured to process this file"。
8. **Taro h5 需要 `src/index.html` 模板**：Taro 的 `H5WebpackPlugin` 只在模板存在时才挂 html-webpack-plugin，否则编译成功但没有 index.html。
9. **PowerShell 写文件会带 BOM**：`Set-Content -Encoding UTF8` 在 PS 5.1 会写 BOM，导致 Taro 读取 package.json 时 JSON.parse 失败（`Unexpected token '﻿'`）。所有文件一律用 Node 或 write 工具写。
10. **Taro 的编译错误默认不可见**：webpackbar 的 fancy reporter 会清屏，Taro 只在 `config.logger.stats === true` 时打印详情。已改用 `logger.quiet: true`（关掉清屏）配合 matcha 带回 stdout 的错误尾部。
11. `pnpm install` 在 CI 环境下默认 `--frozen-lockfile`，改依赖后要加 `--no-frozen-lockfile`。
12. 磁盘约束：F 盘约剩 3GB，taro（webpack 系）与 tauri（Rust）依赖是主要占用方。

## 15. 迁移路径

1. **mocha 自身**先当试验田，建 5 端最小骨架（core 一个页面即可）。
2. 挑一个真实项目做首个迁移：优先 **GC8 ApipSearch**（结构最简单，验证成本低），其次 **图片工具箱**（门禁资产最全）。
3. **茶柒抠图**（配置重复最严重，收益最大）。
4. **比特营地**（已有 pnpm workspace，主要删重复脚本）。

迁移判据：`matcha build` 与旧脚本产出的 `dist` 逐文件对比（哈希一致或差异可解释），再删旧脚本。

## 16. 待确认

- [ ] 包名与 CLI 名是否就用 `@moruteaven/matcha-build` / `matcha`。
- [ ] ZTools 的插件清单规范与能力 API（矩阵里两格「待确认」）。
- [ ] 首期是否允许「空骨架」只跑通构建、不含真实业务页面。
- [ ] `size-budget` 的初始阈值（先给默认值，跑一轮后按实际调）。
