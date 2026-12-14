import { App } from '@moruteaven/mocha-core';
import { installDomPrimitives } from '@moruteaven/mocha-ui-dom';
import { createRoot } from 'react-dom/client';
import { webAdapter } from './adapter';
import { createHarmonyAdapter } from './harmony';

installDomPrimitives();

// 鸿蒙壳（clients/arkts）经 registerJavaScriptProxy 注入了 window.mochaBridge；
// 有它就切鸿蒙适配器（剪贴板/文件/媒体走桥），否则按普通浏览器处理。
const harmonyBridge = window.mochaBridge;
const adapter = harmonyBridge ? createHarmonyAdapter(harmonyBridge) : webAdapter;

const container = document.getElementById('root');
if (!container) throw new Error('缺少 #root 挂载点');

createRoot(container).render(<App adapter={adapter} />);
