"use strict";

/* Дані (BOOKS, CATEGORIES) беремо з data/books.js */


/* ===== Стан ===== */
const state = {
  category: "Усі",
  sort: "popular",
  query: "",
  favorites: load("pvd:favorites", []),
  user: load("pvd:user", null),
  slide: 0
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
const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
//const norm = (s) => s.toLowerCase().replace(/[’'`ʼ]/g, "'");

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
  const list = searchBooks(BOOKS, state.query)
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
    const n = c === "Усі" ? BOOKS.length : BOOKS.filter((b) => b.category === c).length;
    return `<li><button type="button" class="cat-btn" data-cat="${c}" aria-pressed="${c === state.category}">
      <span>${c}</span><small>${n}</small></button></li>`;
  }).join("");
}

/* ===== Каталог ===== */
function renderGrid() {
  const books = getVisibleBooks();
  $("#grid").innerHTML = books.map((b) => `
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
    </article>`).join("");

  $("#empty").hidden = books.length > 0;
  const n = books.length;
  const word = n % 10 === 1 && n % 100 !== 11 ? "книга" : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? "книги" : "книг";
  $("#resultCount").textContent = `${n} ${word}`;
}

/* ===== Банер (екран 1) ===== */
const topBooks = () => [...BOOKS].sort((a, b) => b.popularity - a.popularity).slice(0, 5);
let popular = topBooks();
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
  const book = BOOKS.find((b) => b.id === id);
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
  const items = state.favorites.map((id) => BOOKS.find((b) => b.id === id)).filter(Boolean);
  $("#favEmpty").hidden = items.length > 0;
  $("#favList").innerHTML = items.map((b) => `
    <li class="fav-item">
      ${coverHTML(b, "cover--sm")}
      <div class="fav-item__info"><strong>${esc(b.title)}</strong><span>${esc(b.author)} · ${money(b.price)}</span></div>
      <button class="rm" type="button" data-fav="${b.id}">Прибрати</button>
    </li>`).join("");
}

/* ===== Вікно книги ===== */
function openBook(id) {
  const b = BOOKS.find((x) => x.id === id);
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
          <button class="btn btn--ghost" type="button" data-close-go="screen-about">Забрати в магазині</button>
          <button class="btn btn--ghost" type="button" data-edit="${b.id}">Редагувати</button>
          <button class="btn btn--ghost" type="button" data-delete="${b.id}">Видалити</button>
        </div>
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

/* ===== Форма додавання / редагування книги ===== */
// Enter у полі форми зберігає (це звичайний submit), Esc закриває вікно (<dialog>).
// Зміни поки живуть лише в пам'яті: після перезапуску повертається масив з data/books.js.
// Коли додамо MongoDB, збереження перенесемо в базу.
const COVER_PALETTE = [["#ff7a00", "#ffb066"], ["#c94f00", "#ff8a2b"], ["#2a1d12", "#7a4a1d"], ["#e86a00", "#ffc27a"]];

$("#bfCategory").innerHTML = CATEGORIES.filter((c) => c !== "Усі")
  .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");

// BOOKS — const, тому не можемо присвоїти йому новий масив:
// замінюємо вміст масиву на новий результат з app.js (addBook / removeBook)
function setBooks(next) {
  BOOKS.splice(0, BOOKS.length, ...next);
}

// Перемалювати все, що залежить від списку книг
function refreshBooks() {
  popular = topBooks();
  renderCategories();
  renderGrid();
  renderBanner();
  updateFavCount();
  if ($("#favModal").open) renderFavList();
}

function openBookForm(id) {
  const b = id ? BOOKS.find((x) => x.id === id) : null;
  if ($("#bookModal").open) $("#bookModal").close();
  $("#bookFormTitle").textContent = b ? "Редагувати книгу" : "Нова книга";
  $("#bfId").value = b ? b.id : "";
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

function deleteBook(id) {
  const b = BOOKS.find((x) => x.id === id);
  if (!b || !confirm(`Видалити книгу «${b.title}»?`)) return;
  setBooks(removeBook(BOOKS, id)); // видалення за id (app.js)
  state.favorites = state.favorites.filter((x) => x !== id);
  save("pvd:favorites", state.favorites);
  $("#bookModal").close();
  refreshBooks();
  toast(`«${b.title}» видалено`);
}

$("#bookForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const id = Number($("#bfId").value) || null;
  const title = $("#bfTitle").value.trim();
  const author = $("#bfAuthor").value.trim();
  const category = $("#bfCategory").value;
  const year = Number($("#bfYear").value);
  const price = Number($("#bfPrice").value);
  const desc = $("#bfDesc").value.trim();

  // перевірка назви (не порожня, до 50 символів) і ціни (число > 0) — validateBook з app.js
  const check = validateBook({ title, price });
  if (!check.ok) return showError("#bookFormError", check.error);
  if (author.length < 2) return showError("#bookFormError", "Введіть автора (щонайменше 2 символи).");
  if (!Number.isInteger(year) || year < 1000 || year > new Date().getFullYear()) {
    return showError("#bookFormError", "Рік має бути цілим числом від 1000 до поточного.");
  }

  if (id) {
    // редагування існуючої книги
    Object.assign(BOOKS.find((x) => x.id === id), { title, author, category, year, price, desc });
    toast(`«${title}» оновлено`);
  } else {
    // нова книга
    const colors = COVER_PALETTE[BOOKS.length % COVER_PALETTE.length];
    setBooks(addBook(BOOKS, { title, author, category, year, price, desc, popularity: 50, colors })); // id дає addBook
    toast(`«${title}» додано в каталог`);
  }
  $("#bookFormModal").close();
  refreshBooks();
});

$("#addBookBtn").addEventListener("click", () => openBookForm(null));

/* ===== Події ===== */
document.addEventListener("click", (e) => {
  const t = e.target;

  const fav = t.closest("[data-fav]");
  if (fav) { toggleFav(Number(fav.dataset.fav)); return; }

  const open = t.closest("[data-open]");
  if (open) { openBook(Number(open.dataset.open)); return; }

  const edit = t.closest("[data-edit]");
  if (edit) { openBookForm(Number(edit.dataset.edit)); return; }

  const del = t.closest("[data-delete]");
  if (del) { deleteBook(Number(del.dataset.delete)); return; }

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
$("#accBtn").addEventListener("click", () => { renderAccount(); $("#accModal").showModal(); });

$("#prevSlide").addEventListener("click", () => { moveSlide(state.slide - 1); startAutoplay(); });
$("#nextSlide").addEventListener("click", () => { moveSlide(state.slide + 1); startAutoplay(); });

document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea") || document.querySelector("dialog[open]")) return;
  if (e.key === "ArrowLeft")  { moveSlide(state.slide - 1); startAutoplay(); }
  if (e.key === "ArrowRight") { moveSlide(state.slide + 1); startAutoplay(); }
});

const hero = $("#screen-home");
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
updateActiveScreen();
startAutoplay();
