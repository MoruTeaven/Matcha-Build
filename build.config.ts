import { defineBuildConfig } from '@moruteaven/matchabuild';
import taroPlugin from '@moruteaven/matchabuild-plugin-taro';
import tauriPlugin from '@moruteaven/matchabuild-plugin-tauri';
import react from '@vitejs/plugin-react';

/**
 * mocha 的构建配置 —— 唯一真相源。
 *
 * 新增一个端 = 在 targets 里加一条记录，不需要复制 vite.config.ts /
 * copy-assets.mjs / package.json{type:commonjs} 生成逻辑：那些都由
 * @moruteaven/matchabuild 的 manifest 步骤统一处理。
 *
 * runner 插件：内核只内置 vite / static；taro 与 tauri 由下面的 plugins 注册
 * （对应 target 的 runner 字段走插件，未注册时构建会报错并提示安装插件包）。
 *
 * 源码目录用小写（clients/utools、clients/ztools），产物用平台规范名
 * （dist/uTools、dist/ZTools），映射只写在 outDir。
 */
export default defineBuildConfig({
  app: {
    name: 'mocha',
    displayName: '摩卡',
    versionFrom: 'package.json',
  },

  plugins: [taroPlugin, tauriPlugin],

  core: {
    root: 'core/src',
    alias: '@moruteaven/mocha-core',
    mode: 'source',
  },

  outDir: 'dist',

  targets: {
    web: {
      runner: 'vite',
      dir: 'clients/web',
      outDir: 'dist/web',
      base: '/',
      plugins: [react()],
      env: { VITE_PLATFORM: 'web' },
      define: { __PLATFORM__: 'web' },
      port: 5180,
    },

    utools: {
      runner: 'vite',
      dir: 'clients/utools',
      outDir: 'dist/uTools',
      base: './',
      plugins: [react()],
      env: { VITE_PLATFORM: 'utools' },
      define: { __PLATFORM__: 'utools' },
      port: 5181,
      manifest: {
        kind: 'utools',
        copy: ['plugin.json', 'preload.js'],
        generate: { 'package.json': { type: 'commonjs' } },
        require: ['plugin.json', 'preload.js', 'logo.png'],
      },
      // 共享资产统一住 core/assets/（路径相对仓库根解析）
      assets: ['core/assets/logo.png'],
    },

    ztools: {
      runner: 'vite',
      dir: 'clients/ztools',
      outDir: 'dist/ZTools',
      base: './',
      plugins: [react()],
      env: { VITE_PLATFORM: 'ztools' },
      define: { __PLATFORM__: 'ztools' },
      port: 5182,
      manifest: {
        kind: 'ztools',
        copy: ['plugin.json', 'preload.js'],
        generate: { 'package.json': { type: 'commonjs' } },
        require: ['plugin.json', 'preload.js', 'logo.png'],
      },
      assets: ['core/assets/logo.png'],
    },

    taro: {
      runner: 'taro',
      dir: 'clients/taro',
      outDir: 'dist/taro',
      // 每个平台产物按 dist/taro/<platform> 归集：weapp（微信）/ tt（抖音）/ h5
      platforms: ['weapp', 'h5', 'tt'],
    },

    tauri: {
      runner: 'tauri',
      dir: 'clients/tauri',
      // 预建平台层：现只有桌面端，将来接 iOS/Android 时产物落 dist/tauri/<mobile-platform>/
      outDir: 'dist/tauri/desktop',
      plugins: [react()],
      base: '/',
      env: { VITE_PLATFORM: 'tauri' },
      define: { __PLATFORM__: 'tauri' },
      port: 1420,
      bundle: ['nsis'],
      // Rust 工具链未就绪时只跳过打包，前端产物仍会生成
      optional: true,
    },
  },

  gates: {
    enabled: ['manifest-integrity', 'no-core-leak', 'env-leak', 'bom', 'shared-ui-cross-platform'],
  },
});
