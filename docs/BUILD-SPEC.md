# 构建统一规范（Build Spec）

> 版本 v1 · 制定日期 2026-11-10 · 适用于所有使用 Matcha Build 构建的项目
> 实现载体：`@moruteaven/matcha-build`（本仓库 `packages/matcha`），配置唯一真相源 `build.config.ts`

---

## 一、一句话原则

**仓库里只有三类东西有权存在：源码、构建器、依赖清单；产物永远可丢弃重建，依赖永远不入库。**

任何"既不是源码、又没法从依赖清单重建"的文件，都必须走 §3.3 的登记流程，否则不得入库。

---

## 二、目录职责

| 目录 | 放什么 | 进 git | 可随时删除 | 谁能写 |
| --- | --- | --- | --- | --- |
| `core/` | 跨端共享的业务与 UI 源码（TS/TSX） | ✅ | ❌ | 人 |
| `core/src/ui/primitives/` | 跨端基础组件（Box/Text/Button…），各端注入实现 | ✅ | ❌ | 人 |
| `clients/<platform>/` | 端适配层：入口、平台清单、preload | ✅ | ❌ | 人 |
| `packages/<tool>/` | 自研构建器/工具包（可发 npm） | ✅ | ❌ | 人 |
| `tools/vendor/<name>/` | **非 npm 的第三方脚本/二进制**（见 §3.3） | ✅（须登记） | ❌ | 人，且必须登记 |
| `build.config.ts` | 构建唯一配置 | ✅ | ❌ | 人 |
| `node_modules/` | npm 依赖实体（pnpm 硬链接到 store） | ❌ | ✅ | 包管理器 |
| `dist/` | 构建产物 | ❌ | ✅ | 构建器 |
| `.pnpm-store/` | pnpm 内容寻址仓库（全机共享） | ❌ | ⚠️ 删了需重装 | 包管理器 |

**铁律**：`dist/` 与 `node_modules/` 必须同时在 `.gitignore` 里。任何一次 `git status` 出现这两个目录下的未跟踪文件，说明规则被破坏。

### 2.1 core 与 clients 的内部排列

**`core/` —— 共享层，唯一真相源**：

```
core/
├─ package.json        # @moruteaven/mocha-core，exports 直指 src（源码直引，不预编译）
├─ tsconfig.json
├─ assets/             # 跨端共享静态资产（logo 等，构建时按 assets 清单复制）
└─ src/
   ├─ index.ts         # 唯一出口（barrel）+ 构建期全局变量声明（declare global）
   ├─ domain/          # 纯业务逻辑（L1：零渲染、零平台依赖）
   ├─ ui/              # 跨端组件（只许 L2，见 §3.5；禁止 Web 原生标签）
   │  └─ primitives/   # UI 契约：contract.ts（类型）/ host.ts（装配）/ index.ts（语义组件），
   │                   #   实现由端注入——DOM 版在 @moruteaven/mocha-ui-dom，taro 版在端 src/ui/
   ├─ platform/        # 平台契约：只有 interface/type，实现一律在各端 adapter
   ├─ hooks/           # 跨端 hooks（按需创建）
   ├─ services/        # 外部服务对接（按需创建）
   └─ types/           # 共享类型（按需创建）
```

- 端上只允许 `import ... from '@moruteaven/mocha-core'`（走 barrel）；**禁止** `@moruteaven/mocha-core/domain/greeting` 这类深层导入——barrel 之外的路径不保证稳定。
- `src/` 下目录按需创建，但新目录必须先在本文档登记职责。
- `assets/` 只放**跨端共享且被多端引用**的资产（路径相对仓库根写在 `build.config.ts` 的 `assets` 里）；端独有资产放端目录。

**`clients/<platform>/` —— 端适配层（目录名小写），三种形态按 runner 区分**：

vite 系（web / utools / ztools）：

```
clients/<platform>/
├─ package.json
├─ index.html          # vite 入口模板（放端根）
├─ src/
│  ├─ main.tsx         # 入口（vite 约定名）
│  ├─ adapter.ts       # PlatformAdapter 实现——每端必有
│  └─ ...              # 端专属页面/组件（允许用 L3 库）
└─ [平台清单]           # utools/ztools：plugin.json + preload.js（端根，构建时复制进产物）
```

taro：

```
clients/taro/
├─ package.json / tsconfig.json / babel.config.cjs
├─ config/             # taro 构建配置（index/dev/prod.ts，框架约定位置）
├─ project.<平台>.json  # 各小程序平台项目配置模板（project.config.json=微信、project.tt.json=抖音）
└─ src/
   ├─ app.tsx + app.config.ts   # taro 入口（框架约定名）
   ├─ index.html       # h5 模板（taro 约定放 src/）
   ├─ adapter.ts       # PlatformAdapter 实现
   └─ pages/<page>/    # 页面（页面配置与页面同目录）
```

tauri：

```
clients/tauri/
├─ package.json / index.html
├─ src/
│  ├─ main.tsx
│  └─ adapter.ts
└─ src-tauri/          # Rust 侧，结构由 Cargo/tauri 约定决定，不套用本规范
```

通用规则：

1. **入口文件名随框架约定**（vite→`main.tsx`、taro→`app.tsx`），不强求跨端统一；模板文件位置同理（vite 的 `index.html` 在端根，taro 的在 `src/`）。
2. **`adapter.ts` 每端必有**，是唯一允许 import 平台 SDK / 平台 API 的文件；core 与其余 src 文件不得触碰平台 API。平台差异统一走 `PlatformAdapter` 接口，不在业务代码里 `if (平台 === ...)`。
3. **"直接复制"的文件放端根，"参与编译"的代码进 `src/`**：平台清单（`plugin.json`）、`preload.js`、项目配置模板都在端根；所有 `.ts`/`.tsx` 都在 `src/`。
4. 端目录内**禁止**出现构建脚本（`vite.config.ts`、`build.sh` 等）——构建逻辑只允许在 matcha 与框架约定的 `config/`（taro）里。
5. 端专属页面允许用 L3（Web-only）库，但 **taro 的 `src/pages` 只许 L2**（§3.5）。

---

## 三、第三方代码的四个位置（本规范的核心）

第三人写的代码只有四种合法来源，**每种只有一个合法存放位置**：

### 3.1 npm 依赖 → `node_modules/`（由 pnpm 管理，不入库）

- 构建工具（vite / taro / tauri CLI / webpack / babel）一律声明为 `devDependencies`。
- 运行期依赖才进 `dependencies`。
- 版本必须在 `package.json` 里声明，**禁止 `postinstall` 联网下载可执行文件**（会绕过 lockfile，导致不可复现）。平台专用二进制用官方提供的 optional 平台包（如 `@swc/core`、`esbuild`、`@tarojs/binding`）。
- **禁止全局安装**（`npm i -g`）：全局版本不进 lockfile，会导致"我这能构建、你那不能"。
- 紧急修复上游 bug 时用 `pnpm patch`，补丁存 `patches/`，并在 PR 描述里写明"补什么、为什么、上游 issue 链接"。

存放实例（本仓库实测）：

```
node_modules/                    361 MB（硬链接，物理只占 store 一份）
node_modules/.bin/matcha|vite|tsc     命令行入口（pnpm 生成，跨平台 .CMD/.ps1）
node_modules/.pnpm/<pkg>@<ver>/  真实包体（含 peer 组合哈希）
packages/matcha/node_modules/    该包的私有依赖（cac/jiti/zod/...）
F:\.pnpm-store\v11               pnpm 内容寻址仓库（真身在这里）
```

**为什么不把工具源码抄进仓库**：抄进来就没有 lockfile、没有版本审计、没有安全更新，且体积会进 git 历史。pnpm 的硬链接已经保证多项目共享同一份物理文件。

### 3.2 自研构建逻辑 → `packages/<tool>/`（入库，可发 npm）

- 我们自己的构建器是**源码**，不是第三方脚本，所以入库。
- 单包发布：`packages/matcha` → `@moruteaven/matcha-build`，CLI 命令 `matcha`。
- 各项目通过 `devDependencies: { "@moruteaven/matcha-build": "workspace:*" }`（同仓）或版本号（跨仓）引用。
- **禁止**把 matcha 的代码复制到各项目里改成 `scripts/build.mjs`。

### 3.3 非 npm 的第三方脚本/二进制 → `tools/vendor/<name>/`（入库，**必须登记**）

适用于：平台方只提供压缩包/裸二进制的工具（uTools 开发者工具、ZTools 打包器、特定签名工具、官方提供的 shell 脚本等）。

规则：

1. 目录结构固定：
   ```
   tools/vendor/<name>/
   ├─ VENDOR.json      # 必填，登记表
   └─ <原始文件...>
   ```
2. `VENDOR.json` 必填字段：
   ```json
   {
     "name": "工具名",
     "version": "1.2.3",
     "source": "https://官方下载页/仓库地址",
     "license": "MIT",
     "sha256": "下载文件的校验和",
     "why": "为什么必须 vendoring（不能走 npm 的原因）",
     "update": "升级时怎么做（命令或步骤）"
   }
   ```
3. **许可证必须是 MIT / Apache-2.0 / BSD 等非传染性协议且允许商用**。GPL/AGPL 一律不得入库分发。
4. 二进制超过 10 MB 时不得入库，改为写 `tools/vendor/<name>/FETCH.md` 说明获取方式，并把它加进项目的环境准备文档。
5. 没有 `VENDOR.json` 的 `tools/vendor/` 内容视为**违规**，构建门禁应报错。

> 现状：本仓库 `tools/vendor/` 尚不存在（五个端都不需要裸二进制）。该目录在首次需要时创建，同时启用 §8 的 `vendor-registry` 门禁。

### 3.4 平台开发者工具（不进仓库、不 vendoring）

微信开发者工具、uTools 客户端等**运行时/调试用**工具，属于开发者本机环境：

- 只写进 `docs/` 的"环境准备"章节，写明版本要求与下载地址。
- 不检测、不自动下载、不要求进 git。
- 构建产物必须能在**没有**这些工具的情况下产出（产物是标准格式）。

### 3.5 第三方 UI 组件库（分级准入，容易翻车的地方）

**先看实测事实**：把 core 里的 `<main>/<h1>/<p>/<button>` 直接给 taro 端构建，**编译不报错**，产物 `index.js` 里是 `jsxs("main", {...})`、`jsx("h1", ...)`、`jsx("p", ...)`、`jsx("button", ...)`——Web 标签原样进了小程序包，而 `view`/`text` 出现 **0 次**。小程序不认识这些标签，运行时才暴露问题。

组件库是同一问题的放大版，所以必须先分级再准入：

| 级别 | 判据 | 典型例子 | 允许进入 |
| --- | --- | --- | --- |
| **L1 纯逻辑** | 不渲染、不碰 `document`/`window` | dayjs、zod、clsx、lodash-es | `core/src/domain` · **五端通用** |
| **L2 跨端渲染** | 支持小程序，或只输出跨端基础标签 | `@tarojs/components`、NutUI-React-Taro、taro-ui、自研 primitives | `core/src/ui` · **五端通用** |
| **L3 Web-only** | 依赖 DOM / React-DOM，输出 `div`/`span` 等 | antd、`@radix-ui/*`、MUI、framer-motion 的 DOM 部分 | **仅** `clients/web\|utools\|ztools\|tauri` 的端专属页面，**禁止进 core** |

判定为 L3 的三条（任一命中即 L3）：

1. 源码里 `import 'react-dom'` 或直接访问 `document` / `window` / `HTMLElement`
2. 渲染结果中出现 Web 原生标签
3. README 明确只支持浏览器

`core/src/ui` 的硬约束：

- **禁止**原生 Web 标签（`div`/`span`/`p`/`h1`~`h6`/`button`/`input`/`ul`/`li`/`a`/`img`…）。
- **必须**通过 `core/src/ui/primitives/` 提供的跨端基础组件（`Box`/`Stack`/`Text`/`Button`/`Icon`）排版，各端在 `clients/<target>/src/ui/` 注入实现。
- **禁止** `import 'react-dom'` 或任何 `react-dom/*` 子路径。
- 需要平台差异时走 `PlatformAdapter` 接口，不在 UI 里 `if (平台 === ...)`。

样式与图标：

- 优先选**自带 Taro 适配**的 L2 库；只支持 Web 的库即使功能更好也不得进 core。
- CSS 变量可用，但小程序没有 `:root`，用 `page`/根 `view` 承载变量。
- **SVG 图标在小程序不可用**：图标统一走 iconfont 或 data-URI `<Image>`，不用 emoji（呼应前端规范）。

组件库的存放与打包（与 §3.1 一致）：

- 一律 npm 依赖 → `node_modules/`，**禁止**把组件库源码 vendoring 进仓库。
- 构建期 tree-shake 后**内联进各端产物**，产物里不保留组件库的运行时引用（`no-core-leak` 同类检查）。
- 组件库也参与 peer 解析：React 19 会让依赖 `findDOMNode` 的库失效（Taro 4.3 h5 的 `findDOMNode` 警告即此类），升级 React 前必须核对该库的兼容性。

**复杂组件的轮子来源（2026-11 调研结论，避免重复造轮子）**：

- 基础原语（Stack/Text/Button/Box）保持 primitives 自研：全部转发逻辑约 200 行，引入任何组件库都比它重；机制层无活的完整开源实现（Remax 已于 2024-03 归档、Rax 停滞、其余为整套设计系统）。
- 复杂组件**按端分支选轮子**（2026-11 核实：NutUI 官方定位是「移动端组件库」，对桌面端无针对性优化——能渲染但视觉/交互全是移动端设计）：
  - **移动分支**（taro：weapp / tt / h5）：首选 NutUI-React 双包（京东官方，MIT，活跃维护：`@nutui/nutui-react` + `@nutui/nutui-react-taro`，同一 API），在 taro 端引入并可在 primitives host 上包装。
  - **桌面分支**（web / uTools / ZTools / tauri）：走 L3（Web-only）桌面库（antd / radix 等），放各端 `clients/<端>/`，不进 core。
  - 跨分支共用的页面骨架仍只走 primitives（L2，五端通用）——复杂交互组件本就不要求五端共享。
- 备选观察：BifrostUI（阿里"一码多端"，MIT）尚处 beta、生态小，暂不作为依赖基石。
- 除非轮子停止维护，禁止自研弹窗/日历/下拉这类复杂组件。

---

## 四、产物契约（构建后到底长什么样）

产物根目录：`dist/<Platform>/`，平台名用**分发时对外显示的写法**（`uTools`、`ZTools`），源码目录用**小写**（`clients/utools`）。这条区分是刻意的：源码目录是代码标识，产物目录是分发标识。

| Target | 产物目录 | 必须存在的文件 | 形态 | 怎么用 |
| --- | --- | --- | --- | --- |
| web | `dist/web/` | `index.html` + `assets/*.js` | 静态站点 | 丢任意静态服务器 / CDN |
| uTools | `dist/uTools/` | `plugin.json` `preload.js` `index.html` `logo.png` `assets/*.js` `package.json` | uTools 插件包 | 整个目录打包即插件 |
| ZTools | `dist/ZTools/` | 同上 | ZTools 插件包 | 同上 |
| taro | `dist/taro/weapp/` | `app.json` `app.js` `app.wxss` `project.config.json` `pages/**` | 微信小程序代码包 | 微信开发者工具「导入项目」选此目录 |
| taro | `dist/taro/tt/` | `app.json` `app.js` `project.config.json` `pages/**` `*.ttml` `*.sjs` | 抖音小程序代码包 | 抖音开发者工具「导入项目」选此目录 |
| taro | `dist/taro/h5/` | `index.html` + `js/*.js` | 静态站点 | 同 web |
| tauri | `dist/tauri/desktop/` | `index.html` + `assets/*.js` | 前端资源 | 由 Tauri 打进安装包 |

**多平台 runner 的产物层级规则**：一个 target 内含多个平台时，产物按 `dist/<target>/<platform>/` 分第二层目录（taro 的 `weapp`/`tt`/`h5`）。平台列表写在 `build.config.ts` 该 target 的 `platforms` 里，加平台 = 加一个字符串。**不允许**把多个平台产物混在同一层，也不允许把平台名写进文件名（`weapp.app.js` 这种）。

**预建层级原则**：runner 设计上支持多平台的（tauri 有桌面/移动之分），**即使当前只有一个平台也必须提前建第二层**——tauri 现在就落 `dist/tauri/desktop/`，将来接 iOS/Android 时产物落 `dist/tauri/<mobile>/`，结构零迁移。判断标准：runner 的能力是平台族（taro、tauri）还是单一平台（vite 系的 web/uTools/ZTools）。平台族即使单平台也建层，单一平台不建。

**平台项目配置模板**：各小程序平台的项目配置模板放在 `clients/taro/project.<平台>.json`（`project.config.json`=微信、`project.tt.json`=抖音），由 Taro 构建时复制进产物目录并按该平台工具认的名字落盘。模板里的 `appid` 是平台分配的应用 ID，不写死业务信息。

产物必须自包含：**不得**引用 `node_modules`、不得引用 `../../core`、不得依赖构建机上的任何路径。

---

## 五、构建后的代码是什么效果（实测证据）

原始代码是 TypeScript + JSX + 跨包 import；产物是**目标平台能直接执行的东西**。四件事在构建期完成：

| 发生什么 | 实测结果 |
| --- | --- |
| TS/JSX 全部编译掉 | 产物 `.js` 里搜 `export type {` / `interface ` → **0 处** |
| `@moruteaven/mocha-core` 被打包内联 | 全部产物搜 `@moruteaven/mocha-core` → **0 处残留** |
| 构建期常量静态替换 | 产物里出现 `"版本 ","0.1.0-dev.1"," 路 平台 ","web"` —— `__APP_VERSION__` / `__PLATFORM__` 已变成字面量 |
| 代码分割 + 压缩 + 内容哈希 | `assets/index-CKejpZps.js` 224.75 kB / gzip 70.21 kB |
| 语义组件跨端翻译（primitives） | App（Stack/Text/Button）渲染进微信小程序后，产物搜 `"main"`/`"h1"`/`"button"` → **0 处**；`flexDirection`（taro 版实现）在 app.js 就位 |

所以：

- **web**：`dist/web` 里的两个文件就是一个完整网站，`__APP_VERSION__` 已经写死成 `0.1.0-dev.1`，运行时不再需要任何构建期信息。
- **uTools / ZTools**：`dist/uTools` 整个目录就是插件本体。`plugin.json` 里的 `main`/`logo`/`preload` 三个相对路径都指向同目录下真实存在的文件（门禁 `manifest-integrity` 会逐个校验），`package.json` 被强制写成 `{"type":"commonjs"}` 以适配 uTools 的 CJS 预加载脚本。两端的清单字段名不通用：uTools 用 `pluginName`，ZTools 用 `name`（唯一标识）+ `title`（显示名），后者是插件中心的必填字段，由 `manifest.fields` 声明并校验。
- **taro weapp**：`dist/taro/weapp` 是标准小程序代码包，`app.json` 声明页面路由，`pages/index/index.wxml` 是编译出来的模板（不是 JSX）。微信开发者工具导入该目录即可预览。
- **taro h5**：`index.html` 里注入了 rem 适配脚本（`documentElement.style.fontSize` 按 750 设计稿换算），这是 Taro 的移动端适配逻辑，不需要我们手写。
- **tauri**：`dist/tauri/desktop` 是前端资源，最终由 Tauri 与 Rust 二进制合成安装包（当前 `frontendDist` 指向它）。

### 5.1 组件在产物中的形态（产物里没有"组件目录"这个概念）

**源码里组件住三个地方**：

| 组件 | 存放位置 | 说明 |
| --- | --- | --- |
| 自己写的跨端组件 | `core/src/ui/` | 五端共享，受 §3.5 约束 |
| 自己写的端专属组件 | `clients/<platform>/src/` | 只该端可见 |
| 第三方组件库 | **不占仓库目录**：`package.json` 声明版本，实体在 `node_modules/` | 禁止建 `components/` 目录手工存放第三方组件——那是失去版本管理的 vendoring |

**产物里组件不是被"复制"，而是被"编译合并"**：

- JS 组件（第三方库与自研组件一样）→ 编译、tree-shake 后**合并进产物 JS**。产物里不存在"组件目录"，组件就是普通 JS 函数，与业务代码混在一起或按 chunk 分文件。
- 静态资产（图片/字体/平台清单/wxml 模板）→ **复制**进产物目录，引用完整性由 `manifest-integrity` 门禁校验。

**两种可选形态，由构建配置决定，与目录结构无关**（本仓库两种形态同时存在，均为实测）：

| 形态 | 谁在用 | 产物长什么样 |
| --- | --- | --- |
| 全内联 | web / uTools / ZTools / tauri（vite 默认） | 1 个 `assets/index-xxx.js`（实测 219.5 KB），React、组件库、业务代码全在里面 |
| vendor 分包 | taro/weapp（Taro 默认 splitChunks） | `vendors.js`(16.2 KB 第三方) + `taro.js`(138.5 KB 运行时) + `app.js`(93.9 KB 业务) + `pages/index/index.js`(页面)，各自带 `.LICENSE.txt` |

分包的收益是**缓存友好**：业务改动不触碰 vendor chunk 的内容哈希，用户增量下载。什么时候值得拆：第三方代码 gzip 后超过预算阈值（建议 300 KB 起评），或存在多入口共享时，才在 matcha 的 runner 配置里开 `manualChunks`；早于这个阈值不要拆——文件数多、请求数多，部署反而变复杂。

---

## 六、命名规范

| 对象 | 规则 | 例 |
| --- | --- | --- |
| 源码目录 | 小写，无分隔 | `clients/utools` `clients/ztools` |
| 产物目录 | 平台对外写法 | `dist/uTools` `dist/ZTools` |
| target 标识（`build.config.ts` 的 key） | 小写，与源码目录一致 | `utools` `ztools` `taro` `tauri` `web` |
| npm 包 | `@moruteaven/<kebab>` | `@moruteaven/matcha-build` |
| CLI 命令 | 包名末段 | `matcha` |
| 共享包别名 | `@moruteaven/mocha-core`（项目名 + core） | — |

**禁止**：同一个概念出现两种写法（`uTools` 作为 target key 或目录名一律小写，只有产物目录和对外文案用 `uTools`）。

---

## 七、版本与元数据

- **版本唯一来源**：根 `package.json` 的 `version`。任何端不得自己写死版本号。
- 版本会在构建期注入为 `__APP_VERSION__`，并写进 `dist/build-manifest.json`。
- `dist/build-manifest.json` 是构建的**唯一真相**，必须包含：`version` `env` `builtAt` `durationMs` `git.commit` `git.dirty`、每个 target 的 `files/bytes/hash`、每条门禁的 `ok/detail`、`skipped`、`failed`。
- 平台清单里的版本（如 `plugin.json` 的 `version`）由构建器从根 `package.json` 同步写入，**不手写**。

### 7.0 npm 包发版策略（2026-12-11 定）

> 本节约束的是发布到 npm 的五个包，不是应用端清单（`plugin.json` 仍按上一节从根版本同步，二者互不干扰）。

- **四个端插件包各自一个 GitHub 仓库、独立编号、独立发版**：`@moruteaven/matcha-build-plugin-taro` / `@moruteaven/matcha-build-plugin-tauri` / `@moruteaven/matcha-build-plugin-utools` / `@moruteaven/matcha-build-plugin-ztools` 分别维护独立源码仓库、版本号、更新记录与发布流水线，不随内核 `@moruteaven/matcha-build` 同步发版。
- **无实质更新不跟发**：插件包在本轮没有实质性变更时，禁止跟随内核一并增量发布。
- 内核 `@moruteaven/matcha-build` 的发版只要求与其 peer 承诺（各插件 `peerDependencies: ^1.0.0`）保持兼容区间即可。
- **npm 与对应 GitHub 发行版同步发布**：每个包只在自己的 GitHub 仓库发行。本轮正式版一旦公开发布，npm 包与该仓库的 GitHub Release 必须同步发布、使用同一个正式版本号；GitHub Release 是该正式版本的公开交付入口。插件包独立发版规则不变，只有实际发布的包才进入对应发布集合。
- 正式版号命名权归维护者（见 §6 与 CHANGELOG 生命周期）。

### 7.1 更新日志按端裁剪

- 源是根 `CHANGELOG.md`（单一真相源）；条目行开头可带端标签：`- [web] …`、`- [web,taro] …`（分隔符支持中英文逗号、顿号）。
- 标签规则：`[全端]` 或**不带标签 = 全端可见**（老格式零迁移）；`[<target id>]` = 仅该端可见；未知端名构建**直接报错**（防拼错静默丢失）。
- 产物：每个端构建后自动生成 `dist/<target>/changelog.json`——只含该端可见条目（端标签已裁剪）、日期独立成字段：
  `{ versions: [{ version, date, items: [{ kind?, date?, text }] }] }`。
  `kind` = 条目分类（源方括号里的分类关键字）：`added` / `fixed` / `improved` / `adjusted` / `removed`，每条至多一个、可选；
  渲染端按 `kind` groupBy 即得分组视图。产物**不带** Markdown 版本——给人读的版本就是仓库根 `CHANGELOG.md` 本身。
- json 的加载方式按端选择：DOM 四端 `fetch('changelog.json')`；taro（weapp 不能运行时读包内文件）构建期 `import changelog from '…/changelog.json'`（webpack 原生支持）。
- 端级关闭：target 配 `changelog: false`（对包体积敏感的端，如 weapp）。
- 这是全端通用的产物内容（非端专属知识），由内核默认步骤生成——与 manifest（插件按需调用）不同。
- 完整的格式与生命周期定义在根 `CHANGELOG.md` 顶部的规则块（格式、内容准则、dev→正式的版本生命周期），本节只定裁剪机制；两处冲突时以 `CHANGELOG.md` 顶部为准并同步修订。
- `git.dirty: true` 表示产物来自未提交的工作树，这种产物不得用于正式分发。

---

## 八、门禁（构建必过，失败即失败）

| 门禁 | 拦什么 | 现状 |
| --- | --- | --- |
| `manifest-integrity` | 平台清单引用的文件不存在（logo/preload/main 断链），或 `manifest.fields` 声明的必填字段缺失（如 ZTools 的 `name`/`title`） | ✅ 已实现 |
| `no-core-leak` | 产物里残留 `@moruteaven/mocha-core` 源码引用或路径 | ✅ 已实现 |
| `env-leak` | 敏感环境变量值被打进产物 | ✅ 已实现 |
| `bom` | 产物文本文件带 BOM（会让小程序/JSON 解析崩） | ✅ 已实现 |
| `vendor-registry` | `tools/vendor/` 下有未登记或超限的文件 | ⬜ 待实现（§3.3 配套） |
| `shared-ui-cross-platform` | `core/src/ui` 里出现 Web 原生标签（小写 JSX 标签）或 `import react-dom`（见 §3.5） | ✅ 已实现 |
| `size-budget` | 单端产物超过预算 | ⬜ 待实现 |
| `no-node-modules-ref` | 产物里出现 `node_modules` 路径 | ⬜ 待实现（合并进 `no-core-leak`） |

门禁在 `build.config.ts` 的 `gates` 里统一开关，**默认全开**。跳过门禁必须在 PR 里写明理由。

### 8.1 通用自检（selfcheck）

面向**下游开发者**的发布前自检：`matcha selfcheck`（或 SDK `import { selfcheck } from '@moruteaven/matcha-build'`）。检查四类，全部可配置、可插拔：

| 分类 | 检查 |
| --- | --- |
| `config-env` | 配置加载、Node/pnpm/vite/各端 preflight、磁盘、项目自定义命令 |
| `artifacts` | 各端产物非空、门禁全绿、build-manifest 无失败/无未声明跳过、changelog.json |
| `release` | 版本格式（正则可配）、manifest 版本/env、平台清单版本、变更记录、git 干净（后两项默认关闭，由项目声明） |
| `runtime` | 产物 JS 语法有效 + DOM stub 求值、入口引用、清单引用、存储冒烟（默认关） |
| `external` | 各端自带检查工具，命令由项目配置注入（如 uTools selfcheck skill），框架统一编排汇总 |

- 配置写在 `build.config.ts` 的 `selfcheck` 段；零配置也能跑（只跑通用默认项），mocha 专属规则（CHANGELOG 日期、git 干净）默认关闭。
- CLI：`matcha selfcheck [--json] [--strict] [--allow-skip <target>...] [--category <name>...] [--target <id>...]`；`release-check` 保留为兼容别名。
- 退出码：0 通过 / 1 检查失败 / 2 配置错误 / 3 产物门禁失败 / 4 外部工具失败。报告写 `dist/selfcheck.json`。
- 完整策划与配置示例见 `docs/SELFCHECK.md`（旧 `docs/RELEASE-CHECK.md` 为历史第一版）。

> 注意：平台清单版本（如 `plugin.json` 的 `version`）仍必须由构建器从根版本同步写入，禁止手写——`release.plugin-version` 检查器会暴露漂移。

---

## 九、新增一个端的标准动作

1. 建 `clients/<platform>/`（小写），放平台入口 + 平台清单（如有）。
2. 在 `build.config.ts` 的 `targets` 里加一个 key：`dir`、`outDir`、`runner`、`port`（dev）、`manifest`（如有）。
3. 跑 `matcha build <platform>`，确认产物落在 `dist/<Platform>/` 且满足 §4 的必须文件。
4. `matcha verify` 必须退出码 0。
5. 更新 CHANGELOG（用户可见的端支持变化）。
6. **禁止**：为单个端在 `clients/<platform>/` 里放 `vite.config.ts`、`copy-assets.mjs`、`build.sh` 等构建脚本——构建逻辑只允许在 `packages/matcha` 里扩展（加 runner）。

---

## 十、禁止清单（一条否决）

1. ❌ 把第三方工具源码复制进仓库（除 §3.3 登记过的裸二进制）。
2. ❌ `npm i -g` 任何构建工具。
3. ❌ `postinstall` 联网下载可执行文件。
4. ❌ 在源码里硬编码 `node_modules/...` 路径。
5. ❌ 手写产物里的版本号 / 手写平台清单里的 version。
6. ❌ 各端自带构建脚本（`vite.config.ts`、`webpack.config.js`、`build.sh`）。
7. ❌ 产物依赖构建机的绝对路径。
8. ❌ 把 `dist/` 或 `node_modules/` 提交进 git。
9. ❌ 用 GPL/AGPL 的第三方代码做分发产物。
10. ❌ 跳过门禁且不写理由。
11. ❌ 在 `core/src/ui` 里写 Web 原生标签（实测会原样进小程序包，编译期不报错）。
12. ❌ 让 L3（Web-only）组件库进入 `core`（见 §3.5）。

---

## 十一、与现有文档的关系

- `docs/MATCHA-BUILD.md`：设计与实施说明（为什么这么做、踩了什么坑）。
- 本文档：**规范**（必须怎么做、什么算违规）。
- 两者冲突时以本文档为准，并同步修订另一份。

---

## 十二、插件化与生态扩展

**职责宪法：matcha-build 只管「端产物契约的执行与校验」，不管应用层的一切自由。** 编排、产物结构、清单完整性、门禁归构建器；代码里写什么、长什么样、用什么组件库、视觉什么风格、项目之间是否统一观感——全部是应用层的决定。风格差异化（各项目各写 primitives 实现与 token）与家族化（抽共享 ui-dom/token 包，如 `@moruteaven/mocha-ui-dom`）由各项目自行选择，构建器两个方向都不介入。

### 12.1 边界：什么进内核，什么做插件

| 归属 | 内容 | 判据 |
| --- | --- | --- |
| 内核 `@moruteaven/matcha-build` | CLI / 配置 schema / 生命周期 / 门禁引擎 / **vite runner（官方唯一内置）** / static runner / 插件注册表 / **清单与资产通用能力**（`applyManifest`、`applyAssets`，导出给插件调用，内核不再自动执行） | 与具体平台无关的编排能力 |
| 插件 `@moruteaven/matcha-build-plugin-<id>` | 官方：`taro`（微信/抖音/H5）、`tauri`（桌面）、`utools`、`ztools`；第三方可扩展 Electron、Capacitor、其它小程序平台 | 端专属知识或宿主清单惯例 |
| 宿主类插件的统一模式 | `getRunner('vite').build()` 出前端 → `applyAssets()` 让 logo 等就位 → `applyManifest()` 拷清单/生成 package.json/校验引用 | uTools/ZTools 都遵循这一模式；新增同类平台只需复制这个 40 行插件 |

### 12.2 插件协议

```ts
export interface RunnerPlugin {
  id: string;                                                     // 与 target.runner 对应
  preflight?(target: ResolvedTarget, ctx: BuildContext): Promise<unknown>;  // 缺依赖时给出可操作错误
  build(target: ResolvedTarget, ctx: BuildContext): Promise<BuildResult>;   // 产物写进 target.outDirAbs
  dev?(target: ResolvedTarget, ctx: BuildContext): Promise<void>;
}
```

- 注册方式：`build.config.ts` 的 `plugins: [taroPlugin, tauriPlugin]`；`loadConfig` 时统一注册（所有命令共享）。
- 未注册的 runner 报错必须带解法：`未知 runner：taro（内置：vite / static）。如需 taro，请安装 @moruteaven/matcha-build-plugin-taro 并在 build.config.ts 的 plugins 里注册`。
- 内置 runner（`vite` / `static`）**不可被插件覆盖**；同名插件重复注册视为更新（配置热重载场景）。

### 12.3 写一个第三方插件

1. 建包（如 `@yourscope/matcha-build-plugin-<id>`），`peerDependencies` 声明 `@moruteaven/matcha-build` 兼容范围。
2. 从 `@moruteaven/matcha-build` 取 `defineRunnerPlugin` / `getRunner`；从 `@moruteaven/matcha-build/utils` 取 `log`、文件系统工具。
3. 只允许 import 内核的 `.` 与 `./utils` 两个出口——**禁止**引用内核内部文件（不保证稳定）。
4. 构建产物必须写进 `target.outDirAbs`，并且自包含（§4 产物契约同样适用）。
5. 在项目的 `build.config.ts` 里注册。
6. 宿主类插件（有平台清单文件的，如 uTools/ZTools）复用内核导出的能力：
   `getRunner('vite').build()` → `applyAssets()` → `applyManifest()`，不要自己重写拷贝/校验逻辑。

### 12.4 发版解耦与"官方只支持 web"的落地

插件升级（Taro 版本适配、Tauri 工具链变化）只发插件包，内核不动；内核发版只关心通用能力。官方定位为：**内核只内置 web（vite）**，其余端一律以插件形式接入——官方维护的插件也是插件，这样内核的稳定性不被端工具链的变动拖累。
