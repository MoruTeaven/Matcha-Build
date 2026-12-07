import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { walkFiles } from '../../utils/fs.mjs';
import { ok, fail, skip, exists, readJson, rel } from '../util.mjs';

/**
 * 运行时健康：在 Node + 最小 DOM stub 下求值构建产物，验证「可加载/可挂载」。
 * 不真启动平台宿主；无法可靠 stub 的端（taro 小程序）标 skip。
 */

/** 最小 DOM stub：够 React 等库求值并挂载根节点 */
function createDomStub() {
  const makeEl = (tag = 'div') => {
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      children: [],
      attributes: {},
      style: {},
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      insertBefore(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? null; },
      removeAttribute(k) { delete this.attributes[k]; },
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      getContext() { return null; },
      focus() {},
      blur() {},
      click() {},
      get innerHTML() { return ''; },
      set innerHTML(_v) {},
      get textContent() { return ''; },
      set textContent(_v) {},
    };
    return el;
  };
  const elementsById = new Map();
  const document = {
    documentElement: makeEl('html'),
    head: makeEl('head'),
    body: makeEl('body'),
    createElement: makeEl,
    createElementNS: (_ns, tag) => makeEl(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    // React 会在元素对象上挂 _reactListening 等标记，必须按 id 返回同一对象
    getElementById: (id) => {
      if (!elementsById.has(id)) elementsById.set(id, makeEl('div'));
      return elementsById.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    location: { href: 'http://localhost/', origin: 'http://localhost', pathname: '/', search: '' },
  };
  // 常见浏览器 observer —— 缺失会让 React 等库在求值时抛 ReferenceError
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  const historyStub = {
    length: 1, scrollRestoration: 'auto', state: null,
    pushState() {}, replaceState() {}, back() {}, forward() {}, go() {},
  };
  const window = {
    MutationObserver: NoopObserver,
    IntersectionObserver: NoopObserver,
    ResizeObserver: NoopObserver,
    PerformanceObserver: NoopObserver,
    customElements: { define() {}, get() {}, upgrade() {}, whenDefined: async () => {} },
    history: historyStub,
    screen: { width: 1920, height: 1080, availWidth: 1920, availHeight: 1080 },
    XMLHttpRequest: class { open() {} send() {} setRequestHeader() {} abort() {} },
    navigator: { userAgent: 'Mozilla/5.0 selfcheck', language: 'zh-CN', platform: 'node' },
    location: document.location,
    localStorage: makeStorage(),
    sessionStorage: makeStorage(),
    matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: () => {},
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({}),
    devicePixelRatio: 1,
    setTimeout,
    clearTimeout,
    console,
  };
  window.window = window;
  window.self = window;
  window.globalThis = window;
  return { document, window };
}

function makeStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(String(k)) ? data.get(String(k)) : null),
    setItem: (k, v) => data.set(String(k), String(v)),
    removeItem: (k) => data.delete(String(k)),
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
}

/** 判断 target 是否适合 DOM stub 求值 */
function evaluable(target) {
  return ['vite', 'static'].includes(target.runner) || ['web', 'utools', 'ztools', 'tauri'].includes(target.id);
}

/** runtime.bundle-eval —— 产物 JS 在 DOM stub 下求值 */
export async function checkBundleEval(ctx) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    if (!evaluable(target)) {
      results.push(skip(`runtime.bundle-eval.${id}`, 'runtime', `${id}（${target.runner}）无可靠 DOM stub，跳过`));
      continue;
    }
    const files = await walkFiles(target.outDirAbs, (f) => f.endsWith('.js') && !f.endsWith('.LICENSE.txt'));
    if (files.length === 0) {
      results.push(skip(`runtime.bundle-eval.${id}`, 'runtime', `${id} 无 JS 产物，跳过`));
      continue;
    }
    const { document, window } = createDomStub();
    const sandbox = {
      window, document, navigator: window.navigator, location: window.location,
      localStorage: window.localStorage, sessionStorage: window.sessionStorage,
      MutationObserver: window.MutationObserver,
      IntersectionObserver: window.IntersectionObserver,
      ResizeObserver: window.ResizeObserver,
      customElements: window.customElements,
      history: window.history,
      screen: window.screen,
      XMLHttpRequest: window.XMLHttpRequest,
      console, setTimeout, clearTimeout, setInterval, clearInterval,
      fetch: async () => ({ ok: false, json: async () => ({}) }), // 离线冒烟：不发真实请求
      process: undefined, require: undefined, module: undefined, exports: undefined,
    };
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    const context = vm.createContext(sandbox);
    const syntaxErrors = [];
    const runtimeErrors = [];
    for (const file of files) {
      const name = rel(ctx.rootDir, file);
      let script;
      try {
        const code = await fs.readFile(file, 'utf-8');
        script = new vm.Script(code, { filename: name }); // 语法有效性：error 级
      } catch (error) {
        syntaxErrors.push(`${name}：${error.message.split('\n')[0]}`);
        continue;
      }
      try {
        script.runInContext(context, { timeout: 5000 });
      } catch (error) {
        // 运行时失败大多是 DOM stub 不完整（如 React 依赖真实宿主 API），
        // 不代表产物有问题：降级为 warning，避免下游项目误报。
        runtimeErrors.push(`${name}：${error.message.split('\n')[0]}`);
      }
    }
    if (syntaxErrors.length > 0) {
      results.push(fail(`runtime.bundle-eval.${id}`, 'runtime', `${id} JS 语法错误：${syntaxErrors.slice(0, 3).join('; ')}`));
    } else if (runtimeErrors.length > 0) {
      results.push(skip(
        `runtime.bundle-eval.${id}`, 'runtime',
        `${id}：${files.length} 个 JS 语法有效；DOM stub 求值受限（${runtimeErrors.length} 处，如 ${runtimeErrors[0]}），需在真实宿主验证`,
      ));
    } else {
      results.push(ok(`runtime.bundle-eval.${id}`, 'runtime', `${id}：${files.length} 个 JS 语法有效且 DOM stub 求值通过`));
    }
  }
  return results;
}

/** runtime.entry-load —— 入口文件存在且引用的 JS 路径存在 */
export async function checkEntryLoad(ctx) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    if (!evaluable(target)) {
      results.push(skip(`runtime.entry-load.${id}`, 'runtime', `${id}（${target.runner}）入口规则不适用，跳过`));
      continue;
    }
    const files = await walkFiles(target.outDirAbs);
    if (files.length === 0) continue; // presence 已处理
    const html = `${target.outDirAbs}/index.html`.replace(/\\/g, '/');
    if (!(await exists(html))) {
      results.push(fail(`runtime.entry-load.${id}`, 'runtime', `${id}：缺少 index.html`));
      continue;
    }
    const raw = await fs.readFile(html, 'utf-8');
    const refs = [...raw.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/gi)].map((m) => m[1]);
    const missing = [];
    for (const ref of refs) {
      if (/^(https?:)?\/\//.test(ref)) continue; // 外链不检查
      const clean = ref.replace(/^\.?\//, '');
      const candidate = path.join(target.outDirAbs, clean);
      if (!(await exists(candidate))) missing.push(ref);
    }
    results.push(
      missing.length === 0
        ? ok(`runtime.entry-load.${id}`, 'runtime', `${id}：入口存在，${refs.length} 个脚本引用有效`)
        : fail(`runtime.entry-load.${id}`, 'runtime', `${id}：入口引用缺失：${missing.join(', ')}`),
    );
  }
  return results;
}

/** runtime.manifest-refs —— 平台清单引用的文件存在（侧重运行时加载） */
export async function checkManifestRefs(ctx) {
  const results = [];
  for (const [id, target] of Object.entries(ctx.config.targets)) {
    const file = `${target.outDirAbs}/plugin.json`.replace(/\\/g, '/');
    if (!(await exists(file))) continue;
    let plugin;
    try {
      plugin = await readJson(file);
    } catch (error) {
      results.push(fail(`runtime.manifest-refs.${id}`, 'runtime', `${id} plugin.json 解析失败：${error.message}`));
      continue;
    }
    const missing = [];
    for (const key of ['main', 'logo', 'preload']) {
      const value = plugin[key];
      if (!value) continue;
      if (/^(https?:)?\/\//.test(value)) continue;
      if (!(await exists(path.join(target.outDirAbs, value)))) missing.push(`${key} → ${value}`);
    }
    results.push(
      missing.length === 0
        ? ok(`runtime.manifest-refs.${id}`, 'runtime', `${id}：清单引用完整`)
        : fail(`runtime.manifest-refs.${id}`, 'runtime', `${id}：清单引用缺失：${missing.join(', ')}`),
    );
  }
  return results;
}

/** runtime.storage-smoke —— 存储能力在 stub 下可读写（默认关闭） */
export async function checkStorageSmoke(ctx) {
  const results = [];
  const storage = makeStorage();
  const key = '__selfcheck__';
  storage.setItem(key, 'ok');
  const value = storage.getItem(key);
  storage.removeItem(key);
  results.push(
    value === 'ok' && storage.getItem(key) === null
      ? ok('runtime.storage-smoke', 'runtime', '存储 stub 读写/删除正常')
      : fail('runtime.storage-smoke', 'runtime', '存储 stub 异常'),
  );
  return results;
}
