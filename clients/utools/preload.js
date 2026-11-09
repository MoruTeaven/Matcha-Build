// uTools 以 contextIsolation:false 加载本文件。
// 不要在这里调用 contextBridge —— 会触发
// "contextBridge API can only be used when contextIsolation is enabled"。
(function () {
  if (typeof window === 'undefined') return;
  window.mochaHost = { platform: 'utools' };
})();
