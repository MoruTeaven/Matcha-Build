import { View, Text as TaroText, Button as TaroButton } from '@tarojs/components';
import type {
  BoxProps,
  ButtonProps,
  PrimitivesHost,
  StackProps,
  TextProps,
  TextSize,
} from '@moruteaven/mocha-core';

/**
 * UI 契约的小程序实现（weapp / tt / h5 共用 taro 组件层）。
 * 仅在此处出现 taro 组件——core/src/ui 由门禁保证不出现（BUILD-SPEC §3.5）。
 *
 * 单位说明：taro 的 inline style 不经 pxtransform，这里显式写 rpx
 * （750 设计稿，1px = 2rpx），实现随屏宽自适应；页面级自定义 style
 * 里传的数字会按小程序逻辑像素处理（不缩放），需要自适应时用语义 props。
 */

const TEXT_SIZE_RPX: Record<TextSize, string> = { title: '48rpx', body: '32rpx', caption: '28rpx' };

const rpx = (value: number | undefined): string | undefined =>
  value === undefined ? undefined : `${value * 2}rpx`;

function Stack({ direction = 'column', gap = 0, align, justify, padding = 0, style, children }: StackProps) {
  return (
    <View
      style={{
        display: 'flex',
        flexDirection: direction,
        gap: rpx(gap),
        alignItems: align,
        justifyContent: justify,
        padding: rpx(padding),
        ...style,
      }}
    >
      {children}
    </View>
  );
}

function Text({ size = 'body', color, style, children }: TextProps) {
  return <TaroText style={{ fontSize: TEXT_SIZE_RPX[size], color, ...style }}>{children}</TaroText>;
}

function Button({ onPress, disabled, style, children }: ButtonProps) {
  return (
    <TaroButton onClick={onPress} disabled={disabled} size="mini" style={style}>
      {children}
    </TaroButton>
  );
}

function Box({ padding = 0, style, children }: BoxProps) {
  return <View style={{ padding: rpx(padding), ...style }}>{children}</View>;
}

export const taroPrimitives: PrimitivesHost = { Stack, Text, Button, Box };
