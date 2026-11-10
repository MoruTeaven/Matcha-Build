# tools/vendor

存放**非 npm 的第三方脚本/二进制**（平台方只提供压缩包或裸二进制的工具）。

规则见 [docs/BUILD-SPEC.md §3.3](../../docs/BUILD-SPEC.md)。要点：

1. 每个工具一个子目录：`tools/vendor/<name>/`
2. 每个子目录**必须**含 `VENDOR.json`，字段：`name` `version` `source` `license` `sha256` `why` `update`
3. 许可证必须是 MIT / Apache-2.0 / BSD 等非传染性协议且允许商用；GPL/AGPL 不得入库
4. 单个二进制超过 10 MB 不得入库，改为写 `FETCH.md` 说明获取方式
5. 没有 `VENDOR.json` 的内容视为违规

当前为空：五个端都不需要裸二进制，全部依赖都通过 npm 获取。
