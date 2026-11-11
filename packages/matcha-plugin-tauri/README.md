# @moruteaven/matchabuild-plugin-tauri

[matchabuild](https://www.npmjs.com/package/@moruteaven/matchabuild) 的 Tauri 插件：vite 产出前端资源，可选调用 Tauri CLI 打桌面安装包（`bundle`，如 nsis）。

## 用法

```ts
// build.config.ts
import { defineBuildConfig } from '@moruteaven/matchabuild';
import tauriPlugin from '@moruteaven/matchabuild-plugin-tauri';

export default defineBuildConfig({
  plugins: [tauriPlugin],
  targets: {
    tauri: {
      runner: 'tauri',
      dir: 'clients/tauri',
      outDir: 'dist/tauri/desktop',
      plugins: [/* vite 插件 */],
      bundle: ['nsis'],   // 可选：安装包目标
      optional: true,     // Rust 工具链未就绪时跳过打包、仍出前端资源
    },
  },
});
```

`matcha build tauri` 先用内核 vite runner 出前端，再调用 `tauri build` 出安装包；未安装 `@tauri-apps/cli` 时优雅降级为只出前端并给出提示。

## 依赖

- peer：`@moruteaven/matchabuild`
- 桌面安装包需要 Rust 工具链与 `@tauri-apps/cli`。

MIT License.
