import { createElement } from 'react';
import {
  installPrimitives,
} from '@moruteaven/mocha-core';
import type {
  BoxProps,
  ButtonProps,
  PrimitivesHost,
  StackProps,
  TextProps,
  TextSize,
} from '@moruteaven/mocha-core';

/**
 * UI 契约的 DOM 实现：web / uTools / ZTools / tauri 四个端共用（同为 DOM 环境）。
 * 仅在此处出现平台标签——core/src/ui 由门禁保证不出现（BUILD-SPEC §3.5）。
 */

const TEXT_SIZE_PX: Record<TextSize, number> = { title: 24, body: 16, caption: 14 };

function Stack({ direction = 'column', gap = 0, align, justify, padding = 0, style, children }: StackProps) {
  return createElement(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: direction,
        gap,
        alignItems: align,
        justifyContent: justify,
        padding,
        ...style,
      },
    },
    children,
  );
}

function Text({ size = 'body', color, style, children }: TextProps) {
  return createElement(
    'span',
    { style: { fontSize: TEXT_SIZE_PX[size], color, ...style } },
    children,
  );
}

function Button({ onPress, disabled, style, children }: ButtonProps) {
  return createElement(
    'button',
    {
      onClick: onPress,
      disabled,
      style: {
        padding: '8px 16px',
        border: '1px solid #d1d5db',
        borderRadius: 8,
        background: '#fff',
        cursor: disabled ? 'default' : 'pointer',
        ...style,
      },
    },
    children,
  );
}

function Box({ padding = 0, style, children }: BoxProps) {
  return createElement('div', { style: { padding, ...style } }, children);
}

export const domPrimitives: PrimitivesHost = { Stack, Text, Button, Box };

/** 各 Web 系端入口调用一次 */
export function installDomPrimitives(): void {
  installPrimitives(domPrimitives);
}
