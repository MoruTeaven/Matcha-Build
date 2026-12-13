/**
 * JS 侧桥封装。
 * ArkTS 通过 registerJavaScriptProxy 注入了同步 JSON 方法（window.mochaBridge.*），
 * 这里把它们包装成 Promise + 结构化返回，暴露为 window.mochaHarmony。
 * 契约见 bridge/mocha-bridge.d.ts（TS 类型），此处是运行时实现。
 */
(function () {
  'use strict';

  var raw = (typeof window !== 'undefined' && window.mochaBridge) || null;

  function call(method, payload) {
    if (!raw || typeof raw[method] !== 'function') {
      return Promise.resolve({ ok: false, reason: 'bridge-missing' });
    }
    var text = payload === undefined ? raw[method]() : raw[method](JSON.stringify(payload));
    try {
      return Promise.resolve(JSON.parse(text));
    } catch (_) {
      return Promise.resolve({ ok: false, reason: 'bad-response' });
    }
  }

  window.mochaHarmony = {
    isAvailable: Boolean(raw),
    clipboardGet: function () { return call('clipboardGet'); },
    clipboardSet: function (text) { return call('clipboardSet', { text: text }); },
    fileSaveText: function (payload) { return call('fileSaveText', payload); },
    fileOpenText: function () { return call('fileOpenText'); },
    mediaPick: function (payload) { return call('mediaPick', payload); },
  };
})();
