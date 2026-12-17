// preload.js — "місток" між сторінкою і main.js.
// Сторінка не має прямого доступу до Electron/Node, тому відкриваємо
// лише дозволені функції через об'єкт window.api.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // window.api.ping() надсилає запит у main.js на канал 'ping'
  ping: () => ipcRenderer.invoke('ping')
});
