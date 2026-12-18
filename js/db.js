// db.js — єдине місце в проєкті, де відбувається розмова з базою MongoDB.
// Працює в головному процесі (main.js). Вікно (renderer.js) сюди не звертається напряму.
// Адресу бази беремо зі змінної MONGODB_URI з файлу .env (для Atlas).
// Якщо її немає — використовується локальна база mongodb://127.0.0.1:27017.

const { MongoClient, ObjectId } = require('mongodb');

// ---- Налаштування ----
const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = 'partiya_vi_de'; // назва бази (латиницею, без пробілів)
const BOOKS = 'books';           // колекція 1: книги
const HISTORY = 'history';       // колекція 2: історія дій
const RESERVATIONS = 'reservations'; // колекція 3: бронювання
const MAX_RESERVATION = 20;          // максимум книг в одному бронюванні

// Дозволені категорії (як у data/books.js)
const CATEGORIES = ['Поезія', 'Проза', 'Драма', 'Сучасна'];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

let client = null;
let db = null;

// Підключення до бази. Виконується один раз, далі повертає готове з'єднання
async function connect() {
  if (db) return db;
  try {
    client = new MongoClient(URI, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    db = client.db(DB_NAME);
  } catch (err) {
    client = null;
    db = null;
    throw new Error('Не вдалося підключитися до MongoDB. Перевірте інтернет, IP в Atlas і рядок у .env. (' + err.message + ')');
  }
  await seed();
  return db;
}

// Початкові книги (без id: його створює MongoDB)
const SEED_BOOKS = [
  {"title":"Кобзар","author":"Тарас Шевченко","category":"Поезія","year":1840,"price":320,"popularity":100,"colors":["#ff7a00","#ffb066"],"desc":"Головна книга українського слова: поеми й вірші, що сформували національну свідомість."},
  {"title":"Захар Беркут","author":"Іван Франко","category":"Проза","year":1883,"price":240,"popularity":88,"colors":["#c94f00","#ff8a2b"],"desc":"Історична повість про громаду карпатських горян і боротьбу за свободу."},
  {"title":"Лісова пісня","author":"Леся Українка","category":"Драма","year":1911,"price":210,"popularity":95,"colors":["#e86a00","#ffc27a"],"desc":"Драма-феєрія про кохання Мавки й Лукаша та красу волинського лісу."},
  {"title":"Енеїда","author":"Іван Котляревський","category":"Поезія","year":1798,"price":260,"popularity":70,"colors":["#ff8f1f","#ffd09e"],"desc":"Перший твір нової української літератури, написаний живою народною мовою."},
  {"title":"Тіні забутих предків","author":"Михайло Коцюбинський","category":"Проза","year":1911,"price":190,"popularity":90,"colors":["#2a1d12","#7a4a1d"],"desc":"Гуцульська повість про Івана й Марічку, де кохання межує з міфом."},
  {"title":"Інтернат","author":"Сергій Жадан","category":"Сучасна","year":2017,"price":360,"popularity":97,"colors":["#ff7a00","#2a1d12"],"desc":"Роман про один день на Донбасі, де вчитель мусить врятувати племінника."},
  {"title":"Маруся Чурай","author":"Ліна Костенко","category":"Поезія","year":1979,"price":280,"popularity":93,"colors":["#f06400","#ffb347"],"desc":"Історичний роман у віршах про легендарну полтавську співачку."},
  {"title":"Сонячні кларнети","author":"Павло Тичина","category":"Поезія","year":1918,"price":230,"popularity":66,"colors":["#ffa733","#fff0d6"],"ink":"#7a3b00","desc":"Дебютна збірка, сповнена музики, світла й гармонії."},
  {"title":"Музей покинутих секретів","author":"Оксана Забужко","category":"Сучасна","year":2009,"price":520,"popularity":85,"colors":["#a83f00","#ff8a2b"],"desc":"Масштабний роман про долі кількох поколінь і таємниці історії України."},
  {"title":"Палімпсести","author":"Василь Стус","category":"Поезія","year":1986,"price":300,"popularity":82,"colors":["#2a1d12","#c94f00"],"desc":"Поетична збірка, написана в неволі, — свідчення незламності духу."},
  {"title":"Рекреації","author":"Юрій Андрухович","category":"Сучасна","year":1992,"price":250,"popularity":78,"colors":["#ff7a00","#ffd9b3"],"ink":"#4a2400","desc":"Карнавальний роман про три дні фестивалю в Чортополі."},
  {"title":"Собор","author":"Олесь Гончар","category":"Проза","year":1968,"price":270,"popularity":72,"colors":["#8a3500","#ff9d3d"],"desc":"Роман про відповідальність людини за духовну спадщину рідного краю."},
  {"title":"Інститутка","author":"Марко Вовчок","category":"Проза","year":1860,"price":180,"popularity":55,"colors":["#ff9d3d","#ffe2c2"],"ink":"#6b2f00","desc":"Гостра повість про кріпацтво та долю дівчини з поміщицького дому."},
  {"title":"Кайдашева сім'я","author":"Іван Нечуй-Левицький","category":"Проза","year":1879,"price":200,"popularity":84,"colors":["#d95f00","#ffb066"],"desc":"Соковитий побутовий роман про сварки, хазяйство й селянську мудрість."},
  {"title":"Тигролови","author":"Іван Багряний","category":"Проза","year":1944,"price":290,"popularity":89,"colors":["#2a1d12","#ff7a00"],"desc":"Пригодницький роман про втечу з радянської в'язниці та боротьбу за волю."},
  {"title":"Лебеді материнства","author":"Василь Симоненко","category":"Поезія","year":1963,"price":220,"popularity":76,"colors":["#ffb347","#fff4e6"],"ink":"#7a3b00","desc":"Збірка щирої, сміливої лірики шістдесятника, що пішов надто рано."},
  {"title":"Фелікс Австрія","author":"Софія Андрухович","category":"Сучасна","year":2014,"price":340,"popularity":80,"colors":["#b34700","#ff9a3d"],"desc":"Роман про Станиславів на початку XX століття, любов і війну."},
  {"title":"Мойсей","author":"Іван Франко","category":"Поезія","year":1905,"price":250,"popularity":62,"colors":["#ff7a00","#7a3b00"],"desc":"Поема про шлях народу до своєї землі та роль провідника."},
  {"title":"Камінна душа","author":"Леся Українка","category":"Драма","year":1912,"price":200,"popularity":50,"colors":["#e07000","#ffcf99"],"ink":"#4a2400","desc":"Драматична поема про вірність, зраду й вибір між честю та вигодою."},
  {"title":"Момент","author":"Володимир Винниченко","category":"Проза","year":1910,"price":210,"popularity":58,"colors":["#ff9d3d","#c94f00"],"desc":"Психологічна новела про одну мить, що змінює людські долі."}
];

// Тестові дані: додаються, лише якщо колекція порожня
async function seed() {
  const books = db.collection(BOOKS);
  if ((await books.countDocuments()) === 0) {
    const docs = SEED_BOOKS.map((b) => ({ ...b, created_at: new Date() }));
    await books.insertMany(docs);
  }
}

// Перевірка даних книги з вікна. Невалідні дані = помилка українською
function cleanItem(data) {
  if (typeof data !== 'object' || data === null) throw new Error('Некоректні дані');
  const { title, author, category, year, price, desc = '', ink } = data;
  let { popularity = 50, colors = ['#ff7a00', '#ffb066'] } = data;

  if (typeof title !== 'string' || title.trim() === '' || title.length > 50) {
    throw new Error('Назва: непорожній текст до 50 символів');
  }
  if (typeof author !== 'string' || author.trim().length < 2 || author.length > 100) {
    throw new Error('Автор: текст від 2 до 100 символів');
  }
  if (typeof category !== 'string' || !CATEGORIES.includes(category)) {
    throw new Error('Категорія: одна з — ' + CATEGORIES.join(', '));
  }
  if (typeof year !== 'number' || !Number.isInteger(year) || year < 1000 || year > new Date().getFullYear()) {
    throw new Error('Рік: ціле число від 1000 до поточного року');
  }
  if (typeof price !== 'number' || !(price > 0)) {
    throw new Error('Ціна: число більше нуля');
  }
  if (typeof popularity !== 'number' || !Number.isInteger(popularity) || popularity < 0 || popularity > 100) {
    throw new Error('Популярність: ціле число від 0 до 100');
  }
  if (!Array.isArray(colors) || colors.length !== 2 ||
      !colors.every((c) => typeof c === 'string' && HEX_COLOR.test(c))) {
    throw new Error('Кольори обкладинки: два кольори у форматі #rrggbb');
  }
  if (ink !== undefined && (typeof ink !== 'string' || !HEX_COLOR.test(ink))) {
    throw new Error('Колір тексту: формат #rrggbb');
  }
  if (typeof desc !== 'string' || desc.length > 500) {
    throw new Error('Опис: текст до 500 символів');
  }

  // Беремо лише дозволені поля: інші, що надійшли з вікна, ігноруємо
  const clean = { title: title.trim(), author: author.trim(), category, year, price, popularity, colors, desc };
  if (ink !== undefined) clean.ink = ink;
  return clean;
}

// id приходить рядком; перевіряємо формат і перетворюємо на ObjectId
function toObjectId(id) {
  if (typeof id !== 'string' || !/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new Error('Некоректний id');
  }
  return new ObjectId(id);
}

// У вікно віддаємо id як рядок
function out(doc) {
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest };
}

// ---- Колекція 1: книги ----
async function listBooks() {
  const d = await connect();
  const docs = await d.collection(BOOKS).find({}).sort({ title: 1 }).toArray();
  return docs.map(out);
}

async function createBook(data) {
  const d = await connect();
  const doc = { ...cleanItem(data), created_at: new Date() };
  const res = await d.collection(BOOKS).insertOne(doc);
  return out({ _id: res.insertedId, ...doc });
}

async function updateBook(id, data) {
  const d = await connect();
  const res = await d.collection(BOOKS).updateOne(
    { _id: toObjectId(id) },
    { $set: cleanItem(data) }
  );
  if (res.matchedCount === 0) throw new Error('Запис не знайдено');
  return { id };
}

async function deleteBook(id) {
  const d = await connect();
  const res = await d.collection(BOOKS).deleteOne({ _id: toObjectId(id) });
  if (res.deletedCount === 0) throw new Error('Запис не знайдено');
  return { id };
}

// ---- Колекція 2: історія ----
async function addHistory(action) {
  const d = await connect();
  if (typeof action !== 'string' || action.trim() === '' || action.length > 100) {
    throw new Error('Дія: непорожній текст до 100 символів');
  }
  const doc = { action: action.trim(), created_at: new Date() };
  const res = await d.collection(HISTORY).insertOne(doc);
  return out({ _id: res.insertedId, ...doc });
}

async function listHistory() {
  const d = await connect();
  const docs = await d.collection(HISTORY).find({}).sort({ created_at: -1 }).limit(50).toArray();
  return docs.map(out);
}

// ---- Колекція 3: бронювання ----
// Створює бронювання. З вікна приходять ЛИШЕ id (масив рядків по 24 символи 0-9 a-f).
// Книги шукаємо в базі, а titles, count і total рахуємо самі за даними з бази.
async function createReservation(bookIds) {
  if (!Array.isArray(bookIds) || bookIds.length === 0 || bookIds.length > MAX_RESERVATION) {
    throw new Error('Бронювання: від 1 до ' + MAX_RESERVATION + ' книг');
  }
  // toObjectId відхиляє все, що не є 24-символьним hex-рядком; прибираємо повтори
  const ids = [...new Set(bookIds.map((id) => String(toObjectId(id))))];
  const objectIds = ids.map(toObjectId);

  const d = await connect();
  const docs = await d.collection(BOOKS).find({ _id: { $in: objectIds } }).toArray();
  if (docs.length !== ids.length) {
    throw new Error('Деяких книг уже немає в каталозі. Оновіть список і спробуйте ще раз.');
  }
  const byId = new Map(docs.map((b) => [String(b._id), b]));
  const ordered = ids.map((id) => byId.get(id));

  const titles = ordered.map((b) => b.title);
  const total = Math.round(ordered.reduce((s, b) => s + (Number(b.price) || 0), 0) * 100) / 100;
  const doc = { bookIds: objectIds, titles, count: ordered.length, total, created_at: new Date() };
  const res = await d.collection(RESERVATIONS).insertOne(doc);
  // у вікно віддаємо id рядками
  return { id: String(res.insertedId), bookIds: ids, titles, count: doc.count, total, created_at: doc.created_at };
}

async function close() {
  if (client) await client.close();
  client = null;
  db = null;
}

module.exports = {
  connect, close,
  listBooks, createBook, updateBook, deleteBook,
  addHistory, listHistory,
  createReservation
};