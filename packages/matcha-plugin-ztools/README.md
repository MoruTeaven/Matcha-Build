# @moruteaven/matcha-build-plugin-ztools

[matcha-build](https://www.npmjs.com/package/@moruteaven/matcha-build) 的 ZTools 插件：vite 出前端产物 + ZTools 插件清单（`plugin.json` / `preload.js`）就位与校验。

## 用法

```ts
// build.config.ts
import { defineBuildConfig } from '@moruteaven/matcha-build';
import ztoolsPlugin from '@moruteaven/matcha-build-plugin-ztools';

export default defineBuildConfig({
  plugins: [ztoolsPlugin],
  targets: {
    ztools: {
      runner: 'ztools',
      dir: 'clients/ztools',
      outDir: 'dist/ZTools',
      plugins: [/* vite 插件 */],
      manifest: {
        kind: 'ztools',
        copy: ['plugin.json', 'preload.js'],
        generate: { 'package.json': { type: 'commonjs' } },
        require: ['plugin.json', 'preload.js', 'logo.png'],
      },
      assets: ['core/assets/logo.png'],
    },
  },
});
```

`matcha build ztools` 产出可直接发布到 ZTools 插件市场的插件目录。

## 依赖

- peer：`@moruteaven/matcha-build`（内核导出 `applyManifest` / `applyAssets`，本插件复用，不重写拷贝/校验逻辑）

MIT License.
