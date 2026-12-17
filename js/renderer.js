// js/app.js — уся логіка сторінки:
// перемикання екранів, пошук, обране, бронювання, акаунт.
// Дані поки зберігаємо в localStorage (пам'ять програми).
// Коли додамо MongoDB — замінимо тільки функції load/save та роботу з акаунтом.

// ======================= ДАНІ (стан програми) =======================

// Безпечно читаємо збережене значення з localStorage
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

// Зберігаємо значення в localStorage
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Не вдалося зберегти', key, e);
  }
}

let favorites    = load('favorites', []);     // масив id книг в обраному
let reservations = load('reservations', []);  // масив id заброньованих книг
let user         = load('user', null);        // { name, email } або null, якщо не увійшли
let searchQuery  = '';                        // поточний пошуковий запит

// ======================= ДОПОМІЖНІ ФУНКЦІЇ =======================

// Скорочення для document.getElementById
const $ = (id) => document.getElementById(id);

// Створює HTML-елемент з текстом (textContent — безпечно, без вставки HTML)
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Знаходить книгу за id
function getBook(id) {
  return BOOKS.find((b) => b.id === id);
}

// ======================= КАРТКА КНИГИ =======================

function createBookCard(book) {
  const card = el('div', 'book-card');
  card.appendChild(el('div', 'book-cover', '📖'));
  card.appendChild(el('div', 'book-title', book.title));
  card.appendChild(el('div', 'book-author', book.author));

  // Якщо є акаунт — показуємо знижку (приклад: 5%)
  const price = user ? Math.round(book.price * 0.95) : book.price;
  card.appendChild(el('div', 'book-price', price + ' грн' + (user ? ' (зі знижкою)' : '')));

  const buttons = el('div', 'book-buttons');

  // Кнопка "Обране"
  const isFav = favorites.includes(book.id);
  const favBtn = el('button', '', isFav ? '❤ В обраному' : '♡ В обране');
  favBtn.addEventListener('click', () => toggleFavorite(book.id));

  // Кнопка "Забронювати"
  const isReserved = reservations.includes(book.id);
  const resBtn = el('button', 'primary', isReserved ? 'Заброньовано' : 'Забронювати');
  resBtn.disabled = isReserved || !book.inStock;
  resBtn.addEventListener('click', () => reserveBook(book.id));

  buttons.appendChild(favBtn);
  buttons.appendChild(resBtn);
  card.appendChild(buttons);
  return card;
}

// Малює список книг у контейнері
function renderBooks(containerId, list) {
  const container = $(containerId);
  container.innerHTML = '';
  if (list.length === 0) {
    container.appendChild(el('p', 'hint', 'Нічого не знайдено.'));
    return;
  }
  list.forEach((book) => container.appendChild(createBookCard(book)));
}

// ======================= ПЕРЕМИКАННЯ ЕКРАНІВ =======================

function showPage(name) {
  // ховаємо всі екрани, показуємо потрібний
  document.querySelectorAll('.page').forEach((p) => p.classList.add('hidden'));
  $('page-' + name).classList.remove('hidden');

  // підсвічуємо активну кнопку збоку
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.page === name);
  });
}

// ======================= МАЛЮВАННЯ ЕКРАНІВ =======================

// Головна: бестселлери
function renderHome() {
  renderBooks('bestsellers-list', BOOKS.filter((b) => b.bestseller));
}

// Каталог: книги в наявності (+ фільтр пошуку)
function renderCatalog() {
  const q = searchQuery.trim().toLowerCase();
  let list = BOOKS.filter((b) => b.inStock);

  if (q) {
    // шукаємо і в назві, і в авторі
    list = list.filter((b) =>
      b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
    $('catalog-hint').textContent = 'Результати пошуку: «' + searchQuery + '»';
  } else {
    $('catalog-hint').textContent = '';
  }
  renderBooks('catalog-list', list);
}

// Перемалювати все (викликаємо після будь-якої зміни)
function renderAll() {
  renderHome();
  renderCatalog();
  renderFavorites();
  renderAccount();
}

// ======================= ОБРАНЕ =======================

function toggleFavorite(id) {
  if (favorites.includes(id)) {
    favorites = favorites.filter((x) => x !== id);
  } else {
    favorites.push(id);
  }
  save('favorites', favorites);
  renderAll();
}

function renderFavorites() {
  const box = $('favorites-list');
  box.innerHTML = '';
  if (favorites.length === 0) {
    box.appendChild(el('p', 'hint', 'В обраному поки порожньо.'));
    return;
  }
  favorites.forEach((id) => {
    const book = getBook(id);
    if (!book) return;
    const row = el('div', 'list-item');
    row.appendChild(el('span', '', book.title + ' — ' + book.author));
    const del = el('button', '', 'Видалити');
    del.addEventListener('click', () => toggleFavorite(id));
    row.appendChild(del);
    box.appendChild(row);
  });
}

// ======================= БРОНЮВАННЯ =======================

function reserveBook(id) {
  if (!user) {
    // бронювати можна й без акаунта, але підказуємо про знижки
    alert('Порада: створіть акаунт, щоб отримувати персональні знижки.');
  }
  if (!reservations.includes(id)) {
    reservations.push(id);
    save('reservations', reservations);
  }
  alert('Книгу заброньовано! Прийдіть до книгарні, щоб забрати її.');
  renderAll();
}

function cancelReservation(id) {
  reservations = reservations.filter((x) => x !== id);
  save('reservations', reservations);
  renderAll();
}

// ======================= АКАУНТ =======================

function renderAccount() {
  const box = $('account-content');
  box.innerHTML = '';

  if (!user) {
    // --- Форма створення акаунта ---
    // УВАГА: паролів поки немає. Додамо їх разом з MongoDB (з хешуванням).
    box.appendChild(el('p', '', 'Створіть акаунт, щоб отримувати персональні знижки.'));

    box.appendChild(el('label', '', "Ім'я"));
    const nameInput = el('input');
    nameInput.id = 'reg-name';
    box.appendChild(nameInput);

    box.appendChild(el('label', '', 'Email'));
    const emailInput = el('input');
    emailInput.id = 'reg-email';
    emailInput.type = 'email';
    box.appendChild(emailInput);

    const btn = el('button', 'main-btn', 'Створити акаунт');
    btn.addEventListener('click', () => {
      const name = nameInput.value.trim();
      const email = emailInput.value.trim();
      if (!name || !email) {
        alert("Заповніть ім'я та email.");
        return;
      }
      user = { name, email };
      save('user', user);
      renderAll();
    });
    box.appendChild(btn);
    return;
  }

  // --- Якщо акаунт вже є ---
  box.appendChild(el('p', '', 'Вітаємо, ' + user.name + '!'));
  box.appendChild(el('p', 'hint', 'Ваш email: ' + user.email + '. Ваша знижка: 5%.'));

  box.appendChild(el('h3', '', 'Мої бронювання'));
  if (reservations.length === 0) {
    box.appendChild(el('p', 'hint', 'Бронювань поки немає.'));
  }
  reservations.forEach((id) => {
    const book = getBook(id);
    if (!book) return;
    const row = el('div', 'list-item');
    row.appendChild(el('span', '', book.title));
    const cancel = el('button', '', 'Скасувати');
    cancel.addEventListener('click', () => cancelReservation(id));
    row.appendChild(cancel);
    box.appendChild(row);
  });

  const logout = el('button', 'main-btn', 'Вийти з акаунта');
  logout.addEventListener('click', () => {
    user = null;
    save('user', null);
    renderAll();
  });
  box.appendChild(logout);
}

// ======================= ВІКНА ПОВЕРХ СТОРІНКИ =======================

function openOverlay(id)  { $(id).classList.remove('hidden'); }
function closeOverlay(id) { $(id).classList.add('hidden'); }

// ======================= ПОДІЇ (кліки) =======================

// Кнопки бокового меню
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => showPage(btn.dataset.page));
});

// Кнопки в шапці
$('btn-favorites').addEventListener('click', () => openOverlay('overlay-favorites'));
$('btn-account').addEventListener('click', () => openOverlay('overlay-account'));

// Хрестики закриття
document.querySelectorAll('.close-btn').forEach((btn) => {
  btn.addEventListener('click', () => closeOverlay(btn.dataset.close));
});

// Клік по затемненню (поза вікном) теж закриває
document.querySelectorAll('.overlay').forEach((ov) => {
  ov.addEventListener('click', (e) => {
    if (e.target === ov) closeOverlay(ov.id);
  });
});

// Пошук
$('search-form').addEventListener('submit', (e) => {
  e.preventDefault(); // щоб сторінка не перезавантажувалась
  searchQuery = $('search-input').value;
  renderCatalog();
  showPage('catalog'); // результати показуємо в каталозі
});

// Перевірка зв'язку з main.js (через window.api з preload.js)
$('ping-btn').addEventListener('click', async () => {
  const out = $('ping-result');
  try {
    const response = await window.api.ping(); // { ok: true, data: 'pong' }
    out.textContent = response.ok ? "Зв'язок є: " + response.data : 'Помилка відповіді';
  } catch (error) {
    out.textContent = "Не вдалося зв'язатися з main.js";
    console.error(error);
  }
});

// ======================= СТАРТ =======================
renderAll();
showPage('home');
