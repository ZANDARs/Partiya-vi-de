// main.js — головний процес Electron.
// Створює вікно, підключається до бази (через db.js) і відповідає на запити вікна (IPC).

require('dotenv').config(); // читає файл .env (там лежить MONGODB_URI)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const db = require('./js/db');

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 1024,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // сторінка ізольована від Electron
      nodeIntegration: false   // у сторінці немає прямого доступу до Node.js
    }
  });
  win.loadFile('index.html');
}

// Обгортка для каналів: завжди повертає { ok: true, data }
// або { ok: false, error: 'текст' }
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

// ---- Канали (назви мають збігатися з preload.js літера в літеру) ----
handle('ping', async () => 'pong');
handle('books:list', () => db.listBooks());
handle('books:create', (data) => db.createBook(data));
handle('books:update', (id, data) => db.updateBook(id, data));
handle('books:delete', (id) => db.deleteBook(id));
handle('history:list', () => db.listHistory());
handle('history:create', (action) => db.addHistory(action));
// Бронювання: з вікна приходить лише масив id; решту перевіряє і рахує db.js
handle('reservations:create', (bookIds) => {
  if (!Array.isArray(bookIds)) throw new Error('Некоректний список книг');
  return db.createReservation(bookIds);
});

app.whenReady().then(async () => {
  try {
    await db.connect();
  } catch (err) {
    console.error(err.message); // програма все одно відкриється
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Закриваємо з'єднання з базою перед виходом
app.on('before-quit', () => { db.close(); });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});