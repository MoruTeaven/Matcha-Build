# Matcha Build 替代性审计

> 目的：回答「有没有能直接替代 `@moruteaven/matcha-build` 的开源轮子；有就停维护」
> 审计日期：2026-11-11

## 一句话结论

**没有任何一个开源轮子能整体替代 matcha。** 它的底层打包器（Vite / Taro CLI / Tauri CLI）本来就是现成轮子；真正自研、且没有轮子可替的是「多端编排 + 门禁 + 产物契约」。建议**保留并收敛**，而不是弃用。

---

## 一、matcha 是什么

配置驱动的多端构建编排器：一份 `build.config.ts` → 一条 `matcha build` → 产出
`dist/{web, uTools, ZTools, tauri/desktop, taro/{weapp,h5,tt}}`，跑门禁，写 `dist/build-manifest.json`。

## 二、功能盘点（整理）

### 2.1 底层执行器 —— 已是现成轮子，matcha 只是薄封装

| runner | 实际调用 | 底层轮子 |
| --- | --- | --- |
| `vite` | `vite.build()` / `vite.createServer()` | [Vite](https://vite.dev/) ✅ |
| `taro` | `@tarojs/cli build --type <platform>` | [Taro](https://docs.taro.zone/) ✅ |
| `tauri` | `@tauri-apps/cli build` | [Tauri](https://tauri.app/) ✅ |
| `static` | 拷贝 | trivial |

> 也就是说：**打包这件事 matcha 从来没自己干过**，它只是把各家 CLI 编排到一起。

### 2.2 自研编排层 —— 无 OSS 轮子

- 单一 `build.config.ts` → 多 target；CLI：`build / dev / verify / clean / doctor / graph`
- 配置 schema（zod）+ 校验 + 路径规范化（outDir 必须落在 `dist/` 内、不可重复）
- 版本注入（`versionFrom`）、core alias 注入、`define` / `env` 注入
- 平台清单通用能力 `applyManifest` / `applyAssets`
- 产物契约 `dist/build-manifest.json`（version / env / git.commit / dirty / 各 target 文件数+字节+哈希 / 每条门禁结果）
- 门禁引擎 + 5 条：`manifest-integrity`、`no-core-leak`、`env-leak`、`bom`、`shared-ui-cross-platform`
- 插件协议 `RunnerPlugin` + 注册表 + 未注册 runner 的「可操作报错」
- 退出码约定 `0/1/2/3`（CI 直接消费）
- `optional` target 跳过逻辑

### 2.3 端专属知识 —— 半自研

- **utools / ztools**：vite 前端 + 清单拷贝 + `package.json{type:commonjs}` + logo
- **tauri**：vite 前端 + Rust 打包（缺 CLI 时降级为只交前端资源）
- **taro**：多平台产物归集到 `dist/taro/<platform>`

体量：源码约 **1400 行**（含 4 个插件），运行时依赖仅 `cac / jiti / picocolors / tinyglobby / zod`（全 MIT 小包），无重型框架。

## 三、候选轮子逐一核对

| 候选 | 覆盖端 | 能否替代 matcha |
| --- | --- | --- |
| Taro | 小程序 / H5 / RN / App | ❌ 不含 uTools / ZTools / tauri；它是底层，不是编排 |
| uni-app / uni-app x | 小程序 / H5 / App | ❌ Vue 系；「App」是 uni 的 App，不含 uTools / ZTools / tauri 桌面 |
| One (onejs) | Web + React Native + 桌面 | ❌ 不含小程序 / uTools / ZTools |
| uappx/uapp | uni-app + Electron + Tauri | ❌ Vue 系；不含 uTools / ZTools；与 React/Taro 栈不符 |
| electron-vite | Electron | ❌ 单端 |
| weapp-vite / Wevu | 六类小程序 + Web（Vite） | ❌ 只是小程序工具链，且要脱离 Taro 写法 |
| VPT (vite-plugin-taro) | Taro + Vite | ❌ 只把 taro 换成 vite 构建，仍依赖 Taro 框架；非编排 |
| `@ztools-center/plugin-cli` | ZTools 脚手架 + 发布 | ❌ 只有 `create` / `publish`，**没有 build** |
| `vite-plugin-utools`（@qc2168 / 13enBi） | uTools 单端 | ❌ 只覆盖 uTools，小项目且已停滞（最近一次 2024-12 / 2023-10） |
| turbo / nx / pnpm scripts | 任务调度 | ❌ 只能跑脚本，没有门禁与产物契约 |

> 最接近的「拼装方案」= pnpm/turbo 调度 + 各家 CLI + 自写门禁脚本。这等于把 matcha 拆散重写，而门禁与产物契约逻辑依然要自研——**维护成本更高**，正是当初要解决的问题（4 个仓库构建脚本各自漂移）。

## 四、处置建议

1. **保留**（核心价值，无轮子可替）：多端编排、门禁引擎、`build-manifest.json`、插件协议。
2. **不替换** utools/ztools 自研插件：社区 `vite-plugin-utools` 能力更弱且停滞；ZTools 官方只有脚手架，没有构建工具。
3. **可选评估**（不是替代构建器）：taro 端若想要 Vite 开发体验，可单独立项评估 VPT；那是框架迁移，不是「换构建器」。
4. **明确边界**：若某项目实际只保留 ≤2 个端，可直接用 Taro/uni-app + 单脚本，不必上 matcha。

## 五、顺手发现的技术债（需修 / 需决策）

1. **`doctor` 误报 pnpm**：在 `pnpm doctor` 子进程里查 `pnpm --version` 会失败并报「未安装」，实际已装。`packages/matcha/src/cli.mjs:228-234`。
2. **spec 与实现差距**（`docs/MATCHA-BUILD.md` §6）：`matcha package`、`--concurrency` 未实现；`matcha graph` 只打印固定步骤名，并非真实 DAG。
3. **构建并非真并行**：`buildAction` 是串行 `for` 循环，spec 说的「DAG 拓扑序并行执行」未落地。
4. **门禁未齐**：`size-budget` / `alias-rewrite` / `preload-smoke` / `bundle-eval` 在 spec 中，未实现（`BUILD-SPEC.md` §8 已标「待实现」）。
