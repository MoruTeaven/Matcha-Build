# 通用自检工具策划（Self Check）

> 状态：策划稿 v0.1 · 2026-12-07 · 已确认需求方向
> 载体：`@moruteaven/matcha-build`（matcha-build 内核通用能力）
> 使用者：**下游开发者**——用我们的框架开发自己应用的人，在他们自己项目里跑自检
> 形态：**CLI 命令 + 可 import 的 SDK** 双形态
> 前史：`docs/RELEASE-CHECK.md` 是第一版（给 mocha 自己用的发布门禁），检查项写死了 mocha 约定；本策划取代它，改为通用可配置框架。

## 0. 一句话

给下游项目一条命令 `matcha selfcheck`（或一个 SDK 调用 `selfcheck()`），按配置跑四类检查——项目配置与环境、构建产物完整性、发布条件、应用运行时健康——并统一汇总成一份报告；每类检查可开关、可插拔，各端自带工具（如 uTools 的 selfcheck skill）通过配置挂进来。

## 1. 需求澄清（2026-12-07）

| 维度 | 结论 |
| --- | --- |
| 使用者 | 下游开发者，在**他们自己的项目**里跑；不是 mocha 自己的内部门禁 |
| 检查范围 | 四类全要：项目配置与环境、构建产物完整性、发布条件、应用运行时健康 |
| 运行时健康 | 构建产物可加载/挂载（如 DOM stub 下求值、入口可挂载、清单引用有效、存储能力可用），**不真启动平台宿主** |
| 端工具 | 支持接入各端自带检查工具，例如 `npx skills add uTools-Labs/utools-plugin-selfcheck-skill`；框架负责统一编排与汇总 |
| 形态 | CLI 与 SDK 都提供 |

## 2. 与第一版（release-check）的本质区别

| 维度 | 第一版 RELEASE-CHECK | 本版 SELFCHECK |
| --- | --- | --- |
| 服务对象 | mocha 自己 | 所有下游项目 |
| 检查项 | 硬编码（CHANGELOG.md、mocha 版本号、git dirty） | 可配置/可插拔，默认给通用项，项目按需开关 |
| 发布条件 | 固定规则 | 规则由项目在 `build.config.ts` 声明（版本格式、变更记录文件、是否要求 git 干净……） |
| 运行时健康 | 无 | 有（产物求值/挂载冒烟） |
| 端工具 | 无 | 配置注入命令，统一汇总 |
| 调用方式 | 仅 CLI | CLI + SDK |

第一版的实现**保留为骨架**：doctor 抽离、四层结构、结构化报告、退出码约定都可复用；要改的是「检查项来源」从硬编码变成配置驱动。

## 3. 四类检查（Check Categories）

每类是一组**检查器（checker）**，每个 checker 返回 `{ id, ok, detail, level, category }`。

### 3.1 config-env —— 项目配置与环境

- `config.load`：build.config.ts 能否加载、schema 合法、target outDir 不越界（复用 loadConfig）。
- `env.tools`：Node / pnpm / vite / 各端 runner preflight（复用 `runDoctor`）。
- `env.disk`：磁盘空间（warning 级）。
- 项目可加自定义命令检查器（如 `pnpm exec tsc --noEmit`）。

### 3.2 artifacts —— 构建产物完整性

- `artifacts.presence`：各 target 产物目录非空。
- `artifacts.gates`：复用现有门禁（manifest-integrity / no-core-leak / env-leak / bom / shared-ui-cross-platform）。
- `artifacts.manifest`：build-manifest.json 存在、无 failed、无未声明 skipped。
- `artifacts.changelog`：各端 changelog.json（端 `changelog: false` 的不要求）。

### 3.3 release —— 发布条件（可配置）

默认提供通用检查器，项目按需开启并给参数：

| checker | 参数 | 说明 |
| --- | --- | --- |
| `release.version-format` | `pattern` | 版本格式正则（默认 `^\d+\.\d+\.\d+$`）；预发布版可配成允许预发布 |
| `release.manifest-version` | 无 | build-manifest 版本与根配置版本一致 |
| `release.manifest-env` | `expected`（默认 prod） | 构建环境 |
| `release.changelog-head` | `file`, `version`, `date` | 变更记录顶部版本与日期（**默认关闭**，文件/规则由项目声明） |
| `release.plugin-version` | 无 | 各端平台清单版本与根版本一致 |
| `release.git-clean` | `when: build\|live\|both` | 构建时/实时 git 干净（**默认关闭**，下游项目可不强制） |
| `release.git-commit` | 无 | 有可追溯 commit（默认开启） |

> 关键：mocha 自己的 `CHANGELOG.md` + `git.dirty` 规则变成**项目可选配置**，不再是框架硬规则。

### 3.4 runtime —— 应用运行时健康（产物可加载/挂载）

- `runtime.bundle-eval`：产物 JS 在 Node + DOM stub 下能求值并挂载根节点（不真启动宿主）。
- `runtime.entry-load`：入口 HTML/JS 存在且引用有效（web/uTools/ZTools/tauri）。
- `runtime.manifest-refs`：平台清单引用的文件存在（与 manifest-integrity 门禁协同，但侧重"运行时能否加载"）。
- `runtime.storage-smoke`（可选）：存储能力在 stub 下可读写（意识到不同端实现不同，默认关闭）。

> 运行时健康是**尽力而为**：没有可靠 stub 的端（如 taro 小程序）标记为 `skip` 而非 `fail`，并在报告里说明。

### 3.5 端工具接入（external tool checkers）

项目可在配置里给某个端挂外部检查命令：

```ts
selfcheck: {
  external: [
    {
      id: 'utools-skill',
      targets: ['utools'],
      command: 'npx skills add uTools-Labs/utools-plugin-selfcheck-skill',
      // 或更通用：{ run: 'npx', args: ['skills', 'add', '...'] }
      level: 'warning',      // 工具缺失/失败时的级别
      timeout: 120000,
    },
  ],
}
```

框架统一执行、超时、汇总到报告；命令由配置给定，**框架不内置任何特定端工具**（符合 BUILD-SPEC §12 职责宪法：构建器只管契约执行与校验，不管应用层自由）。

## 4. 配置 schema（build.config.ts 新增 selfcheck 段）

```ts
selfcheck: {
  // 要跑的分类，默认四类全跑
  categories: ['config-env', 'artifacts', 'release', 'runtime'],
  // 分类内开关（false=关闭该 checker）
  checks: {
    'release.changelog-head': false,
    'release.git-clean': { when: 'both' },
    'runtime.storage-smoke': false,
  },
  // 发布条件参数
  release: {
    versionPattern: '^\\d+\\.\\d+\\.\\d+$',
    changelog: { file: 'CHANGELOG.md' },
  },
  // 外部端工具
  external: [ /* 见 3.5 */ ],
  // 失败策略
  strict: false,          // warning 也算失败
  allowSkip: ['taro'],    // 允许缺席的端
}
```

Zod schema 默认值保证老项目零配置也能跑（只跑通用默认项）。

## 5. CLI 与 SDK

### 5.1 CLI

`matcha selfcheck [--json] [--strict] [--allow-skip <target>...] [--category <name>...]`

- `release-check` 保留为**兼容别名**（指向同一实现），避免破坏已用习惯。
- 退出码：0 通过 / 1 检查失败 / 2 配置错误 / 3 产物门禁失败 / 4 外部工具失败。
- 报告：`dist/selfcheck.json`（兼容地也写 `dist/release-check.json` 一段时间）。

### 5.2 SDK

```ts
import { selfcheck } from '@moruteaven/matcha-build';

const report = await selfcheck({
  cwd: process.cwd(),
  categories: ['artifacts', 'release'],
  config: { /* 可覆盖 build.config.ts 里的 selfcheck 段 */ },
  signal: AbortSignal.timeout(60_000),
});
if (!report.passed) process.exitCode = 1;
```

`index.d.ts` 导出 `SelfCheckReport` / `SelfCheckOptions` / `CheckResult` 类型。SDK 不依赖 CLI 层，纯函数式，便于嵌 CI 与二次封装。

## 6. 报告结构

```json
{
  "version": "1.0.0",
  "checkedAt": "...",
  "passed": true,
  "categories": {
    "config-env": { "passed": true, "checks": [ ... ] },
    "artifacts":  { "passed": true, "checks": [ ... ] },
    "release":    { "passed": true, "checks": [ ... ] },
    "runtime":    { "passed": true, "checks": [ ... ] },
    "external":   { "passed": true, "checks": [ ... ] }
  },
  "waivers": [],
  "summary": { "passed": 24, "failed": 0, "waived": 1, "skipped": 2 }
}
```

每条 check：`{ id, category, ok, detail, level: 'error'|'warning', skipped?: boolean, durationMs?: number }`。

## 7. 落地改动清单

- 新增 `packages/matcha/src/selfcheck/` 模块：`index.mjs`（编排）、`config.mjs`（schema/默认值）、`categories/`（四类检查器）、`external.mjs`（端工具执行）、`report.mjs`。
- 重构 `steps/release-check.mjs` → 调用新 selfcheck 模块（保留旧 API 兼容）。
- `config.mjs`：configSchema 增加 `selfcheck` 段（可选，带默认值）。
- `cli.mjs`：新增 `selfcheck` 命令，`release-check` 作为别名。
- `index.mjs` / `index.d.ts`：导出 SDK `selfcheck` 与类型。
- `package.json`：`selfcheck` 脚本。
- 单测：四类检查 + 配置开关 + 外部工具 + CLI 退出码。
- 文档：本策划 + README + BUILD-SPEC 增「自检工具」一节；旧 RELEASE-CHECK.md 顶部标注"已被 SELFCHECK 取代"。

## 8. 验收

1. 下游最小项目（只有 build.config.ts + 一个 web target）零配置跑 `matcha selfcheck` 能出报告。
2. 四类检查分别可通过配置开关；写死的 mocha 约定不再出现在通用检查里。
3. 外部工具命令能按配置执行、超时、汇总（用假命令验证）。
4. SDK `import { selfcheck }` 可调用，返回结构化报告。
5. `release-check` 别名仍可用。
6. 单测 ≥ 15 个，typecheck 通过。

## 9. 风险与开放问题

1. **runtime.bundle-eval 的 stub 成本**：DOM stub 要够真实才能求值 React  bundle；先做最小 stub，失败端标 skip。
2. **外部工具命令安全**：命令由项目配置提供，属于项目自身信任边界；文档注明「只运行你信任的命令」。
3. **SDK 与 CLI 分层**：SDK 不得 import cli.mjs（避免cac 副作用），编排逻辑放 selfcheck/index.mjs。
4. **兼容期**：release-check 写两个报告文件多久？建议一个大版本。
