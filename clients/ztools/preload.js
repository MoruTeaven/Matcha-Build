// ZTools 以 preload 方式加载本文件。
// 不要在这里调用 contextBridge —— 会触发
// "contextBridge API can only be used when contextIsolation is enabled"。
(function () {
  if (typeof window === 'undefined') return;

  var host = { platform: 'ztools' };

  // 系统信息桥接：与 uTools 同构（Electron 的 process 在 preload 里可见），
  // 但不共用实现——两边全局对象不同，各自只暴露原始值。
  try {
    if (typeof process !== 'undefined' && typeof process.getSystemVersion === 'function') {
      host.osName = process.platform;
      host.osVersion = process.getSystemVersion();
    }
  } catch (error) {
    // 宿主不给 process：不暴露该字段，adapter 侧据此不注册 systemInfo
  }

  // 文件能力桥接：Node fs 与宿主对话框都可用时才暴露。
  // 任一缺失就保持不暴露，adapter 侧据此不注册 file 能力（不虚报、不塞空实现）。
  try {
    var fs = require('node:fs');
    var canSave = typeof ztools !== 'undefined' && typeof ztools.showSaveDialog === 'function';
    var canOpen = typeof ztools !== 'undefined' && typeof ztools.showOpenDialog === 'function';

    if (canSave && canOpen) {
      host.fileSupported = true;

      host.saveTextFile = function (options) {
        var target = ztools.showSaveDialog({
          title: '另存为',
          defaultPath: (options && options.name) || undefined,
        });
        if (!target) return false; // 用户取消
        fs.writeFileSync(target, String((options && options.content) || ''), 'utf-8');
        return true;
      };

      host.openTextFile = function () {
        var picked = ztools.showOpenDialog({
          title: '打开文件',
          properties: ['openFile'],
        });
        var target = Array.isArray(picked) ? picked[0] : picked;
        if (!target) return null; // 用户取消
        var parts = String(target).split(/[\\/]/);
        return {
          name: parts[parts.length - 1],
          content: fs.readFileSync(target, 'utf-8'),
        };
      };
    }
  } catch (error) {
    // 无 Node 环境或宿主版本不支持：只暴露 platform
  }

  window.mochaHost = host;
})();
