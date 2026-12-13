# 端能力清单（Capabilities）

> 本文是「当前有哪些端能力、每个端用什么底层实现」的**唯一盘点清单**。
> 契约源码在 `core/src/platform/`，本文只做索引与映射；**新增或改动任一能力后必须同步更新本文**。
> 体系标准（两层插件模型、注册表设计、新增流程）见 [docs/PLUGIN-STANDARD.md](../docs/PLUGIN-STANDARD.md)。

---

## 〇、调用铁律（core 业务侧必读）

```ts
import { CAPABILITY_IDS } from '@moruteaven/mocha-core';

const opener = adapter.capabilities.get('opener');
const clipboard = adapter.capabilities.get('clipboard');
if (!opener) {
  // 降级路径：禁用功能 / 内存态 / 提示"当前端不支持"
  return;
}
await opener.openExternal(url);
await clipboard?.copyText(url);
```

1. **只认契约，不认平台**：core 里禁止 `if (平台 === 'tauri')` 式判断，禁止 import 平台 SDK。
2. **能力可以缺失**：`get()` 取不到返回 `null`，绝不抛异常——"不支持"是正常状态。
3. **全部 Promise**：底层同步 API（localStorage、dbStorage、utools.copyText）由实现侧 `async` 包一层。
4. **探针不许虚报**：`available` 必须与实际可返回的能力一致。
5. **存储必须 namespace**：不同功能模块的 key 不得裸奔撞车。

**枚举能力不要靠猜**：`CAPABILITY_IDS` 从 core 导出（`['clipboard', 'file', 'opener', 'storage']`），
是 `CapabilityId` 类型的唯一真相源；agent 可直接 `import { CAPABILITY_IDS }` 遍历，
或读 `adapter.capabilities.available` 拿当前端的实际清单。

## 一、能力总表

状态图例：**已实现** = 契约 + 五端注册齐全，core 可直接调用；**接口已定** = 契约写进标准、尚无端注册；**占位** = 仅接口草案，未冻结。

| 能力 id | 状态 | Web | Taro | Tauri | uTools | ZTools | 契约文件 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `opener` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | [platform/opener.ts](src/platform/opener.ts) |
| `storage` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | [platform/storage.ts](src/platform/storage.ts) |
| `clipboard` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | [platform/clipboard.ts](src/platform/clipboard.ts) |
| `file` | 已实现 | ✅ | H5 | ✅ | ✅ | ✅ | [platform/file.ts](src/platform/file.ts) |
| `notification` | 占位 | ❌ | ❌ | ❌ | ❌ | ❌ | 见 PLUGIN-STANDARD §10.5 |
| `systemInfo` | 占位 | ❌ | ❌ | ❌ | ❌ | ❌ | 见 PLUGIN-STANDARD §10.5 |

> `file` 在 Taro 一栏写 `H5`：仅 H5 构建注册，微信 / 抖音小程序沙箱没有通用文件系统，按纪律**不注册**而非塞受限实现。

## 二、`opener` —— 打开外部链接（已实现）

**契约**：`openExternal(url): Promise<void>`，只允许 `http/https/mailto`，非法协议抛 `InvalidExternalUrlError`。

| 端 | 底层实现 | 要点 |
| --- | --- | --- |
| Web | `window.open(url, '_blank', 'noopener,noreferrer')` | 新窗口被浏览器拦截时抛错，提示允许弹窗 |
| Taro | H5 走 `window.open`；小程序沙箱走 `setClipboardData` + Toast | 小程序没有系统浏览器入口，**复制链接兜底必须可感知** |
| Tauri | `@tauri-apps/plugin-opener` 的 `openUrl` | Rust 侧注册插件 + permissions |
| uTools | `window.utools.openExternal` | 宿主直接开系统浏览器；宿主缺失时抛错 |
| ZTools | `window.ztools.openExternal`，缺失时退回 `window.open` | 宿主桥接优先，浏览器兜底保可用 |

**降级语义**：取不到 `opener` 时隐藏入口或提示"当前端不支持打开外部链接"。

## 三、`storage` —— KV 数据存储（已实现）

**契约**：`get / set / remove / has / clear / clearAll / keys / namespace(ns)`，JSON 序列化收敛在 core，各端只实现一个极薄的 `StorageDriver`（`readRaw/writeRaw/removeRaw/clearRaw/keysRaw`）。

| 端 | 底层实现 | 要点 |
| --- | --- | --- |
| Web | `localStorage` | 同步 API async 包一层；大容量结构化数据可换 localforage |
| Taro | `Taro.setStorage / getStorage / removeStorage` | 异步原生；key 按平台加命名空间隔离 |
| Tauri | `@tauri-apps/plugin-store`（应用数据目录 JSON 文件） | 不受 origin 隔离影响、无 10MiB 上限；`load()` 结果缓存复用 |
| uTools | `window.utools.dbStorage` | 同步 API async 包一层；实现完全隔离在 adapter |
| ZTools | `window.ztools.dbStorage` | 与 uTools 同构，全局对象不同，**不共用实现** |

**降级语义**：取不到 `storage` 时禁用数据功能或退化为内存态；`clear()` 只清当前 namespace 作用域，`clearAll()` 才全清。

## 四、`clipboard` —— 复制文本（已实现）

**契约**：`copyText(text): Promise<void>`，只写纯文本；**不含读取**（读取剪贴板在多数 WebView 需用户手势/额外权限，隐私敏感，需要时另立能力）。

| 端 | 底层实现 | 要点 |
| --- | --- | --- |
| Web | `navigator.clipboard.writeText`；非安全上下文退回 `textarea + execCommand('copy')` | `http` / `file://` 没有 async clipboard，兜底路径必须保留 |
| Taro | `Taro.setClipboardData` | 异步原生；weapp / tt / h5 通用 |
| Tauri | `navigator.clipboard.writeText` | Tauri 2 webview 原生支持，**无需额外插件** |
| uTools | `window.utools.copyText` | 同步 API async 包一层；宿主缺失时抛错 |
| ZTools | `window.ztools.copyText`，缺失时退回 `navigator.clipboard` | 宿主桥接优先，浏览器兜底保可用 |

**降级语义**：取不到 `clipboard` 时把文本展示给用户手动选中复制，或隐藏"复制"按钮。

## 五、`file` —— 另存 / 打开文本文件（已实现）

**契约**：`saveTextFile({ name, content, mime? }): Promise<boolean>`、`openTextFile({ accept? }): Promise<{ name, content } | null>`。

只处理文本；取消语义是正常返回（另存 `false` / 打开 `null`），不抛错，业务侧无需靠 try/catch 区分取消与失败。

| 端 | 另存 | 打开 | 要点 |
| --- | --- | --- | --- |
| Web | `Blob` + `<a download>` | `<input type="file">` + `file.text()` | 位置由浏览器接管，`true` 只代表下载已触发、不代表已落盘 |
| Taro | 仅 H5 同 Web | 仅 H5 同 Web | 小程序无通用文件系统，`isH5` 为假时整块不注册 |
| Tauri | `plugin-dialog` 的 `save` + `plugin-fs` 的 `writeTextFile` | `open` + `readTextFile` | 需前端插件 + Cargo 依赖 + `lib.rs` 注册 + `capabilities` 放行 |
| uTools | preload 桥接：`utools.showSaveDialog` + `fs.writeFileSync` | `showOpenDialog` + `readFileSync` | 宿主缺对话框 API 或无 Node 时 `fileSupported` 为假 → 不注册 |
| ZTools | 同 uTools（`ztools.showSaveDialog`） | 同 uTools | 全局对象不同，不共用实现 |

**降级语义**：取不到 `file` 时隐藏「导出 / 导入」入口，或退化为把文本展示给用户自行复制。

**Tauri 权限**：`clients/tauri/src-tauri/capabilities/default.json` 已放行 `$HOME / $DESKTOP / $DOCUMENT / $DOWNLOAD / $TEMP`；
存到其它盘符（如 `D:`、`F:`）需在该文件里为 `fs:allow-read-text-file` / `fs:allow-write-text-file` 补 scope。

## 六、`notification` / `systemInfo`（占位）

| 能力 id | 状态 | 草案接口 | 备注 |
| --- | --- | --- | --- |
| `notification` | 占位 | `show(title, options?): Promise<void>` | Web Notifications API、小程序订阅消息、宿主系统通知 |
| `systemInfo` | 占位 | `getHostVersion(): Promise<string \| null>` | 宿主版本探测，纯浏览器端返回 null |

> 占位接口允许按实际需要调整；一旦有端实现并发布即冻结为稳定契约。

## 七、新增一个能力（流程摘要）

1. 在 `core/src/platform/` 定义接口 + 工厂函数，从 `core/src/index.ts` 导出。
2. 在 `CAPABILITY_IDS` 与 `CapabilityMap` 各加一行（两处必须同步）。
3. 各端 `clients/<端>/src/adapter.ts` 注册该能力；**不支持就不注册**，不塞空实现。
4. 明确降级语义，业务侧取不到时怎么办。
5. 同步更新本文第一节总表与对应小节。
6. 至少两个端有实现后再考虑发独立能力包 `@moruteaven/mocha-cap-<id>`。

详细 Checklist 见 [PLUGIN-STANDARD.md §13](../docs/PLUGIN-STANDARD.md)。
