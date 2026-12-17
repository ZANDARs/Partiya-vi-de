// main.js — "головний процес" Electron.
// Він запускається першим, створює вікно програми і завантажує в нього index.html.
// Пізніше саме тут (або в окремому файлі) ми підключатимемо MongoDB.

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

// Функція, яка створює вікно програми
function createWindow() {
  const win = new BrowserWindow({
    width: 1100,   // ширина вікна
    height: 750,   // висота вікна
    title: 'Книгарня «Партія Ви-Де»',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), // підключаємо місток
      nodeIntegration: false,  // вимкнено заради безпеки: сторінка не має прямого доступу до Node.js
      contextIsolation: true   // ізоляція сторінки від Electron (теж для безпеки)
    }
  });

  win.setMenuBarVisibility(false); // ховаємо стандартне меню зверху
  win.loadFile('index.html');      // завантажуємо нашу сторінку
}

// Канал 'ping': сторінка питає "ти тут?", main.js відповідає.
// Так само пізніше додамо канали для MongoDB (книги, акаунти, бронювання).
ipcMain.handle('ping', async () => {
  return { ok: true, data: 'pong' };
});

// Коли Electron готовий — створюємо вікно
app.whenReady().then(() => {
  createWindow();

  // macOS: якщо клікнули на іконку, а вікон немає — створюємо нове
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Коли закрито всі вікна — виходимо з програми (крім macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
