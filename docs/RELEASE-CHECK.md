# 发布前自检工具策划（Release Check）

> **⚠️ 历史文档**：本策划是第一版（给 mocha 自己用的发布门禁），检查项写死了 mocha 约定，已被通用版 `docs/SELFCHECK.md` 取代。保留作历史参考，勿按此实现。

> 状态：策划稿 v0.1 · 2026-12-07 · 已确认（2026-12-07）
> 形态决策：matcha 内核通用命令；严格度：CHANGELOG 日期必须=发布当天、允许无用户可见条目的空版本、端缺席需 `--allow-skip` 显式豁免。
> 目标载体：`@moruteaven/matcha-build` 新增 `release-check` 命令（通用能力，非 mocha 专属）
> 首个使用者：mocha（`0.1.0-dev.1` → 首个正式版前的发布门禁）
> 依据：BUILD-SPEC §7 / §8、CHANGELOG 生命周期规则、`matcha doctor` / `matcha verify` 现状

## 0. 一句话

在 `matcha build` 与 `matcha verify` 之上再加一层「发布门禁」：`matcha release-check` 把环境、版本元数据、工作树、产物完整性串成一次检查，全绿才允许发正式版；**退出码 0 = 放行，非 0 = 拦截**。

## 1. 背景与问题

现有三个命令各管一段，但没有任何一个回答「现在能不能发正式版」：

| 命令 | 管什么 | 不管什么 |
| --- | --- | --- |
| `matcha doctor` | 环境 / 工具链 / 磁盘 | 版本是不是预发布、git 脏不脏、产物齐不齐 |
| `matcha verify` | 产物门禁（当前 5 条） | 版本格式、CHANGELOG、manifest 一致性、端是否缺席 |
| `matcha build` | 构建并写 `build-manifest.json` | 不给「发布放行」结论 |

于是正式版发布靠人工记忆核对一堆条件，容易漏——尤其是：dev 版本误发、git 带脏发布、某端构建被跳过仍发布、CHANGELOG 没更新。这正是要自动化的一层。

## 2. 目标 / 非目标

目标：

1. 一条命令给出「能否发正式版」的明确结论（放行 / 拦截 + 逐条原因）。
2. 正式版特有的发布条件集中定义、可审计、可进 CI。
3. 复用现有 doctor / verify / gates，不重复实现检查逻辑。
4. 机器可读：结果写 `dist/release-check.json`，发布脚本只认退出码。

非目标：

- 不做打包 / 上传 / 发版（那是 `matcha package` 与发布脚本的事）。
- 不改版本号、不写 CHANGELOG（只校验，不代写）。
- 不判定业务功能是否完善（人工判断，工具只保证工程条件）。

## 3. 定位：四层质量门禁的最外层

```
doctor（环境层） → build（构建层） → verify/gates（产物层） → release-check（发布层）
  工具链就绪         产物生成            产物合规               能否发正式版
```

release-check 是**编排层**，不是新的检查引擎：它调用 doctor 的检查函数、调用 verify 的门禁、再加一组发布专属断言。

## 4. 检查项清单（核心）

### 4.1 A 环境层（复用 doctor）

- Node / pnpm / vite 可解析。
- 各 target 的 runner preflight 就绪（taro / tauri 工具链）。
- 磁盘空间充足。

> doctor 的必过项失败即拦截；warning 级项默认放行，`--strict` 下也拦截。

### 4.2 B 版本与元数据层（新增，发布专属）

| 检查项 | 判据 | 依据 |
| --- | --- | --- |
| 正式版版本号 | `package.json.version` 匹配 `^\d+\.\d+\.\d+$`（无 `-dev` / 预发布标识） | 预发布只能私有渠道 |
| manifest 版本一致 | `dist/build-manifest.json.version` = 根版本 | BUILD-SPEC §7 |
| manifest 环境 | `env === 'prod'` | 正式版必须 prod 构建 |
| 平台清单版本一致 | 各端清单（plugin.json 等）version = 根版本 | 构建器同步写入，防手写漂移 |
| CHANGELOG 顶部版本 | 顶部版本节 = 当前版本，且为正式版 | 发布必须有记录 |
| CHANGELOG 日期 | 该版本节日期 = 发布当天 | 更新记录规则 |
| CHANGELOG 非空 | ~~当前版本至少 1 条用户可见条目~~ → **已决策：允许空版本**，不作为失败条件 | 发布决策 |
| 无 dev 残留（可选严格） | 不存在应已合并的更高版本 dev 节 | dev → 正式生命周期 |

### 4.3 C 工作树与可复现层（新增，发布专属）

| 检查项 | 判据 | 依据 |
| --- | --- | --- |
| 工作树干净 | `build-manifest.json.git.dirty === false` | BUILD-SPEC §7.1「dirty 产物不得正式分发」 |
| 可追溯提交 | `git.commit` 非空 | 发布要能定位到具体提交 |
| 无发布前改动 | 实时 `git status --porcelain` 为空（复核，防 build 后又改源码） | 可复现 |

### 4.4 D 产物完整性层（复用 verify + gates）

| 检查项 | 判据 | 依据 |
| --- | --- | --- |
| 各端产物存在非空 | 每个 target 的 `outDir` 有文件 | BUILD-SPEC §4 |
| 无端缺席 | 无 skipped / optional 缺席 | 正式版所有端齐全 |
| 门禁全绿 | 所有启用 gate 通过（当前 5 条） | BUILD-SPEC §8 |
| 构建无失败 | `manifest.failed` 为空 | build-manifest |
| 各端 changelog.json | 除 `changelog: false` 的端外均存在 | BUILD-SPEC §7.1 |

> 某端确实要缺席时，用 `--allow-skip <target>` 显式授权，并在报告里记录；默认一律拦截。

### 4.5 检查项总表

| 层 | 检查项数 | 来源 | 失败级别 | 可否豁免 |
| --- | --- | --- | --- | --- |
| A 环境 | 3 类 | 复用 doctor | error / warning | `--strict` 控制 warning |
| B 版本元数据 | 8 | 新增 | error（dev 残留为 warning） | 否 |
| C 工作树 | 3 | 新增 | error | 否 |
| D 产物 | 5 | 复用 verify + gates | error | `--allow-skip` 仅端缺席 |

## 5. CLI 与退出码

`matcha release-check [--json] [--strict] [--allow-skip <target>...]`

- `--json`：额外输出机器可读结果（同 build 约定）。
- `--strict`：把 doctor 的 warning 级项也视为失败。
- `--allow-skip`：显式允许某端缺席（报告留痕）。
- 根 `package.json` 加脚本 `"release:check": "matcha release-check"`。

退出码沿用现有约定：

| 码 | 含义 |
| --- | --- |
| 0 | 全部通过，允许发正式版 |
| 1 | 环境层或发布层检查失败 |
| 2 | 配置错误（loadConfig 失败） |
| 3 | 产物门禁失败 |

CI / 发布脚本：`pnpm build && pnpm exec matcha release-check`，只认退出码。

## 6. 输出报告

`dist/release-check.json`：

```json
{
  "version": "0.1.0",
  "checkedAt": "2026-12-07T...",
  "git": { "commit": "abc1234", "dirty": false },
  "passed": true,
  "layers": {
    "env": { "passed": true, "checks": [] },
    "version": { "passed": true, "checks": [] },
    "worktree": { "passed": true, "checks": [] },
    "artifacts": { "passed": true, "checks": [] }
  },
  "waivers": [],
  "summary": { "passed": 19, "failed": 0, "waived": 0 }
}
```

每条 check：`{ id, ok, detail, level: 'error' | 'warning' }`。

## 7. 与现有能力的关系（复用而非重造）

- **doctor**：抽出 `runDoctor(ctx)` 返回结构化结果，doctor 命令与 release-check 共用。
- **verify / gates**：release-check 直接调 `runGates`（用 `gates.enabled`，当前 5 条），不重写门禁。
- **report**：`gitInfo` / 产物统计复用；新增 `readBuildManifest()` 辅助读 manifest。
- **config**：统一 `loadConfig`，插件注册不重复。

## 8. 落地改动清单

- 新增 `packages/matcha/src/steps/release-check.mjs`：发布层检查（纯函数，便于单测）。
- 重构 `packages/matcha/src/cli.mjs`：抽出 `runDoctor`；新增 `release-check` 命令编排。
- `report.mjs` 增加 `readBuildManifest()` 辅助（或放 release-check 内）。
- 根 `package.json` 加 `release:check` 脚本。
- 文档：本策划转正式说明 + BUILD-SPEC 增加「发布门禁」一节。
- CHANGELOG：实现时在 dev 条目追加「新增发布前自检命令」用户可见条目。

## 9. 阶段计划与验收

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| P0 | 发布层检查（B/C）+ CLI 编排 + JSON 报告 | 故意制造 dev 版本 / 脏 git / 空 CHANGELOG，命令均拦截并给原因 |
| P1 | 接入 doctor / verify 层 + `--strict` / `--allow-skip` | 环境缺失、门禁失败、端缺席均能拦截；豁免有留痕 |
| P2 | CI 接入、脚本化、文档与 CHANGELOG | `pnpm build && pnpm exec matcha release-check` 一条命令放行首个正式版 |

## 10. 开放问题与风险

1. **形态**：做成 matcha 内核通用命令（推荐）还是 mocha 项目专属脚本？本稿按内核通用设计，因为「发布前自检」是通用需求。
2. **平台清单版本**：各端 manifest 的版本同步当前在插件里做，release-check 需统一读取路径——实现前确认各端清单字段名。
3. **CHANGELOG 当天日期**：dev 版日期随改动更新，正式版日期 = 发布当天；跨日发布时「必须当天」需人工确认，是否放宽为「≤ 当天」？
4. **空版本发布**：已决策——允许无用户可见条目的正式版（如仅改依赖/内部维护），不作为失败条件。
5. **`dist/` 可被删**：release-check 依赖 build 产物；先 clean 后 check 必然失败——命令内需明确提示「先 build」。
