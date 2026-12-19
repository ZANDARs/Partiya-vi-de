"use strict";

/* З data/books.js використовуємо ТІЛЬКИ CATEGORIES.
   Книги тепер приходять з бази через window.api (preload.js):
   усі методи повертають { ok: true, data } або { ok: false, error }. */

// Список книг, завантажений з бази (id кожної книги — РЯДОК від MongoDB)
let books = [];


/* ===== Стан ===== */
const state = {
  category: "Усі",
  sort: "popular",
  query: "",
  // в обраному лишаємо лише рядкові id; старі числові id (з масиву-заглушки) ігноруємо
  favorites: load("pvd:favorites", []).filter((x) => typeof x === "string"),
  user: load("pvd:user", null),
    // список бронювання до підтвердження: лише рядкові id по 24 символи, не більше 20
  cart: load("pvd:cart", [])
    .filter((x) => typeof x === "string" && /^[0-9a-fA-F]{24}$/.test(x))
    .slice(0, MAX_RESERVATION),
  reserving: false, // true, поки йде підтвердження (захист від подвійного кліку)
  slide: 0,
  loading: true,   // true, поки йде завантаження списку з бази
  loadError: "",   // текст помилки завантаження (якщо була)
  saving: false    // true, поки форма зберігається (захист від подвійного Enter)
};

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ігноруємо */ }
}

/* ===== Допоміжні ===== */
const $ = (sel) => document.querySelector(sel);
const money = (n) => `${n} ₴`;
const isFav = (id) => state.favorites.includes(id);
const reserved = (id) => state.cart.includes(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

function coverHTML(book, size = "") {
  const [c1, c2] = book.colors;
  const ink = book.ink || "#ffffff";
  return `
    <div class="cover ${size}" style="--c1:${c1};--c2:${c2};--ink:${ink}" aria-hidden="true">
      <span class="cover__author">${esc(book.author)}</span>
      <span><span class="cover__line"></span><span class="cover__title">${esc(book.title)}</span></span>
    </div>`;
}

const heartSVG = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

/* ===== Екрани: висота шапки, навігація, активна крапка ===== */
const header = $("#header");
function syncHeaderHeight() {
  document.documentElement.style.setProperty("--header-h", header.offsetHeight + "px");
}
syncHeaderHeight();
window.addEventListener("resize", syncHeaderHeight);
if ("ResizeObserver" in window) new ResizeObserver(syncHeaderHeight).observe(header);

function goTo(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

const screenIds = ["screen-home", "screen-catalog", "screen-about"];
function markActiveScreen(id) {
  document.querySelectorAll(".sdot").forEach((d) => d.setAttribute("aria-current", d.dataset.target === id));
}
function updateActiveScreen() {
  const line = header.offsetHeight + window.innerHeight * 0.35;
  let active = screenIds[0];
  screenIds.forEach((id) => {
    if (document.getElementById(id).getBoundingClientRect().top <= line) active = id;
  });
  markActiveScreen(active);
}
window.addEventListener("scroll", updateActiveScreen, { passive: true });
window.addEventListener("resize", updateActiveScreen);

/* ===== Фільтрація та сортування ===== */
function getVisibleBooks() {
  // пошук за назвою й автором робить searchBooks з js/app.js, категорію фільтруємо тут
  const list = searchBooks(books, state.query)
    .filter((b) => state.category === "Усі" || b.category === state.category);
  const by = {
    popular:   (a, b) => b.popularity - a.popularity,
    priceAsc:  (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    author:    (a, b) => a.author.localeCompare(b.author, "uk"),
    title:     (a, b) => a.title.localeCompare(b.title, "uk"),
    yearAsc:   (a, b) => a.year - b.year,
    yearDesc:  (a, b) => b.year - a.year
  };
  return list.sort(by[state.sort]);
}

/* ===== Категорії ===== */
function renderCategories() {
  $("#categories").innerHTML = CATEGORIES.map((c) => {
    const n = c === "Усі" ? books.length : books.filter((b) => b.category === c).length;
    return `<li><button type="button" class="cat-btn" data-cat="${c}" aria-pressed="${c === state.category}">
      <span>${c}</span><small>${n}</small></button></li>`;
  }).join("");
}

/* ===== Каталог ===== */
function renderGrid() {
  // Поки йде завантаження — показуємо текст замість карток
  if (state.loading) {
    $("#grid").innerHTML = '<p class="empty grid__msg">Завантаження…</p>';
    $("#empty").hidden = true;
    $("#resultCount").textContent = "";
    return;
  }
  // Якщо база не відповіла — показуємо помилку червоним і кнопку повтору
  if (state.loadError) {
    $("#grid").innerHTML = `<p class="form__error grid__msg">${esc(state.loadError)}</p>
      <button class="btn grid__msg" type="button" data-reload>Спробувати знову</button>`;
    $("#empty").hidden = true;
    $("#resultCount").textContent = "";
    return;
  }
  const visible = getVisibleBooks();
  $("#grid").innerHTML = visible.map((b) => `
    <article class="card">
      <button class="heart" type="button" data-fav="${b.id}" aria-pressed="${isFav(b.id)}"
        aria-label="${isFav(b.id) ? "Прибрати з обраного" : "Додати в обране"}: ${esc(b.title)}">${heartSVG}</button>
      <button class="card__open" type="button" data-open="${b.id}" aria-label="Детальніше про книгу «${esc(b.title)}»">
        ${coverHTML(b)}
        <h3 class="card__title">${esc(b.title)}</h3>
        <p class="card__author">${esc(b.author)}</p>
      </button>
      <div class="card__meta">
        <span class="card__tag">${esc(b.category)}</span>
        <span class="card__price">${money(b.price)}</span>
      </div>
      <button class="btn btn--ghost card__reserve" type="button" data-reserve="${b.id}" aria-pressed="${reserved(b.id)}">${reserved(b.id) ? "У бронюванні ✓" : "Забронювати"}</button>
    </article>`).join("");

  $("#empty").hidden = visible.length > 0;
  const n = visible.length;
  const word = n % 10 === 1 && n % 100 !== 11 ? "книга" : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? "книги" : "книг";
  $("#resultCount").textContent = `${n} ${word}`;
}

/* ===== Банер (екран 1) ===== */
const topBooks = () => [...books].sort((a, b) => b.popularity - a.popularity).slice(0, 5);
let popular = [];
let autoplay;

function renderBanner() {
  $("#bannerTrack").innerHTML = popular.map((b, i) => `
    <div class="slide" role="group" aria-roledescription="слайд" aria-label="${i + 1} з ${popular.length}">
      <div class="slide__cover">${coverHTML(b)}</div>
      <div class="slide__info">
        <p class="slide__author">№${i + 1} · ${esc(b.author)}, ${b.year}</p>
        <h2 class="slide__title">${esc(b.title)}</h2>
        <p class="slide__desc">${esc(b.desc)}</p>
        <div class="slide__row">
          <span class="slide__price">${money(b.price)}</span>
          <button class="btn" type="button" data-open="${b.id}">Детальніше</button>
          <button class="btn btn--ghost" type="button" data-fav="${b.id}">${isFav(b.id) ? "В обраному ♥" : "В обране ♡"}</button>
        </div>
      </div>
    </div>`).join("");

  $("#bannerDots").innerHTML = popular.map((_, i) =>
    `<button class="dot" type="button" data-slide="${i}" aria-label="Слайд ${i + 1}" aria-current="${i === state.slide}"></button>`).join("");
  moveSlide(state.slide);
}

function moveSlide(i) {
  if (!popular.length) return;
  state.slide = (i + popular.length) % popular.length;
  $("#bannerTrack").style.transform = `translateX(-${state.slide * 100}%)`;
  document.querySelectorAll(".dot").forEach((d, idx) => d.setAttribute("aria-current", idx === state.slide));
}

function startAutoplay() {
  stopAutoplay();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  autoplay = setInterval(() => moveSlide(state.slide + 1), 6000);
}
function stopAutoplay() { clearInterval(autoplay); }

/* ===== Обране ===== */
function updateFavCount() {
  const badge = $("#favCount");
  badge.textContent = state.favorites.length;
  badge.hidden = state.favorites.length === 0;
}

function toggleFav(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  if (isFav(id)) {
    state.favorites = state.favorites.filter((x) => x !== id);
    toast(`«${book.title}» прибрано з обраного`);
  } else {
    state.favorites.push(id);
    toast(`«${book.title}» додано в обране`);
  }
  save("pvd:favorites", state.favorites);
  updateFavCount();
  renderGrid();
  renderBanner();
  if ($("#favModal").open) renderFavList();
  if ($("#bookModal").open) openBook(id);
}

function renderFavList() {
  const items = state.favorites.map((id) => books.find((b) => b.id === id)).filter(Boolean);
  $("#favEmpty").hidden = items.length > 0;
  $("#favList").innerHTML = items.map((b) => `
    <li class="fav-item">
      ${coverHTML(b, "cover--sm")}
      <div class="fav-item__info"><strong>${esc(b.title)}</strong><span>${esc(b.author)} · ${money(b.price)}</span></div>
      <button class="rm" type="button" data-fav="${b.id}">Прибрати</button>
    </li>`).join("");
}

/* ===== Бронювання ===== */

// Зберігає список у localStorage і оновлює лічильник у шапці.
function saveCart() {
  save("pvd:cart", state.cart);
  updateCartCount();
}

// Показує кількість книг у бронюванні на кнопці «Бронювання».
function updateCartCount() {
  const badge = $("#cartCount");
  badge.textContent = state.cart.length;
  badge.hidden = state.cart.length === 0;
}

// Прибирає зі списку id книг, яких уже немає в каталозі (наприклад, видалені).
function pruneCart() {
  const next = state.cart.filter((id) => books.some((b) => b.id === id));
  if (next.length !== state.cart.length) {
    state.cart = next;
    saveCart();
  }
}

// Додає книгу в бронювання або прибирає її (кнопка «Забронювати» на картці й у вікні книги).
function toggleReserve(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  if (reserved(id)) {
    state.cart = removeFromReservation(state.cart, id);
    toast(`«${book.title}» прибрано з бронювання`);
  } else {
    const next = addToReservation(state.cart, id);
    if (next.length === state.cart.length) {
      return toast(`Максимум ${MAX_RESERVATION} книг в одному бронюванні`);
    }
    state.cart = next;
    toast(`«${book.title}» додано в бронювання`);
  }
  saveCart();
  renderGrid();
  if ($("#bookModal").open) openBook(id);
  if ($("#resModal").open) renderReserveList();
}

// Малює вікно бронювання: перелік книг і підсумок (назви, кількість, сума).
function renderReserveList() {
  const sum = reservationSummary(books, state.cart);
  $("#resEmpty").hidden = sum.count > 0;
  $("#resSummary").hidden = sum.count === 0;
  $("#resList").innerHTML = sum.items.map((b) => `
    <li class="fav-item">
      ${coverHTML(b, "cover--sm")}
      <div class="fav-item__info"><strong>${esc(b.title)}</strong><span>${esc(b.author)} · ${money(b.price)}</span></div>
      <button class="rm" type="button" data-reserve="${b.id}">Прибрати</button>
    </li>`).join("");
  $("#resTitles").textContent = sum.titles.join(", ");
  $("#resSumCount").textContent = sum.count;
  $("#resTotal").textContent = money(sum.total);
  $("#resConfirm").disabled = sum.count === 0 || state.reserving;
}

// Підтвердження: відправляємо в main.js ЛИШЕ id; назви й суму там рахує db.js.
async function confirmReservation() {
  if (state.reserving || state.cart.length === 0) return;
  state.reserving = true;
  showError("#resError");
  renderReserveList();
  try {
    const res = await window.api.reservationsCreate([...state.cart]);
    if (!res.ok) {
      showError("#resError", res.error);      // помилка червоним у вікні бронювання
      await loadBooks({ silent: true });      // оновлюємо каталог, зайві id зникнуть зі списку
      return;
    }
    state.cart = [];
    saveCart();
    renderGrid();
    $("#resModal").close();
    toast(`Бронювання підтверджено: ${res.data.count} шт. на суму ${money(res.data.total)}`);
  } catch (err) {
    showError("#resError", "Не вдалося зв'язатися з main.js.");
    console.error(err);
  } finally {
    state.reserving = false;
    renderReserveList();
  }
}

/* ===== Вікно книги ===== */
function openBook(id) {
  const b = books.find((x) => x.id === id);
  if (!b) return;
  $("#bookModalBody").innerHTML = `
    <div class="detail">
      ${coverHTML(b, "cover--lg")}
      <div class="detail__info">
        <h2 id="bookModalTitle">${esc(b.title)}</h2>
        <p class="detail__author">${esc(b.author)} · ${b.year} · ${esc(b.category)}</p>
        <p>${esc(b.desc)}</p>
        <p class="detail__price">${money(b.price)}</p>
        <div class="detail__buttons">
          <button class="btn" type="button" data-fav="${b.id}">${isFav(b.id) ? "Прибрати з обраного" : "Додати в обране"}</button>
          <button class="btn" type="button" data-reserve="${b.id}">${reserved(b.id) ? "Прибрати з бронювання" : "Забронювати"}</button>
          <button class="btn btn--ghost" type="button" data-close-go="screen-about">Забрати в магазині</button>
          <button class="btn btn--ghost" type="button" data-edit="${b.id}">Редагувати</button>
          <button class="btn btn--ghost" type="button" data-delete="${b.id}">Видалити</button>
        </div>
        <p class="form__error" id="detailError" role="alert" hidden></p>
      </div>
    </div>`;
  const dlg = $("#bookModal");
  if (!dlg.open) dlg.showModal();
}

/* ===== Акаунт: реєстрація та вхід (демо: дані зберігаються лише в цьому браузері) ===== */
const accounts = () => load("pvd:accounts", []);

function renderAccount() {
  const u = state.user;
  $("#authBlock").hidden = !!u;
  $("#profile").hidden = !u;
  $("#accLabel").textContent = u ? u.name : "Акаунт";
  if (u) {
    $("#profileHello").textContent = `Вітаємо, ${u.name}!`;
    $("#profileMail").textContent = u.contact || "";
  }
}

function normalizeContact(raw) {
  const v = raw.trim();
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null;
  let d = v.replace(/\D/g, "");
  if (d.startsWith("380") && d.length === 12) d = "0" + d.slice(3);
  return /^0\d{9}$/.test(d) ? d : null;
}

async function hashPass(pass, salt) {
  try {
    const data = new TextEncoder().encode(salt + "|" + pass);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return btoa(unescape(encodeURIComponent(salt + "|" + pass)));
  }
}

function showError(id, msg) {
  const el = $(id);
  el.textContent = msg || "";
  el.hidden = !msg;
}

function setTab(name) {
  const login = name === "login";
  $("#loginForm").hidden = !login;
  $("#registerForm").hidden = login;
  document.querySelectorAll("#authTabs .tab").forEach((t) => t.setAttribute("aria-selected", t.dataset.tab === name));
  showError("#loginError");
  showError("#registerError");
}

function finishAuth(account, greeting) {
  state.user = { name: account.name, contact: account.contact };
  save("pvd:user", state.user);
  renderAccount();
  toast(`${greeting}, ${account.name}!`);
  $("#loginForm").reset();
  $("#registerForm").reset();
  $("#accModal").close();
}

document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));

$("#registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#regName").value.trim();
  const contact = normalizeContact($("#regContact").value);
  const pass = $("#regPass").value;
  if (name.length < 2) return showError("#registerError", "Введіть ім'я (щонайменше 2 символи).");
  if (!contact) return showError("#registerError", "Введіть коректну пошту або номер телефону, наприклад 0981234567.");
  if (pass.length < 6) return showError("#registerError", "Пароль має містити щонайменше 6 символів.");
  const list = accounts();
  if (list.some((a) => a.contact === contact)) return showError("#registerError", "Акаунт з такою поштою чи номером уже існує. Спробуйте увійти.");
  const account = { name, contact, hash: await hashPass(pass, contact) };
  list.push(account);
  save("pvd:accounts", list);
  finishAuth(account, "Дякуємо за реєстрацію");
});

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const contact = normalizeContact($("#loginId").value);
  const pass = $("#loginPass").value;
  if (!contact || !pass) return showError("#loginError", "Введіть пошту чи номер телефону та пароль.");
  const account = accounts().find((a) => a.contact === contact);
  if (!account || account.hash !== await hashPass(pass, contact)) {
    return showError("#loginError", "Невірні дані для входу. Перевірте пошту, номер і пароль або зареєструйтеся.");
  }
  finishAuth(account, "З поверненням");
});

$("#logoutBtn").addEventListener("click", () => {
  state.user = null;
  try { localStorage.removeItem("pvd:user"); } catch { /* ігноруємо */ }
  $("#loginForm").reset();
  $("#registerForm").reset();
  setTab("login");
  renderAccount();
  toast("Ви вийшли з акаунта");
});

/* ===== Робота з базою: завантаження, додавання, редагування, видалення ===== */
// Усі виклики window.api — з async/await. Відповідь завжди { ok, data } або { ok, error }.

// Перемалювати все, що залежить від списку книг
function refreshBooks() {
  popular = topBooks();
  renderCategories();
  renderGrid();
  renderBanner();
  updateFavCount();
  updateCartCount();
  if ($("#resModal").open) renderReserveList();
  if ($("#favModal").open) renderFavList();
}

// Завантажити список книг з бази. silent = true — без напису «Завантаження…»
async function loadBooks({ silent = false } = {}) {
  if (!silent) {
    state.loading = true;
    renderGrid();
  }
  state.loadError = "";
  try {
    const res = await window.api.booksList();
    if (res.ok) {
      books = res.data;
      pruneCart(); // прибираємо з бронювання книги, яких уже немає в базі
    } else {
      state.loadError = res.error;
    }
  } catch (err) {
    state.loadError = "Не вдалося зв'язатися з main.js. Перезапустіть програму.";
    console.error(err);
  }
  state.loading = false;
  refreshBooks();
}

/* ===== Форма додавання / редагування книги ===== */
// Enter у полі форми зберігає (це звичайний submit), Esc закриває вікно (<dialog>).
const COVER_PALETTE = [["#ff7a00", "#ffb066"], ["#c94f00", "#ff8a2b"], ["#2a1d12", "#7a4a1d"], ["#e86a00", "#ffc27a"]];

$("#bfCategory").innerHTML = CATEGORIES.filter((c) => c !== "Усі")
  .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");

function openBookForm(id) {
  const b = id ? books.find((x) => x.id === id) : null;
  if ($("#bookModal").open) $("#bookModal").close();
  $("#bookFormTitle").textContent = b ? "Редагувати книгу" : "Нова книга";
  $("#bfId").value = b ? b.id : "";   // id — рядок
  $("#bfTitle").value = b ? b.title : "";
  $("#bfAuthor").value = b ? b.author : "";
  $("#bfCategory").value = b ? b.category : CATEGORIES[1];
  $("#bfYear").value = b ? b.year : "";
  $("#bfPrice").value = b ? b.price : "";
  $("#bfDesc").value = b ? b.desc : "";
  showError("#bookFormError");
  $("#bookFormModal").showModal();
  $("#bfTitle").focus();
}

// Видалення за id (рядок) з підтвердженням
async function deleteBook(id) {
  const b = books.find((x) => x.id === id);
  if (!b || !confirm("Видалити запис?")) return;
  try {
    const res = await window.api.booksDelete(id);
    if (!res.ok) return showError("#detailError", res.error);
    state.favorites = state.favorites.filter((x) => x !== id);
    save("pvd:favorites", state.favorites);
    $("#bookModal").close();
    await loadBooks({ silent: true });
    toast(`«${b.title}» видалено`);
  } catch (err) {
    showError("#detailError", "Не вдалося зв'язатися з main.js.");
    console.error(err);
  }
}

$("#bookForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (state.saving) return; // уже зберігається — ігноруємо повторний Enter
  const id = $("#bfId").value; // порожній рядок = нова книга; інакше id запису (рядок)
  const title = $("#bfTitle").value.trim();
  const author = $("#bfAuthor").value.trim();
  const category = $("#bfCategory").value;
  const year = Number($("#bfYear").value);
  const price = Number($("#bfPrice").value);
  const desc = $("#bfDesc").value.trim();

  // Швидка перевірка у вікні (остаточну перевірку все одно робить db.js)
  const check = validateBook({ title, price });
  if (!check.ok) return showError("#bookFormError", check.error);
  if (author.length < 2) return showError("#bookFormError", "Введіть автора (щонайменше 2 символи).");
  if (!Number.isInteger(year) || year < 1000 || year > new Date().getFullYear()) {
    return showError("#bookFormError", "Рік має бути цілим числом від 1000 до поточного.");
  }

  const submitBtn = $("#bookForm button[type=submit]");
  state.saving = true;
  submitBtn.disabled = true;
  try {
    let res;
    if (id) {
      // Редагування: передаємо ПОВНИЙ об'єкт (зі старими popularity, colors, ink)
      const old = books.find((x) => x.id === id);
      if (!old) return showError("#bookFormError", "Книгу не знайдено. Оновіть список.");
      const full = { title, author, category, year, price, desc, popularity: old.popularity, colors: old.colors };
      if (old.ink) full.ink = old.ink;
      res = await window.api.booksUpdate(id, full);
    } else {
      // Нова книга: id створить MongoDB
      const colors = COVER_PALETTE[books.length % COVER_PALETTE.length];
      res = await window.api.booksCreate({ title, author, category, year, price, desc, popularity: 50, colors });
    }
    if (!res.ok) return showError("#bookFormError", res.error);
    showError("#bookFormError");
    $("#bookFormModal").close();
    await loadBooks({ silent: true });
    toast(id ? `«${title}» оновлено` : `«${title}» додано в каталог`);
  } catch (err) {
    showError("#bookFormError", "Не вдалося зв'язатися з main.js.");
    console.error(err);
  } finally {
    state.saving = false;
    submitBtn.disabled = false;
  }
});

$("#addBookBtn").addEventListener("click", () => openBookForm(null));

/* ===== Події ===== */
document.addEventListener("click", (e) => {
  const t = e.target;

  if (t.closest("[data-reload]")) { loadBooks(); return; }

  const fav = t.closest("[data-fav]");
  if (fav) { toggleFav(fav.dataset.fav); return; }

  const rsv = t.closest("[data-reserve]");
  if (rsv) { toggleReserve(rsv.dataset.reserve); return; }

  const open = t.closest("[data-open]");
  if (open) { openBook(open.dataset.open); return; }

  const edit = t.closest("[data-edit]");
  if (edit) { openBookForm(edit.dataset.edit); return; }

  const del = t.closest("[data-delete]");
  if (del) { deleteBook(del.dataset.delete); return; }

  const cat = t.closest("[data-cat]");
  if (cat) { state.category = cat.dataset.cat; renderCategories(); renderGrid(); return; }

  const dot = t.closest("[data-slide]");
  if (dot) { moveSlide(Number(dot.dataset.slide)); startAutoplay(); return; }

  const go = t.closest("[data-close-go]");
  if (go) { $("#bookModal").close(); goTo(go.dataset.closeGo); return; }

  const target = t.closest("[data-target]");
  if (target) { goTo(target.dataset.target); return; }

  const closeBtn = t.closest("[data-close]");
  if (closeBtn) { closeBtn.closest("dialog").close(); return; }

  // клік по затемненню
  if (t instanceof HTMLDialogElement) t.close();
});

$("#sortSelect").addEventListener("change", (e) => { state.sort = e.target.value; renderGrid(); });

$("#searchInput").addEventListener("input", (e) => {
  state.query = e.target.value;
  renderGrid();
  if (state.query.trim()) {
    const top = $("#screen-catalog").getBoundingClientRect().top;
    if (top > header.offsetHeight + 80) goTo("screen-catalog");
  }
});
$("#searchForm").addEventListener("submit", (e) => { e.preventDefault(); goTo("screen-catalog"); });

$("#favBtn").addEventListener("click", () => { renderFavList(); $("#favModal").showModal(); });
$("#resBtn").addEventListener("click", () => { showError("#resError"); renderReserveList(); $("#resModal").showModal(); });
$("#resConfirm").addEventListener("click", confirmReservation);
$("#accBtn").addEventListener("click", () => { renderAccount(); $("#accModal").showModal(); });

$("#prevSlide").addEventListener("click", () => { moveSlide(state.slide - 1); startAutoplay(); });
$("#nextSlide").addEventListener("click", () => { moveSlide(state.slide + 1); startAutoplay(); });

document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea") || document.querySelector("dialog[open]")) return;
  if (e.key === "ArrowLeft")  { moveSlide(state.slide - 1); startAutoplay(); }
  if (e.key === "ArrowRight") { moveSlide(state.slide + 1); startAutoplay(); }
});

const hero = $("#screen-home");
// Гаряча клавіша Ctrl+N (на Mac Cmd+N): відкриває форму додавання книги.
// Не спрацьовує, якщо відкрите будь-яке вікно <dialog open> або курсор у полі вводу.
// Перевіряємо e.code (фізична клавіша N), щоб працювало і в українській розкладці.
document.addEventListener("keydown", (e) => {
  if (e.code !== "KeyN" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.repeat) return;

  const el = e.target instanceof Element ? e.target : null;
  if (el && el.closest("input, select, textarea, [contenteditable]")) return;
  if (document.querySelector("dialog[open]")) return;

  e.preventDefault();
  openBookForm(null); // відкриває форму й ставить курсор у поле «Назва»
});
hero.addEventListener("mouseenter", stopAutoplay);
hero.addEventListener("mouseleave", startAutoplay);
hero.addEventListener("focusin", stopAutoplay);
hero.addEventListener("focusout", startAutoplay);

// свайп на смартфонах
let touchX = null;
hero.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; stopAutoplay(); }, { passive: true });
hero.addEventListener("touchend", (e) => {
  if (touchX !== null) {
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 40) moveSlide(state.slide + (dx < 0 ? 1 : -1));
  }
  touchX = null;
  startAutoplay();
}, { passive: true });

/* ===== Перевірка зв'язку з main.js (через window.api з preload.js) ===== */
$("#ping-btn").addEventListener("click", async () => {
  const out = $("#ping-result");
  try {
    const response = await window.api.ping(); // { ok: true, data: 'pong' }
    out.textContent = response.ok ? `Зв'язок є: ${response.data}` : "Помилка відповіді";
  } catch (error) {
    out.textContent = "Не вдалося зв'язатися з main.js";
    console.error(error);
  }
  toast(out.textContent); // ще й спливаюче повідомлення, щоб було добре видно
});

/* ===== Старт ===== */
$("#year").textContent = new Date().getFullYear();
renderCategories();
renderGrid();
renderBanner();
renderAccount();
updateFavCount();
updateCartCount();
updateActiveScreen();
startAutoplay();
loadBooks(); // завантажуємо книги з бази