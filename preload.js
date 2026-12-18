// preload.js — "місток" між вікном і main.js.
// Вікну відкрито лише ці виклики. Нічого зайвого.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  ping: () => ipcRenderer.invoke('ping'),
  booksList: () => ipcRenderer.invoke('books:list'),
  booksCreate: (data) => ipcRenderer.invoke('books:create', data),
  booksUpdate: (id, data) => ipcRenderer.invoke('books:update', id, data),
  booksDelete: (id) => ipcRenderer.invoke('books:delete', id),
  historyList: () => ipcRenderer.invoke('history:list'),
  historyCreate: (action) => ipcRenderer.invoke('history:create', action),
  historyCreate: (action) => ipcRenderer.invoke('history:create', action),
  reservationsCreate: (bookIds) => ipcRenderer.invoke('reservations:create', bookIds)
});