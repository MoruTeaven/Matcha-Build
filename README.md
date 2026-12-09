# mocha

一套代码，多端运行。`core/` 是唯一的业务与 UI 真相源，`clients/*` 只放入口、平台适配器与平台清单，构建统一由 `@moruteaven/matcha-build` 编排。

```bash
pnpm install
pnpm build          # 构建全部就绪的端，产物在 dist/
pnpm build:web      # 只构建 web
pnpm verify         # 只跑产物契约门禁
pnpm doctor         # 环境自检
pnpm selfcheck      # 通用自检：配置环境 / 产物 / 发布条件 / 运行时健康
```

- 构建规范（必读）：[docs/BUILD-SPEC.md](docs/BUILD-SPEC.md)
- 构建方案与踩坑记录：[docs/MATCHA-BUILD.md](docs/MATCHA-BUILD.md)
- 构建与发布链路（GitHub Actions 正式版 / 阿里云效内部版）：[docs/CI-CD.md](docs/CI-CD.md)
- 通用自检工具（下游开发者用，CLI + SDK）：[docs/SELFCHECK.md](docs/SELFCHECK.md)
- 更新记录：[CHANGELOG.md](CHANGELOG.md)
