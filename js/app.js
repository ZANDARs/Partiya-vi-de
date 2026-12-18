// js/app.js — логіка сайту у вигляді простих функцій.
//
// Правила для всіх функцій цього файлу:
//  - вони НЕ звертаються до document і не змінюють сторінку;
//  - вони отримують дані параметрами і ПОВЕРТАЮТЬ результат;
//  - вхідний масив не змінюють: коли треба, повертають новий.
//
// Запис (книга) має поле id. Інші поля — як у data/books.js:
// title, author, category, year, price, popularity, colors, ink, desc.
//
// Підключається в index.html ПЕРЕД js/renderer.js.

"use strict";

// Готує текст до порівняння: нижній регістр, а різні апострофи (’ ʼ `) стають звичайним '.
function normalizeText(text) {
  return String(text).toLowerCase().replace(/[’'`ʼ]/g, "'");
}

// 1) ПОШУК. Повертає новий масив із книг, у назві або авторі яких є слово/фраза query.
// Регістр не важливий. Порожній запит повертає всі книги.
function searchBooks(books, query) {
  const q = normalizeText(String(query ?? "").trim());
  if (!q) return [...books];
  return books.filter(
    (b) => normalizeText(b.title).includes(q) || normalizeText(b.author).includes(q)
  );
}

// 2) ДОДАВАННЯ. Повертає НОВИЙ масив, де в кінці додано запис newBook з новим id
// (найбільший id у масиві + 1). Перевірку даних робить validateBook (див. нижче).
function addBook(books, newBook) {
  const maxId = books.reduce((max, b) => Math.max(max, b.id), 0);
  return [...books, { ...newBook, id: maxId + 1 }];
}

// 3) ВИДАЛЕННЯ. Повертає НОВИЙ масив без запису з вказаним id.
// Якщо такого id немає — повертає той самий набір записів.
function removeBook(books, id) {
  return books.filter((b) => b.id !== id);
}

// 4) ПІДСУМОК БРОНЮВАННЯ. Отримує масив книг, які бронюють, і повертає об'єкт:
//   titles — масив назв, count — кількість книг, total — сума цін (грн).
// Якщо в книги немає ціни, вона рахується як 0.
function calcBooking(books) {
  const titles = books.map((b) => b.title);
  const total = books.reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  return { titles, count: books.length, total };
}

// 5) ПЕРЕВІРКА ЗАПИСУ. Правила:
//   - назва не порожня і не довша за 50 символів;
//   - ціна (якщо вона є) — число більше нуля.
// Повертає { ok: true } або { ok: false, error: "текст помилки українською" }.
function validateBook(book) {
  const title = typeof book.title === "string" ? book.title.trim() : "";
  if (title === "") {
    return { ok: false, error: "Введіть назву книги." };
  }
  if (title.length > 50) {
    return { ok: false, error: "Назва не може бути довшою за 50 символів." };
  }

  const hasPrice = book.price !== undefined && book.price !== null && book.price !== "";
  if (hasPrice && !(typeof book.price === "number" && Number.isFinite(book.price) && book.price > 0)) {
    return { ok: false, error: "Ціна має бути числом більше нуля." };
  }
  return { ok: true };
}

// Максимум книг в одному бронюванні (те саме правило перевіряє db.js).
const MAX_RESERVATION = 20;

// 6) ДОДАТИ В БРОНЮВАННЯ. Повертає НОВИЙ масив id (рядків).
// Якщо id уже є, не рядок або список заповнений (20 книг) — повертає копію без змін.
function addToReservation(ids, id) {
  if (typeof id !== "string" || ids.includes(id) || ids.length >= MAX_RESERVATION) return [...ids];
  return [...ids, id];
}

// 7) ПРИБРАТИ З БРОНЮВАННЯ. Повертає НОВИЙ масив id без вказаного.
function removeFromReservation(ids, id) {
  return ids.filter((x) => x !== id);
}

// 8) ПІДСУМОК СПИСКУ БРОНЮВАННЯ. Бере з books записи за id (у тому ж порядку,
// невідомі id пропускає) і рахує підсумок наявною calcBooking.
// Повертає { titles, count, total, items }.
function reservationSummary(books, ids) {
  const items = ids.map((id) => books.find((b) => b.id === id)).filter(Boolean);
  return { ...calcBooking(items), items };
}