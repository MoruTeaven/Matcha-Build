import { defineBuildConfig } from '@moruteaven/matcha-build';
import taroPlugin from '@moruteaven/matcha-build-plugin-taro';
import tauriPlugin from '@moruteaven/matcha-build-plugin-tauri';
import utoolsPlugin from '@moruteaven/matcha-build-plugin-utools';
import ztoolsPlugin from '@moruteaven/matcha-build-plugin-ztools';
import react from '@vitejs/plugin-react';

/**
 * 鸿蒙（hybrid）构建是可选目标，默认不参与 build:taro，原因：
 * 1. 编译产物要 DevEco / hvigor / ohpm 工具链（本机通常没有）；
 * 2. Taro 4.3.2 的 CLI 对 `--type harmony-hybrid` 硬编码加载旧包
 *    `@tarojs/plugin-platform-harmony`（npm 最高 3.6.0，依赖 Taro 3.x，
 *    与 4.3.2 不兼容）；真正配套 4.x 的是 `@tarojs/plugin-platform-harmony-hybrid`，
 *    需经 config/index.ts 的 plugins 注册（见该文件条件段）。
 * 在装有 DevEco 的机器上设 MATCHA_INCLUDE_HARMONY=1 启用。
 */
const TARO_PLATFORMS = [
  'weapp',
  'h5',
  'tt',
  ...(process.env.MATCHA_INCLUDE_HARMONY === '1' ? ['harmony-hybrid'] : []),
];

/**
 * mocha 的构建配置 —— 唯一真相源。
 *
 * 新增一个端 = 在 targets 里加一条记录，不需要复制 vite.config.ts /
 * copy-assets.mjs / package.json{type:commonjs} 生成逻辑：那些都由
 * 插件或内核的通用能力处理。
 *
 * runner 插件：内核只内置 vite / static，其余端全部走插件
 * （未注册时构建会报错并提示安装哪个插件包）。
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

  plugins: [taroPlugin, tauriPlugin, utoolsPlugin, ztoolsPlugin],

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
      runner: 'utools',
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
      runner: 'ztools',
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
      // 每个平台产物按 dist/taro/<platform> 归集；鸿蒙见文件顶部注释
      platforms: TARO_PLATFORMS,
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
      // 不钉死 bundle 目标：tauri.conf.json 为 targets: "all"，
      // 各平台原生出包（Windows nsis/msi、Linux deb/AppImage、macOS dmg），
      // 钉死 ['nsis'] 会让 Linux/macOS 静默无产物。
      optional: false,
    },
  },

  gates: {
    enabled: ['manifest-integrity', 'no-core-leak', 'env-leak', 'bom', 'shared-ui-cross-platform'],
  },
});
