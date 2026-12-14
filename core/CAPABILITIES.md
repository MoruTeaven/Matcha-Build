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

**枚举能力不要靠猜**：`CAPABILITY_IDS` 从 core 导出（`['clipboard', 'file', 'image', 'opener', 'share', 'storage', 'video']`），
是 `CapabilityId` 类型的唯一真相源；agent 可直接 `import { CAPABILITY_IDS }` 遍历，
或读 `adapter.capabilities.available` 拿当前端的实际清单。

## 一、能力总表

状态图例：**已实现** = 契约冻结 + 目标端注册齐全（哪些端是目标端见下表）；**接口已定** = 契约写进标准、尚无端注册；**占位** = 仅接口草案，未冻结。

| 能力 id | 状态 | Web | Taro | Tauri | uTools | ZTools | 鸿蒙 | 契约文件 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `opener` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ | [platform/opener.ts](src/platform/opener.ts) |
| `storage` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | [platform/storage.ts](src/platform/storage.ts) |
| `clipboard` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | [platform/clipboard.ts](src/platform/clipboard.ts) |
| `file` | 已实现 | ✅ | H5·微信 | ✅ | ✅ | ✅ | ❌ | [platform/file.ts](src/platform/file.ts) |
| `image` | 已实现 | ✅ | H5·微信·抖音 | ✅ | ❌ | ❌ | ❌ | [platform/image.ts](src/platform/image.ts) |
| `video` | 已实现 | ✅ | H5·微信 | ✅ | ❌ | ❌ | ❌ | [platform/video.ts](src/platform/video.ts) |
| `share` | 已实现 | ✅ | H5·微信 | ❌ | ❌ | ❌ | ❌ | [platform/share.ts](src/platform/share.ts) |
| `systemInfo` | 已实现 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | [platform/system-info.ts](src/platform/system-info.ts) |
| `notification` | 占位 | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | 见 PLUGIN-STANDARD §10.8 |

## 鸿蒙端（clients/arkts）

鸿蒙不走 Taro（Taro 4.3.2 的 harmony 插件与 4.x 不配套），也不用 ArkUI 原生重写 UI：
**ArkTS 只当壳，业务跑在 ArkWeb 的 Chromium 里**，与 tauri / utools 同构。

```
ArkTS 壳（clients/arkts）→ Web 组件加载 rawfile/web/index.html
                          ↑ pnpm build:arkts 产出（dist/ArkTS/harmony/web，base './'）
桥：registerJavaScriptProxy 注入 window.mochaBridge（同步，JSON 字符串入参/出参）
前端：clients/web/src/main.tsx 检测到 window.mochaBridge 就切 harmonyAdapter
```

- 桥契约：[platform/harmony-bridge.ts](src/platform/harmony-bridge.ts)（唯一真相源）
- ArkTS 实现：`clients/arkts/entry/src/main/ets/bridge/MochaBridge.ets`
- 前端适配器：`clients/web/src/harmony.ts`

| 能力 | 鸿蒙底层 | 状态 |
| --- | --- | --- |
| `clipboard` | `@ohos.pasteboard`（ArkTS 侧） | 已实现 |
| `storage` | `localStorage`（domStorageAccess） | 已实现 |
| `systemInfo` | Client Hints / UA（同 Web） | 已实现 |
| `opener` | `window.open`（需 ArkWeb 放行新窗口） | 未验证 |
| `file` | 待接 `@ohos.file.fs` + 文件选择器 | 骨架，返回 `not-implemented` |
| `image` / `video` | 待接 `@ohos.file.picker` | 骨架，返回 `not-implemented` |
| `share` | 暂无 | 不支持 |

构建：`pnpm build:arkts` → 产物拷进 `clients/arkts/entry/src/main/resources/rawfile/web/`
→ DevEco 编译 .hap。本机无 DevEco / hvigor / ohpm，ArkTS 侧仅静态编写、未编译验证。

> Taro 一栏写 `H5·微信` 表示只有这两种运行环境注册；抖音小程序（tt）没有任何对应 API，按纪律**不注册**而非塞受限实现。
> `share` 在桌面三端不注册：桌面系统没有通用的「转发给好友」入口，转发语义不成立（另存请用 `file.saveTextFile`）。
> `image` / `video` 在 Tauri 走 asset 协议（`convertFileSrc`），uTools / ZTools 暂不注册（需 `file://` 信任，见第六节）。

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

**`saveTextFile` 是可选方法**：有的端能打开文件却没有「让用户选保存位置」的能力，这类端整个方法都不提供，调用前必须判断 `file.saveTextFile` 是否存在。

| 端 | 另存 | 打开 | 要点 |
| --- | --- | --- | --- |
| Web | `Blob` + `<a download>` | `<input type="file">` + `file.text()` | 位置由浏览器接管，`true` 只代表下载已触发、不代表已落盘 |
| Taro H5 | 同 Web | 同 Web | 与微信小程序共用同一个 adapter，按 `getEnv()` 分派 |
| 微信小程序 | `saveFileToDisk`（**仅 PC 微信**） | `chooseMessageFile` + `FileSystemManager.readFileSync` | 手机端不提供另存：`saveFileToDisk` 在手机上必失败，故不注册该方法 |
| Tauri | `plugin-dialog` 的 `save` + `plugin-fs` 的 `writeTextFile` | `open` + `readTextFile` | 需前端插件 + Cargo 依赖 + `lib.rs` 注册 + `capabilities` 放行 |
| uTools | preload 桥接：`utools.showSaveDialog` + `fs.writeFileSync` | `showOpenDialog` + `readFileSync` | 宿主缺对话框 API 或无 Node 时 `fileSupported` 为假 → 不注册 |
| ZTools | 同 uTools（`ztools.showSaveDialog`） | 同 uTools | 全局对象不同，不共用实现 |
| 抖音小程序 | 不注册 | 不注册 | 有 `FileSystemManager`（仅沙箱内）与 `openDocument`，但没有「选文件 / 存到磁盘 / 转发文件」任何一个出入口 |

**小程序的平台事实**（决定了为什么这里只能做到这些）：

1. `chooseMessageFile` 只**能从聊天记录里选文件**，小程序没有访问手机文件管理器的 API，所以「从手机打开文件」这条路径平台根本不存在。
2. `saveFileToDisk` 官方标注**仅在 PC 端支持**，手机上调用必然失败，所以手机端不提供另存；手机端想让用户拿到文件，只能走 `share`（转发到聊天，由用户自行保存）——`openDocument` 预览不支持 `.txt` 这类纯文本，指望不上。

**抖音小程序为什么整个不注册**：它的能力结构和微信**不一样**，不是「少几个 API」而是「有进无出」——
`FileSystemManager`（沙箱内读写）和 `openDocument`（预览 pdf/doc 等）都支持，但
`chooseMessageFile`、`saveFileToDisk`、`shareFileMessage` **一个都没有**（依据 Taro 4.3.2 类型标注：
前两者 `@supported weapp`，`saveFileToDisk` 为 `weapp, alipay`）。
也就是说它能往沙箱写文件，却没有任何 API 把文件交给用户，也没有入口让用户选文件进来；
可选的只有 `chooseImage` / `chooseVideo` 这类媒体能力，与文本文件无关。
因此这里不塞「只能读沙箱内文件」的半残实现，文本导出退化为 `clipboard.copyText`。

**为什么不直接对接 Taro 的「统一 API」**：Taro 的文件 API 只是名字统一，H5 端全是空壳
（`chooseMessageFile` 是 `permanentlyNotSupport`，`saveFileToDisk` / `shareFileMessage` / `getFileSystemManager` 是 `temporarilyNotSupport`），
而且这些空壳在**生产构建里返回成功**（`taro-h5/dist/index.esm.js:193,233`：`NODE_ENV === 'production'` 时 `handle.success({ errMsg: '不支持 API' })`，只有开发环境才 fail）。
直接对接会导致上线后「导出」弹成功但文件没生成、「导入」拿到 `undefined` 再崩在别处——比不注册更糟。
详见 [clients/taro/src/file.ts](../clients/taro/src/file.ts) 顶部注释。

**降级语义**：取不到 `file` 时隐藏「导出 / 导入」入口，或退化为把文本展示给用户自行复制；不要因为缺 `saveTextFile` 就整个能力当成不可用（小程序手机端仍能打开文件）。

**Tauri 权限**：`clients/tauri/src-tauri/capabilities/default.json` 已放行 `$HOME / $DESKTOP / $DOCUMENT / $DOWNLOAD / $TEMP`；
存到其它盘符（如 `D:`、`F:`）需在该文件里为 `fs:allow-read-text-file` / `fs:allow-write-text-file` 补 scope。

## 六、`image` / `video` —— 从相册选取媒体（已实现）

**契约**（共享类型见 [platform/media.ts](src/platform/media.ts)）：

```ts
pickImage(options?): Promise<PickedMedia[] | null>
pickVideo(options?): Promise<PickedMedia[] | null>
// PickedMedia = { name, url, mime, size?, dispose? }
```

**为什么图片、视频、文件是三个能力**：三者在宿主里调起的是三个不同的系统界面——图片进相册（还能拍照）、
视频进相册、文件进文件管理器。用 `accept` / MIME 表达这层差异并不可靠（同一个 `accept="image/*"`
在部分安卓 ROM 上弹的仍是文件管理器），而调用方想表达的是**意图**（"我要一张图"）而不是文件类型。
这也贴合宿主 API 的真实形态：微信 / 抖音里 `chooseImage`、`chooseVideo`、`chooseMessageFile` 本来就是三个接口。

**为什么返回 url 而不是 base64**：视频动辄几十上百 MB，转 base64 会让内存与主线程同时崩。
`url` 是「宿主可直接渲染的地址」，各端给的形态不同：

| 端 | `url` 形态 | `dispose` |
| --- | --- | --- |
| Web / Taro H5 | `blob:` URL | **必须调用**，否则反复选图会泄漏 |
| 微信 / 抖音小程序 | 临时文件路径（直接给 `<image>` / `<video>` 的 src） | 无，临时文件由宿主回收 |

| 端 | 图片 | 视频 | 要点 |
| --- | --- | --- | --- |
| Web | `<input accept="image/*">` | `<input accept="video/*">` | 桌面进文件选择器，移动端由系统映射成「照片图库 / 相册」 |
| Taro H5 | 同 Web | 同 Web | **不用** `Taro.chooseImage`，原因见下 |
| 微信小程序 | `chooseImage`（相册 / 拍照） | `chooseVideo`（单文件，最长 60 秒） | 返回临时路径，可直接渲染 |
| 抖音小程序 | `chooseImage` | 不注册 | `chooseVideo` 不在 Taro 跨端标注内（`weapp, h5, rn`） |
| Tauri | `dialog.open` + `convertFileSrc` | 同左 | asset 协议 scope 与 fs 权限同域（见 src-tauri/tauri.conf.json） |
| uTools / ZTools | 不注册 | 不注册 | 见下方"uTools / ZTools 为什么暂不注册" |

**H5 的一个坑**：Taro 的 `chooseImage` / `chooseMedia` 在 h5 是真实实现（不是空壳），但
`taro-h5/dist/api/media/video/chooseMedia.js:157` 对视频做了 `readAsDataURL`——几十 MB 的视频会同时打爆内存与主线程，
而且图片的 blob URL 也不回收。所以 H5 分支走浏览器原生 `input`，拿 blob URL 并交给调用方 `dispose()`。

**uTools / ZTools 为什么暂不注册**：Electron 要把「本地路径」变成能塞进 `src` 的地址，只能依赖
宿主以 `file://` 加载页面（未经真机验证），或读文件转 base64（视频会撑爆内存）。两者都不可靠，
待验证后再落地；在此之前桌面用户走「拖文件进窗口」更自然。Tauri 走 asset 协议无此问题，
`convertFileSrc` 直接给可渲染地址，scope 与 fs 读写权限同域。

**降级语义**：取不到能力就不渲染入口。`multiple` 默认 `false`、`max` 默认 7（微信自身上限是 9）；
视频很多平台只支持单选（微信 `chooseVideo` 就是），此时 `multiple` 会被忽略。

## 七、`share` —— 转发文本文件（已实现）

**契约**：`shareTextFile({ name, content, mime? }): Promise<boolean>`，转发给其它人 / 应用；用户取消返回 `false`，平台不支持或真实失败才抛错。

与 `file.saveTextFile` 的分工是刻意的：**另存是存储动作**（落到用户选的位置），**转发是分享动作**（交给系统面板，不保证落盘）。混成一个方法会让调用方无法表达意图。

| 端 | 底层实现 | 要点 |
| --- | --- | --- |
| Web / Taro H5 | `navigator.share({ files })` | 需安全上下文 + 浏览器支持文件分享（`navigator.canShare`）；不支持时**抛错而不是退化成下载** |
| 微信小程序 | `shareFileMessage({ filePath, fileName })` | 先把内容写到 `USER_DATA_PATH` 下的临时文件再转发；手机与 PC 微信都可用 |
| Tauri / uTools / ZTools / 抖音小程序 | 不注册 | 桌面系统没有通用「转发给好友」入口；抖音无 `shareFileMessage` |

**降级语义**：取不到 `share` 时直接不渲染转发按钮。不要退化成下载——那是 `file.saveTextFile` 的职责，偷偷替换会让用户以为转发了、实际只拿到个文件。

## 八、`systemInfo` —— 系统与版本（已实现）

**契约**：`getSystemInfo(): Promise<{ system, version } | null>`——**只有两个变量**，刻意不返回 `"Android 11"` 这种拼串：
各端本来就是各写各的格式（`"Android 11"` / `"iOS 16.0"` / `"Windows 10.0.22631"`），合到一起业务侧还得再拆一遍，拆错就是脏数据。

| 端 | 底层实现 | system | version | 要点 |
| --- | --- | --- | --- | --- |
| Web / Taro H5 / 鸿蒙 ArkWeb | `navigator.userAgentData` 高熵 `platform` + `platformVersion`，UA 兜底 | ✅ | ⚠️ | Chrome 110+ 把 UA 里的 Android 一律冻结成 `10`，只有 Client Hints 是真的；Safari / WKWebView 的 macOS UA 永远是 `10_15_7` |
| 微信小程序 | `getDeviceInfo()` 的 `system` / `platform` | ✅ | ✅ | 拼串交 core 的 `parseSystemString` 拆；`getSystemInfoSync()` 已在小程序侧废弃，只作旧基础库兜底 |
| 抖音小程序 | `getDeviceInfo()` | ✅ | ✅ | 与微信同构，字段名一致 |
| Tauri | `@tauri-apps/plugin-os` 的 `type()` + `version()` | ✅ | ✅ | 同步 API（启动时注入窗口）；需 Cargo 依赖 + `lib.rs` 注册 + `os:default` 权限 |
| uTools | preload 桥接 `process.platform` + `process.getSystemVersion()` | ✅ | ✅ | 桥接只给原始值（`win32` / `darwin` / `linux`），归一化在 core；宿主不给 `process` 就不注册 |
| ZTools | 同 uTools | ✅ | ✅ | 全局对象不同，不共用实现 |

**语义约定**（三条，写进契约注释）：

1. `version` 原样保留宿主格式，不做「友好化」——Windows 内核 `10.0.22631` 才是 11，但把内核版本映射成市场名要维护一张随时过期的表，宁可不做。
2. 宿主给不出可信版本时 `version` 是空字符串，**不编一个看起来像真的数字**（例如鸿蒙 UA 只有大版本、Linux 的 Client Hints 版本为空）。
3. 本端完全无法判定时返回 `null`，由业务侧降级；能力内部已 try/catch，**绝不抛异常**。

**降级语义**：取不到 `systemInfo` 或拿到 `null` 时，界面只显示平台名（`__PLATFORM__`），不要显示「未知系统 Windows 0」这类捏造值。

## 九、`notification`（占位）

| 能力 id | 状态 | 草案接口 | 备注 |
| --- | --- | --- | --- |
| `notification` | 占位 | `show(title, options?): Promise<void>` | Web Notifications API、小程序订阅消息、宿主系统通知 |

> 占位接口允许按实际需要调整；一旦有端实现并发布即冻结为稳定契约。

## 十、新增一个能力（流程摘要）

1. 在 `core/src/platform/` 定义接口 + 工厂函数，从 `core/src/index.ts` 导出。
2. 在 `CAPABILITY_IDS` 与 `CapabilityMap` 各加一行（两处必须同步）。
3. 各端 `clients/<端>/src/adapter.ts` 注册该能力；**不支持就不注册**，不塞空实现。
4. 明确降级语义，业务侧取不到时怎么办。
5. 同步更新本文第一节总表与对应小节。
6. 至少两个端有实现后再考虑发独立能力包 `@moruteaven/mocha-cap-<id>`。

详细 Checklist 见 [PLUGIN-STANDARD.md §13](../docs/PLUGIN-STANDARD.md)。
