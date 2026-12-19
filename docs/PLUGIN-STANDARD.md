# matcha-build 插件标准（Plugin Standard）

> 状态：设计方案（RFC）· 制定日期 2026-12-03 · 适用于本仓库及所有采用 `matcha-build` + `mocha-core` 的项目
>
> 本文是插件体系的**单一真相源**：想新增一个端、新增一种能力，按本文对号入座即可。
> 实现细节以代码为准；两者冲突时同步修订本文。
>
> 关联文档：[BUILD-SPEC.md](./BUILD-SPEC.md)（构建产物契约与门禁）· [MATCHA-BUILD.md](./MATCHA-BUILD.md)（构建器实现说明）

---

## 术语约定：matcha-build / matcha-build core / dist

用户口径（2026-12-03）：

- **matcha-build**：构建器**项目名**，npm 包为 `@moruteaven/matcha-build`，对应仓库内 `packages/matcha/`。
- **matcha-build core**：matcha-build 项目的**格式（契约 / 标准）文件夹**，放插件格式、接口契约与标准定义；与 `dist/` 同级。当前契约实体在 `packages/matcha/src/index.d.ts`，目标目录形态为 `packages/matcha/core/`（尚未落盘，属规划）。
- **dist**：matcha-build 项目的构建产物目录，与 core 同级。

> ⚠️ 必须与应用项目的同名目录区分：本仓库根是应用项目 `mocha`，它也有 `core/`（`@moruteaven/mocha-core`，共享业务与 UI）和 `dist/`（应用产物）。两者层级不同：
>
> ```
> mocha/                       ← 应用项目（根 package.json name = mocha）
> ├─ core/                     ← 应用共享层（业务 / UI）
> ├─ clients/                  ← 五个端适配层
> ├─ packages/matcha/          ← matcha-build 项目（构建器）
> │  ├─ core/                  ← matcha-build core：格式 / 契约（目标形态）
> │  └─ dist/                  ← matcha-build 产物（目标形态）
> └─ dist/                     ← 应用产物
> ```
>
> 本文出现"契约定义在 core / matcha-build core"，指 **matcha-build 的格式层**（只放构建期契约，如 `RunnerPlugin`）；出现"应用 `core/`"或单独"`core` 业务代码"，指 `mocha` 的共享业务/UI 层（放运行时能力契约，如 `CapabilityRegistry`）。两者不混用。

---

## 〇、一句话原则

**一切跨端差异都收敛成「契约 + 注册」：契约定义能做什么，注册决定谁来做；业务代码只认契约，不认平台。**

由此推出三条铁律：

1. 应用 `core/`（业务/UI 层）里不出现平台名判断（`if (platform === 'tauri')`），不 import 任何平台 SDK。
2. 平台能力全部通过接口暴露，**能力可以缺失**——缺失时业务侧必须能降级。
3. 新增一个端 = 一个**构建插件** + 一组**能力实现**。两者可分别开发、分别发版。

---

## 一、两层插件模型（本文的总纲）

本项目的"插件"分两层，它们名字相近但职责、生命周期、消费者完全不同，**不得混为一谈**：

| 维度 | 构建端插件（Build Plugin） | 端能力插件（Capability Plugin） |
| --- | --- | --- |
| 解决什么 | 怎么把端编译成产物、产物长什么样 | 业务在端上能调用什么能力（存储/剪贴板/通知…） |
| 现有实现 | `matcha-build-plugin-taro/tauri/utools/ztools` | 无（能力 presently 写在各端 `adapter.ts`） |
| 契约 | `RunnerPlugin`（`preflight` / `build` / `dev`） | `Capability` + `CapabilityRegistry`（本文 §9 定义） |
| 消费者 | matcha 内核（构建期，Node 进程） | 应用 `core` 业务代码（运行期，端上） |
| 配置位置 | `build.config.ts` 的 `plugins` | `clients/<端>/src/adapter.ts` 的能力注册表 |
| 产物形态 | `dist/<platform>/` | 被打包进端产物 JS |
| 发布节奏 | 跟随端工具链（Taro/Tauri 版本） | 跟随能力本身，与端解耦 |

**边界约定：**

- 构建插件不许 import 能力插件，反之亦然；两者没有编译期依赖。
- 新增端时，先让构建插件能产出合法产物，再逐个补能力实现；允许"能构建但某能力暂缺"。
- 两层都用 `@moruteaven` scope、MIT 协议、非传染性依赖（呼应全局开源轮子规则）。

---

# 第一部分 · 构建端插件（Build Plugin）

> 这一部分把仓库里四个插件的**隐性约定**写成正式标准。目前代码已符合大部分条款，差异点列在 §7.1。

## 二、现状盘点

| 插件包 | 类型 | 构建方式 |
| --- | --- | --- |
| `@moruteaven/matcha-build-plugin-utools` | 宿主包装型 | `getRunner('vite').build()` → `applyAssets()` → `applyManifest()` |
| `@moruteaven/matcha-build-plugin-ztools` | 宿主包装型 | 同上（与 utools 仅 id / 清单字段不同） |
| `@moruteaven/matcha-build-plugin-taro` | 外部 CLI 型 | `execa` 调 `@tarojs/cli build --type <platform>`，按平台分目录搬运产物 |
| `@moruteaven/matcha-build-plugin-tauri` | 外部 CLI 型 | `getRunner('vite').build()` 出前端 → `execa` 调 `@tauri-apps/cli build` 出安装包 |

内核只内置 `vite` / `static` 两个 runner；其余端一律以插件形式接入（BUILD-SPEC §12.4）。

## 三、包规范（强制）

### 3.1 命名

| 对象 | 规则 | 例 |
| --- | --- | --- |
| npm 包名 | `@moruteaven/matcha-build-plugin-<id>` | `@moruteaven/matcha-build-plugin-electron` |
| 插件 id | 小写，与 `target.runner`、`clients/<id>/` 目录名一致 | `electron` |
| 产物目录 | 平台对外写法（可与 id 不同） | `dist/Electron` |
| CLI 命令 | 不单独提供，统一走 `matcha` | — |

**禁止**同一概念两种写法：源码目录、target key、插件 id 一律小写；只有产物目录与对外文案可用平台官方写法（`uTools` / `ZTools`）。

### 3.2 目录结构

```
packages/matcha-build-plugin-<id>/
├─ package.json       # 见 §3.3
├─ LICENSE            # MIT
├─ README.md          # 用法 + 依赖说明
└─ src/
   ├─ index.mjs       # 唯一实现，default export 一个 RunnerPlugin
   └─ index.d.ts      # 四行固定声明（见 §3.4）
```

### 3.3 `package.json` 必备字段

```json
{
  "name": "@moruteaven/matcha-build-plugin-<id>",
  "version": "1.0.0",
  "license": "MIT",
  "type": "module",
  "exports": {
    ".": { "types": "./src/index.d.ts", "default": "./src/index.mjs" }
  },
  "files": ["src"],
  "dependencies": { "execa": "^9.6.1" },
  "peerDependencies": { "@moruteaven/matcha-build": "^1.0.0" },
  "devDependencies": { "@moruteaven/matcha-build": "workspace:*" }
}
```

- `peerDependencies` 必须与内核当前主版本对齐（现为 `^1.0.0`）；内核升大版本时所有插件同步提前发兼容版。
- 内核只从 `.` 与 `./utils` 两个出口 import（BUILD-SPEC §12.3）；**禁止**引用内核内部文件路径。
- 版本遵循全局 SemVer 约定：预发布用 `-dev.N` 标识，只走私有渠道；正式版本号由用户命名。
- 禁止在端项目里复制插件代码（如把 taro 插件的 CLI 解析逻辑抄进 `clients/taro/scripts/`）。

### 3.4 `src/index.d.ts` 固定模板

```ts
import type { RunnerPlugin } from '@moruteaven/matcha-build';

declare const plugin: RunnerPlugin;
export default plugin;
```

不建议在这里重复声明 `RunnerPlugin` 的字段——那会形成第二个真相源，内核加字段时漏改。

## 四、`RunnerPlugin` 契约

契约归属 **matcha-build core（格式层）**：现实体在 `packages/matcha/src/index.d.ts`，规划迁入 `packages/matcha/core/`。四个字段语义如下：

| 字段 | 必填 | 语义 | 约定 |
| --- | --- | --- | --- |
| `id` | ✅ | 与 `target.runner` 对应 | 重复注册视为更新；内置 `vite`/`static` 不可覆盖 |
| `preflight` | ❌ | 构建前检查环境 | 缺依赖时抛**带解法**的错误（装哪个包、执行什么命令），不抛裸 `Error` |
| `build` | ✅ | 执行构建 | 产物必须写进 `target.outDirAbs`，返回 `{ runner, ... }` |
| `dev` | ❌ | 开发态 | 保持长驻进程；Taro 用 `--watch`，Tauri 用 `cli dev` |

**错误处理约定：**

- 子进程失败时，`error.stderr` 往往才是真实现场（Taro 编译详情走 stdout，Tauri 走 stderr）——两个流的尾部都要保留，过滤 ANSI 转义与本底噪声后截取末尾若干行。
- 产物落点不要硬编码：按平台特征文件定位（如 `app.json` / `index.html`），找不到时明确报出期望路径。
- `preflight` 的返回值可以传给 `build` 复用（现 taro 插件重复解析了一次 CLI，Known Issue）。

## 五、两类标准模式

### 5.1 宿主包装型（推荐优先采用）

适用于"宿主提供清单文件 + 前端资源即可运行"的平台（uTools / ZTools / Electron 壳等）。标准三步：

```js
const front = await getRunner('vite').build(target, ctx);  // 1. 复用内核前端产物
await applyAssets(target, ctx);                            // 2. 先让 logo 等资源就位
await applyManifest(target, ctx);                          // 3. 再校验清单内部引用
return { ...front, runner: '<id>' };
```

**顺序不能反**：`applyManifest` 会校验 `plugin.json` 的 `main`/`logo`/`preload` 指向的文件是否真实存在，资源没拷进去就校验必然失败。

配套 `build.config.ts` 的 `manifest` 段：

```ts
manifest: {
  kind: '<id>',
  copy: ['plugin.json', 'preload.js'],
  generate: { 'package.json': { type: 'commonjs' } },  // 按需
  require: ['plugin.json', 'preload.js', 'logo.png'],
  fields: ['name', 'title'],  // 清单必填字段（按平台规范声明，如 ZTools 的 name/title）
}
```

> `kind` 目前仅作元数据（内核 `manifestSchema` 未使用它），实际清单逻辑由插件决定。新增宿主类平台时可考虑让内核按 `kind` 分派，避免每个插件重复写同一套 `applyAssets`+`applyManifest`——见 §16 待办。
>
> `fields` 由 `manifest-integrity` 门禁校验：产物 `plugin.json` 缺少声明的顶层字段即构建失败。各平台的清单字段名并不通用（uTools 用 `pluginName`，ZTools 用 `name` + `title`），别直接照抄另一端的清单。
>
> ZTools 插件中心要求**应用 id（`name`，唯一标识）必须小写**：`matcha-build-plugin-ztools` 在 `applyManifest` 之后自动把产物 `plugin.json` 的 `name` 转成小写，源清单写大写也不会被审核打回。只改 `name`，`title`（显示名）等其它字段原样保留（含中文）。

### 5.2 外部 CLI 型

适用于"必须调平台官方 CLI 才能出包"的平台（Taro / Tauri / 未来的原生壳）：

1. `preflight` 用 `createRequire(客户端 package.json)` 解析 CLI 入口，而不是依赖全局命令——**禁止 `npm i -g`**（BUILD-SPEC §3.1）。
2. `build` 用 `execa(process.execPath, [cli, ...args])` 调用，设 `cwd: target.dirAbs`。
3. 多平台 target（`platforms: [...]`）按 `dist/<target>/<platform>/` 分第二层目录，不允许混放。
4. 平台族 runner（如 tauri 未来接移动端）即使当前只有一个平台也预建第二层目录。
5. CLI 不可用时的降级策略要明确：Tauri 现用 `optional: true` + 只交付前端资源；其它端若不能降级就必须在 `preflight` 里硬性失败。

## 六、新增构建插件 Checklist

- [ ] 建 `packages/matcha-build-plugin-<id>/`，按 §3.2 放齐四个文件
- [ ] `src/index.mjs` default export 一个 `defineRunnerPlugin({ id, build, ... })`
- [ ] `preflight` 的报错带可操作解法；`build` 产物写进 `outDirAbs` 且自包含
- [ ] 在 `build.config.ts` 的 `plugins` 数组注册，target 的 `runner` 与之对应
- [ ] 跑 `matcha build <id>` 产物落在 `dist/<Platform>/`，满足 BUILD-SPEC §4 必须文件
- [ ] 跑 `matcha verify` 退出码 0（门禁不可跳过，除非写明理由）
- [ ] README 写清用法与 peer 依赖；CHANGELOG 记一条用户可见的端支持变化
- [ ] 提交 git（WIP 用 `-dev` 版本落库）

## 七、构建插件禁止清单

1. ❌ 在 `clients/<端>/` 里放构建脚本（`vite.config.ts` / `build.sh` / `copy-assets.mjs`）。
2. ❌ 插件 import 内核内部路径（只允许 `.` 与 `./utils`）。
3. ❌ `preflight` 抛无解法的裸错误。
4. ❌ 硬编码 CLI 全局路径或依赖全局安装。
5. ❌ 产物中残留 `node_modules` 路径或 `@moruteaven/mocha-core` 引用（门禁会拦）。
6. ❌ 跳过门禁且不在 PR 里写理由。

### 7.1 已知待对齐项（设计为规范，代码尚未完全符合）

- ~~**清单版本未由构建器写入**~~：BUILD-SPEC §7 承诺"plugin.json 的 version 由构建器从根 package.json 同步写入"——已于 commit `3f01cc9` 修复：`applyManifest(target, ctx)` 把 `ctx.config.version` 写回产物 `plugin.json`，其余字段与 UTF-8 中文原样保留；相关看板任务 `t-mxgcw2bh-e44qep` / `t-mx7nbt9p-qbwg4v` / `t-mxhn0v76-x4khux` 为重复登记，建议择一验收。
- **taro 插件重复解析 CLI**：`preflight` 与 `build` 各解析一次 `@tarojs/cli`，可让 `build` 复用 `preflight` 返回值。
- **`manifest.kind` 未分派**：宿主类插件重复同一套 `applyAssets`+`applyManifest`，可考虑内核按 `kind` 提供标准 build 函数。

---

# 第二部分 · 端能力插件（Capability Plugin）

> 这一部分定义**新的一层**。目前代码尚无此层，本轮只定契约，不改 `core` 与 clients。

## 八、设计动机

当前 `core/src/platform/adapter.ts` 的 `PlatformAdapter` 只有 `copyText()` + `now()`。随着能力增加（存储、通知、文件、系统信息…），把方法不断塞进这个大接口会有三个问题：

1. **能力有可选性**：Web 没有"打开文件对话框"、小程序没有"系统级通知"、纯浏览器没有"读取宿主版本"。大而全接口会逼每个端实现一堆 `throw new Error('unsupported')`。
2. **能力要独立演进**：存储从 `localStorage` 换成 IndexedDB、Tauri 换 store 实现，不该牵动整个 adapter 的契约。
3. **新增端成本**：每加一个端都要实现全部方法，哪怕业务只用其中两个。

因此采用「**能力注册表 + 可选探针**」：每个能力是一个独立 interface，端只注册自己支持的能力；业务侧按需取用，取不到就降级。

## 九、核心形态：能力注册表 + 可选探针

### 9.1 契约（定义在应用 `core/`）

> 注意：能力契约是**运行时**契约，归应用 `core/`；不要与 matcha-build core（构建期**格式**层）混淆。
> 下面的清单是目标形态；**已落地的 id 以 `core/src/platform/capability.ts` 的 `CAPABILITY_IDS` 为准**
> （现为 `clipboard` / `file` / `image` / `opener` / `share` / `storage` / `systemInfo` / `video`），实现状态见 [core/CAPABILITIES.md](../core/CAPABILITIES.md)。

```ts
// 应用 core/src/platform/capability.ts
export type CapabilityId =
  | 'opener'
  | 'storage'
  | 'clipboard'
  | 'file'
  | 'image'
  | 'video'
  | 'share'
  | 'notification'
  | 'systemInfo';

export interface Capability {
  readonly id: CapabilityId;
}

/** 能力 → 接口类型的映射：新增能力时在这里加一行 */
export interface CapabilityMap {
  opener: OpenerCapability;
  storage: StorageCapability;
  clipboard: ClipboardCapability;
  notification: NotificationCapability;
  file: FileCapability;
  systemInfo: SystemInfoCapability;
}

export interface CapabilityRegistry {
  /** 取能力；不支持时返回 null（绝不抛异常） */
  get<K extends CapabilityId>(id: K): CapabilityMap[K] | null;
  /** 是否支持某能力 */
  has(id: CapabilityId): boolean;
  /** 当前端提供的全部能力，便于 UI 做功能开关 */
  readonly available: readonly CapabilityId[];
}
```

`PlatformAdapter` 演进为：

```ts
export interface PlatformAdapter {
  readonly id: string;
  readonly label: string;
  readonly capabilities: CapabilityRegistry;
  now(): number; // 保留：单调时间无平台差异，不需要探针
}
```

### 9.2 使用方式（业务侧）

```ts
const storage = adapter.capabilities.get('storage');
if (!storage) {
  // 降级路径：内存态 / 禁用该功能 / 提示"当前端不支持"
  return;
}
await storage.set('draft', { title: '...' });
```

**探针语义（强制）：**

- `get()` 只返回 `null` 或合法实现，**不许抛异常**——"能力不存在"是正常状态，不是错误。
- `has()` 只是 `get()` 的便捷封装，不产生副作用。
- `available` 必须与实际可返回的能力一致，不能虚报。

### 9.3 统一异步

所有能力方法统一返回 `Promise`，即便底层 API 是同步的（uTools/ZTools 的 `dbStorage`、Web 的 `localStorage`）——用 `async` 包一层即可。这样 Tauri/Taro 的异步原生不需要被伪装成同步，业务侧全部 `await`，心智一致。

### 9.4 命名空间隔离

存储能力必须支持 namespace，避免不同功能模块撞 key：

```ts
interface StorageCapability extends Capability {
  readonly id: 'storage';
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  has(key: string): Promise<boolean>;
  clear(): Promise<void>;
  /** 返回一个自动加前缀的子存储，前缀形如 "<ns>:" */
  namespace(ns: string): StorageCapability;
}
```

## 十、内置能力接口定义

> **实现状态盘点（哪个端已注册、底层用什么 API）以 [core/CAPABILITIES.md](../core/CAPABILITIES.md) 为准**——那份清单随代码分发，agent 与开发者开工前先读它；本文只定契约与体系。

### 10.1 storage（本轮优先落地的能力）

统一签名见 §9.4。实现映射：

| 端 | 底层 API | 同步性 | 封装要点 |
| --- | --- | --- | --- |
| uTools | `utools.dbStorage` | 同步 | `setItem/getItem/removeItem`，`async` 包一层；先探针确认 API 存在 |
| ZTools | `ztools.dbStorage` | 同步 | 与 uTools 同构，不共用实现（全局对象不同） |
| Tauri 2 | `@tauri-apps/plugin-store` | 异步 | Rust 侧注册插件 + `tauri.conf.json` permissions；前端 `load()` 后 `get/set/save` |
| Taro | `Taro.setStorage/getStorage/removeStorage` | 异步 | key 按平台加命名空间（weapp/tt/h5 隔离） |
| Web | `localStorage` | 同步 | 大容量/结构化数据可换 `localforage`（自动回退 IndexedDB） |
| Electron | `electron-store` | 同步（主进程） | **只在主进程用**；渲染进程走 IPC + preload 暴露 `window.mochaHost.storage.*`，与现有 uTools/ZTools preload 模式一致 |

序列化：统一 JSON（存对象时 `JSON.stringify`，读时 `JSON.parse` 并对解析失败返回 `null`），不让各端各自决定数据格式。

### 10.2 opener（外部链接，已落地）

```ts
interface OpenerCapability extends Capability {
  readonly id: 'opener';
  /** 用系统默认浏览器打开链接；非法协议抛 InvalidExternalUrlError */
  openExternal(url: string): Promise<void>;
}
```

统一只允许 `http/https/mailto`；实现映射：

| 端 | 底层 API | 说明 |
| --- | --- | --- |
| Web | `window.open(url, '_blank', 'noopener,noreferrer')` | 新窗口交给系统默认浏览器 |
| uTools | `utools.openExternal` | 宿主直接打开系统浏览器 |
| ZTools | `ztools.openExternal`，缺失时退回 `window.open` | 宿主桥接优先 |
| Tauri | `@tauri-apps/plugin-opener` 的 `openUrl` | Rust 注册 `tauri-plugin-opener`，权限 `opener:default` |
| Taro | H5 用 `window.open`；小程序沙箱复制链接兜底 | 小程序没有系统浏览器入口，兜底必须可感知 |

### 10.3 clipboard（已落地）

```ts
interface ClipboardCapability extends Capability {
  readonly id: 'clipboard';
  copyText(text: string): Promise<void>;
}
```

只写纯文本，不含读取（读取需用户手势/额外权限且隐私敏感，需要时另立能力）。五端实现映射与降级语义见 [core/CAPABILITIES.md §4](../core/CAPABILITIES.md)。

### 10.4 file（已落地）

```ts
interface FileCapability extends Capability {
  readonly id: 'file';
  saveTextFile?(options: { name: string; content: string; mime?: string }): Promise<boolean>;
  openTextFile(options?: { accept?: string }): Promise<{ name: string; content: string } | null>;
}
```

只处理文本文件（二进制要跨端处理编码与内存，差异过大，等有需求再加方法）。
取消语义是正常返回而非抛错：另存取消 → `false`，打开取消 → `null`；
Web 的 `true` 只代表下载已触发，不代表文件已落盘。
微信小程序可打开文件（`chooseMessageFile` 从聊天记录选，平台没有访问手机文件管理器的 API），
抖音小程序无对应 API 故不注册。逐端映射与降级语义见 [core/CAPABILITIES.md §5](../core/CAPABILITIES.md)。

`saveTextFile` 是**可选方法**：手机端小程序能打开文件（从聊天记录选）却没有「选保存位置」的能力
（`saveFileToDisk` 仅 PC 微信支持），这类端不提供该方法，调用前必须判断是否存在。

### 10.5 share（已落地）

```ts
interface ShareCapability extends Capability {
  readonly id: 'share';
  shareTextFile(options: { name: string; content: string; mime?: string }): Promise<boolean>;
}
```

把文本文件交给系统分享面板（微信小程序：转发到聊天；手机浏览器：系统分享面板），
用户取消返回 `false`。与 `file.saveTextFile` 的分工是刻意的：另存是**存储**动作，
转发是**分享**动作、不保证落盘；不支持分享的端不注册，也不允许偷偷退化成下载。
映射见 [core/CAPABILITIES.md §7](../core/CAPABILITIES.md)。

### 10.6 image / video（已落地）

```ts
interface PickedMedia {
  name: string;
  url: string;        // 宿主可直接渲染的地址，不要假设是 http URL
  mime: string;
  size?: number;
  dispose?(): void;   // Web 的 blob URL 必须调用
}

interface ImageCapability extends Capability {
  readonly id: 'image';
  pickImage(options?: PickMediaOptions): Promise<PickedMedia[] | null>;
}

interface VideoCapability extends Capability {
  readonly id: 'video';
  pickVideo(options?: PickMediaOptions): Promise<PickedMedia[] | null>;
}
```

图片、视频、文件是**三个**能力而不是一个 `pickFile(accept)`：
三者在宿主里调起的是三个不同的系统界面（相册 / 相册 / 文件管理器），
用 `accept` 表达意图并不可靠——同一个 `accept="image/*"` 在部分安卓 ROM 上弹的仍是文件管理器。

返回 `url` 而不是 base64：视频体积会把 base64 的内存开销放大到不可用。取消返回 `null`，不抛错；
不支持该能力的端不注册。逐端映射、H5 的 base64 坑与 uTools / ZTools 暂不注册的原因见
[core/CAPABILITIES.md §6](../core/CAPABILITIES.md)。Tauri 走 asset 协议（`convertFileSrc`，scope 与
fs 权限同域）。鸿蒙端不通过 Taro（Taro 4.3.2 对 harmony 的插件名硬编码了 npm 上的旧包、与 4.x 不配套），
改由 `clients/arkts`（ArkTS 壳 + Web 组件）独立壳构建，产物落 `dist/ArkTS/harmony/`。

### 10.7 systemInfo（已落地）

```ts
type SystemName = 'Android' | 'iOS' | 'Windows' | 'macOS' | 'Linux' | 'HarmonyOS';

interface SystemInfoCapability {
  readonly id: 'systemInfo';
  /** 取系统与版本；本端无法判定时返回 null，绝不抛异常 */
  getSystemInfo(): Promise<{ system: SystemName; version: string } | null>;
}
```

只抽象两个变量：`system` 与 `version`。**不返回 `"Android 11"` 这种拼串**——各端本来就各写各的格式
（小程序给的是拼串、Tauri 给的是两个独立字段、UA 里只有被浏览器冻结的旧版本），拼在一起调用方还得再拆一遍。

`version` 原样保留宿主格式：Windows 报 `10.0.22631` 就是 11，把内核版本映射成市场名要维护一张随时过期的表，
宁可不做；宿主给不出可信版本时给空字符串，不编数字。逐端映射与降级语义见
[core/CAPABILITIES.md §八](../core/CAPABILITIES.md)。

### 10.8 其余能力占位（先定接口，不实现）

```ts
interface NotificationCapability extends Capability {
  readonly id: 'notification';
  show(title: string, options?: { body?: string }): Promise<void>;
}
```

> 这些接口是**占位定义**，允许后续按实际需要调整；一旦有端实现并发布，即冻结为稳定契约。

## 十一、能力实现放在哪里

两种合法位置，按复用度选择：

| 形态 | 包名 / 位置 | 适用场景 |
| --- | --- | --- |
| 端内实现 | `clients/<端>/src/adapter.ts` 内 | 只有该端用、逻辑简单（如 Web 的 localStorage） |
| 独立能力包 | `@moruteaven/mocha-cap-<id>` | 多端共用同一底层（如多个插件宿主共用 `dbStorage` 封装） |

- 独立能力包命名：`@moruteaven/mocha-cap-<能力名>`，MIT，peer 声明 `@moruteaven/mocha-core`。
- 能力包只实现"某一能力在某一类宿主上的适配"，不碰业务、不 import 其它能力包。
- 禁止把能力实现散落在 `core/src/ui` 或业务文件里——那会让 core 重新染上平台依赖。

## 十二、从现有 `PlatformAdapter` 迁移（渐进，不破坏）

1. 在应用 `core/` 加 `capability.ts` 与新 `CapabilityRegistry`（运行时契约归应用层，不进 matcha-build core），**保留** `copyText()` / `now()` 作为 deprecated 兼容字段一个版本周期。
2. 各端 `adapter.ts` 构造 `createCapabilityRegistry({ ... })`，把现有实现注册为 `storage` / `clipboard`。
3. 业务代码逐步从 `adapter.copyText()` 迁到 `adapter.capabilities.get('clipboard')?.copyText()`。
4. 兼容期结束后再移除旧字段（走一次版本号变更 + CHANGELOG 说明）。

**期间禁止**：新旧两套接口在业务里混用同一能力（比如有的地方走 `adapter.copyText`、有的走 capability）——会造成行为不一致，迁移要按能力整体切换。

## 十三、新增端 / 新增能力 Checklist

**新增一个端：**

- [ ] 构建插件可产出合法产物（§6）
- [ ] `clients/<id>/src/adapter.ts` 实现 `PlatformAdapter`，注册该端支持的能力
- [ ] 不支持的能力**不注册**，不要塞空实现；确认业务侧有降级路径
- [ ] 每个已注册能力做一次真机/目标宿主验证（尤其异步 API 与权限配置）
- [ ] 更新 `docs/PLUGIN-STANDARD.md` 的端实现映射表（§10.1）

**新增一个能力：**

- [ ] 在 `CapabilityId` 与 `CapabilityMap` 各加一行，定义 interface（Promise 签名）
- [ ] 明确降级语义：业务侧取不到时怎么办
- [ ] 至少两个端有实现，再考虑发独立能力包；单端实现先放端内
- [ ] 更新本文 §10 的接口定义与映射表
- [ ] CHANGELOG 记一条用户可见的能力支持变化

## 十四、能力插件禁止清单

1. ❌ `get()` 抛异常表示"不支持"——用 `null`。
2. ❌ 在 `core` 里 `if (平台 === ...)` 选择实现——走注册表。
3. ❌ 同步/异步接口混用——全部 Promise。
4. ❌ 能力实现散落在 UI 或业务文件里。
5. ❌ 端虚报 `available` 里的能力。
6. ❌ 不同功能共用未加 namespace 的 storage key。

---

# 第三部分 · 附录

## 十五、与现有文档的关系

| 文档 | 职责 | 冲突时 |
| --- | --- | --- |
| 本文 | 插件**体系**标准：两层插件的契约、目录、发版、新增流程 | 插件相关问题以本文为准 |
| BUILD-SPEC.md | 构建**产物**契约、目录职责、门禁、组件分级 | 产物形态/门禁以其为准 |
| MATCHA-BUILD.md | 构建器设计与踩坑记录 | 实现背景以其为准 |

三者冲突时同步修订，不允许各说各话。

## 十六、待办（本文设计的落地项）

按建议顺序，均为**后续任务**，本 RFC 不包含实现：

1. 修复清单版本写入（§7.1，已登记 `t-mx7nbt9p-qbwg4v`）。
2. ~~在 `core` 落地 `CapabilityRegistry` 与 `storage` / `clipboard` 能力接口，保留旧字段兼容一版~~：已完成——`opener` / `storage` / `clipboard` 三能力五端齐全；后续 `file`（含微信小程序从聊天记录选文件、PC 微信 `saveFileToDisk`）与 `share`（转发到聊天 / 系统分享）也已落地，盘点见 [core/CAPABILITIES.md](../core/CAPABILITIES.md)。
3. 六端（web / uTools / ZTools / Taro / Tauri / Electron）按 §10.1 实现 storage，Tauri 补 Rust 插件注册与 permissions。
4. 内核按 `manifest.kind` 提供宿主类插件的标准 build 函数，消除 §5.1 的重复三步。
5. 新增 Electron 构建插件（宿主包装型，参照 uTools 模板），打通 IPC + preload 的能力桥。
6. 补一轮门禁：检查端 adapter 是否虚报能力、storage key 是否带 namespace。
