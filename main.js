// main.js — головний процес Electron.
// Створює вікно, підключається до бази (через db.js) і відповідає на запити вікна (IPC).

require('dotenv').config(); // читає файл .env (там лежить MONGODB_URI)
const { app, BrowserWindow, ipcMain, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const db = require('./js/db');

// ---- Розмір і положення вікна ----
const MIN_W = 1024, MIN_H = 700;         // мінімальний розмір вікна
const DEFAULT_W = 1100, DEFAULT_H = 750; // розмір за замовчуванням

// Шлях до файлу зі збереженим станом вікна (папка userData)
function stateFile() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

// Читає збережений стан вікна. Якщо файлу немає або він зіпсований — 1100x750.
// Розмір не менший за мінімальний і не більший за робочу область екрана,
// а положення зсувається так, щоб вікно не виходило за межі екрана
// (наприклад, якщо другий монітор відключили).
function loadWindowState() {
  const fallback = { width: DEFAULT_W, height: DEFAULT_H, isMaximized: false };
  let s;
  try {
    s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch (err) {
    return fallback;
  }
  if (!s || typeof s !== 'object' || !Number.isFinite(s.width) || !Number.isFinite(s.height)) {
    return fallback;
  }

  let width = Math.max(MIN_W, Math.round(s.width));
  let height = Math.max(MIN_H, Math.round(s.height));
  const hasPos = Number.isFinite(s.x) && Number.isFinite(s.y);
  let x = hasPos ? Math.round(s.x) : undefined;
  let y = hasPos ? Math.round(s.y) : undefined;

  // екран, найближчий до збереженого положення (або основний)
  const display = hasPos
    ? screen.getDisplayMatching({ x, y, width, height })
    : screen.getPrimaryDisplay();
  const wa = display.workArea;

  width = Math.max(MIN_W, Math.min(width, wa.width));
  height = Math.max(MIN_H, Math.min(height, wa.height));
  if (hasPos) {
    x = Math.min(Math.max(x, wa.x), Math.max(wa.x, wa.x + wa.width - width));
    y = Math.min(Math.max(y, wa.y), Math.max(wa.y, wa.y + wa.height - height));
  }
  return { x, y, width, height, isMaximized: s.isMaximized === true };
}

// Записує розмір і положення вікна у window-state.json.
// getNormalBounds() дає розмір «звичайного» вікна, навіть якщо воно розгорнуте.
function saveWindowState(win) {
  try {
    const b = win.getNormalBounds();
    fs.writeFileSync(stateFile(), JSON.stringify({
      x: b.x, y: b.y, width: b.width, height: b.height,
      isMaximized: win.isMaximized()
    }));
  } catch (err) {
    console.error('Не вдалося зберегти розмір вікна: ' + err.message);
  }
}

function createWindow() {
  const st = loadWindowState();
  const win = new BrowserWindow({
    width: st.width,
    height: st.height,
    ...(st.x !== undefined && { x: st.x, y: st.y }), // без збереженого положення вікно по центру
    minWidth: MIN_W,
    minHeight: MIN_H,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // сторінка ізольована від Electron
      nodeIntegration: false   // у сторінці немає прямого доступу до Node.js
    }
  });
  if (st.isMaximized) win.maximize();
  win.on('close', () => saveWindowState(win)); // зберігаємо стан при закритті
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