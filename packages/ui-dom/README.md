# @moruteaven/mocha-ui-dom

摩卡跨端 UI 契约（`Stack` / `Text` / `Button` / `Box`）的 DOM 实现——web / uTools / ZTools / tauri 四个 DOM 端共用一份；小程序端在 Taro 项目内实现（`rpx` 换算），不归本包。

## 用法

各 DOM 端入口 `install` 一次，共享页面代码即可使用契约组件：

```tsx
// clients/web/src/main.tsx
import { installDomPrimitives } from '@moruteaven/mocha-ui-dom';

installDomPrimitives();
```

```tsx
// 写在 core/src/ui 的共享页面（五端一份，各端渲染为对应控件）
import { Stack, Text, Button } from '@moruteaven/mocha-core';

<Stack direction="column" gap={16} padding={24}>
  <Text size="title">摩卡</Text>
  <Button onPress={fn}>开始</Button>
</Stack>
```

语义属性（`gap` / `padding` 单位为 px）在各 DOM 端一致；需要逃生口时传 `style`。

## 依赖

- peer：`@moruteaven/mocha-core`（UI 契约与 `installPrimitives`）

MIT License.
