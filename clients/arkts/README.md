## clients/arkts —— mocha 鸿蒙端（ArkTS 壳 + Web 组件）

与其它端的定位一致：**ArkTS 只当壳，业务全部跑在 Web 组件里**。

```
tauri   = Rust 壳      + WebView(WebView2)   → clients/tauri(React + core)
utools  = Electron 壳 + Chromium             → clients/utools(React + core)
harmony = ArkTS 壳    + Web 组件(ArkWeb/Chromium) → clients/web(React + core)   ← 本目录
```

**为什么不走 Taro**：Taro 4.3.2 的 CLI 对 `--type harmony-hybrid` 硬编码加载
`@tarojs/plugin-platform-harmony`，而 npm 上该包最高 3.6.0（依赖 Taro 3.x 全家桶），与 4.3.2 不配套；
鸿蒙本身不要求小程序，ArkWeb 就是 Chromium，直接用现有 web 产物更省事。

### 目录结构

```
clients/arkts/
├─ AppScope/                        # 应用级配置（bundleName、图标）
├─ bridge/
│  └─ mocha-bridge.d.ts            # JS↔ArkTS 桥的协议契约（TS 类型，可 tsc 校验）
└─ entry/
   └─ src/main/
      ├─ ets/entryability/EntryAbility.ets   # UIAbility 入口
      ├─ ets/pages/Index.ets                 # 壳页面：一个 Web 组件
      ├─ ets/bridge/MochaBridge.ets          # registerJavaScriptProxy 注入桥
      └─ resources/rawfile/
         ├─ index.html                # 加载 web 产物的入口页
         └─ bridge.js                 # JS 侧 Promise 化桥（window.mochaHarmony）
```

### 桥协议

ArkTS 用 `registerJavaScriptProxy` 注入 `window.mochaBridge`（同步、JSON 字符串入参/出参）。
JS 侧 `bridge.js` 包装成 `window.mochaHarmony`（Promise）。类型契约见 [bridge/mocha-bridge.d.ts](bridge/mocha-bridge.d.ts)。

| 桥方法 | 状态 |
| --- | --- |
| `clipboardGet` / `clipboardSet` | ArkTS 已实现（`pasteboard`） |
| `fileSaveText` / `fileOpenText` | 骨架，返回 `not-implemented`，待接 `@ohos.file.fs` + 文件选择器 |
| `mediaPick` | 骨架，待接 `@ohos.file.picker` |

### 目录命名与产物

源码目录用小写（`clients/arkts`），产物用分发名（`dist/ArkTS/harmony/`），
与 `clients/utools` → `dist/uTools`、`clients/ztools` → `dist/ZTools` 同一套规则
（映射只写在 `build.config.ts`）。该端**不走 matcha runner**，由 DevEco 编译，
不出现在 `build:taro` / `build:web` 等命令里。

### 如何编译

**本机无法验证**：这台机器没有 DevEco Studio / hvigor / ohpm，ArkTS 代码在此仅静态编写。
在装有 DevEco Studio 的机器上：

1. DevEco 打开 `clients/arkts`（hvigor 工程）；
2. `Sync` 后编译，产物在 `entry/build/default/outputs/default/entry-default-signed.hap`，
   按项目规范归档到 `dist/ArkTS/harmony/`；
3. 把 web 端产物拷进 `entry/src/main/resources/rawfile/web/`，**入口文件名必须是 `entry.js`**
   （`index.html` 硬引这个文件名）；
4. 真机或模拟器（API 12+）安装运行。

### 权限

`module.json5` 声明了 `ohos.permission.INTERNET` 与 `ohos.permission.READ_PASTEBOARD`。
文件选择走系统选择器（不涉及目录权限）。

### 已知限制

- 渲染性能是 Web 水平，不是原生。
- 华为应用市场对纯 Web 壳应用有审核要求；若目标是上架，需要先确认审核口径。
- 图标资源目前是 SVG，DevEco 可能要求 PNG，替换 `AppScope/resources/base/media/app_icon.svg`。
