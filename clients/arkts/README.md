## clients/arkts —— mocha 鸿蒙端（ArkTS 壳 + Web 组件）

与其它端的定位一致：**ArkTS 只当壳，业务全部跑在 Web 组件里**。

```
tauri  = Rust 壳     + WebView(WebView2)        → clients/tauri(React + core)
utools = Electron 壳 + Chromium                 → clients/utools(React + core)
arkts  = ArkTS 壳    + Web 组件(ArkWeb/Chromium) → clients/web(React + core)   ← 本目录
```

**为什么不走 Taro**：Taro 4.3.2 的 CLI 对 `--type harmony-hybrid` 硬编码加载
`@tarojs/plugin-platform-harmony`，npm 上该包最高 3.6.0（依赖 Taro 3.x 全家桶），与 4.3.2 不配套；
鸿蒙本身不要求小程序，ArkWeb 就是 Chromium，直接用现有 web 产物更省事。

### 目录结构

```
clients/arkts/
├─ AppScope/                        # 应用级配置（bundleName、图标）
└─ entry/src/main/
   ├─ ets/entryability/EntryAbility.ets   # UIAbility 入口
   ├─ ets/pages/Index.ets                 # 壳页面：一个 Web 组件，加载 rawfile/web/index.html
   ├─ ets/bridge/MochaBridge.ets          # registerJavaScriptProxy 注入能力桥
   └─ resources/rawfile/web/              # build:arkts 产物（gitignore，构建后拷入）
```

### 能力桥

ArkTS 用 `registerJavaScriptProxy` 注入 `window.mochaBridge`（同步，JSON 字符串入参/出参）。
前端 `clients/web/src/main.tsx` 检测到它就用 `clients/web/src/harmony.ts` 的 harmonyAdapter，
否则走普通浏览器适配器。契约唯一真相源：`core/src/platform/harmony-bridge.ts`。

| 桥方法 | 状态 |
| --- | --- |
| `clipboardGet` / `clipboardSet` | 已实现（`@ohos.pasteboard`） |
| `fileSaveText` / `fileOpenText` | 骨架，返回 `not-implemented`，待接 `@ohos.file.fs` + 文件选择器 |
| `mediaPick` | 骨架，待接 `@ohos.file.picker` |

### 目录命名与产物

源码目录小写 `clients/arkts`，产物用分发名 `dist/ArkTS/harmony/`
（与 `clients/utools` → `dist/uTools` 同一套规则，映射只写在 `build.config.ts`）。

### 如何构建与运行

1. `pnpm build:arkts` —— 产 web 前端到 `dist/ArkTS/harmony/web/`（`base: './'`，相对路径，ArkWeb 可解析）
2. 把 `dist/ArkTS/harmony/web/` 整个拷进 `entry/src/main/resources/rawfile/web/`
3. DevEco Studio 打开 `clients/arkts`，Sync 后编译；.hap 在
   `entry/build/default/outputs/default/entry-default-signed.hap`，归档到 `dist/ArkTS/harmony/`
4. 真机或模拟器（API 12+）安装运行

**本机无法验证**：这台机器没有 DevEco Studio / hvigor / ohpm，ArkTS 代码在此仅静态编写，未编译过。

### 权限

`module.json5` 声明了 `ohos.permission.INTERNET` 与 `ohos.permission.READ_PASTEBOARD`。
文件选择走系统选择器（不涉及目录权限）。

### 已知限制

- 渲染性能是 Web 水平，不是原生。
- 华为应用市场对纯 Web 壳应用有审核要求；若目标是上架，需要先确认审核口径。
- 图标资源目前是 SVG，DevEco 可能要求 PNG，替换 `AppScope/resources/base/media/app_icon.svg`。
- ArkWeb 的新窗口与下载需要 ArkTS 侧 `onWindowNew` / `onDownloadStart` 接管，当前未实现
  （`opener` 因此在鸿蒙上标「未验证」）。
