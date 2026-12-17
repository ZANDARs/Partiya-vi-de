// data/books.js — тимчасова "база даних" книг.
// Коли підключимо MongoDB, цей файл замінимо на запити до бази.
//
// Поля книги:
//   id         — унікальний номер
//   title      — назва
//   author     — автор
//   price      — ціна в грн
//   bestseller — true, якщо показувати на Головній (бестселлери тижня)
//   inStock    — true, якщо є в наявності (показуємо в Каталозі)

const BOOKS = [
  { id: 1, title: 'Кобзар',                      author: 'Тарас Шевченко',        price: 350, bestseller: true,  inStock: true },
  { id: 2, title: 'Лісова пісня',                author: 'Леся Українка',         price: 220, bestseller: true,  inStock: true },
  { id: 3, title: 'Тіні забутих предків',        author: 'Михайло Коцюбинський',  price: 180, bestseller: true,  inStock: true },
  { id: 4, title: 'Захар Беркут',                author: 'Іван Франко',           price: 200, bestseller: false, inStock: true },
  { id: 5, title: 'Intermezzo',                  author: 'Михайло Коцюбинський',  price: 160, bestseller: false, inStock: true },
  { id: 6, title: 'Місто',                       author: 'Валер\'ян Підмогильний', price: 240, bestseller: true,  inStock: true },
  { id: 7, title: 'Енеїда',                      author: 'Іван Котляревський',    price: 190, bestseller: false, inStock: true },
  { id: 8, title: 'Маруся Чурай',                author: 'Ліна Костенко',         price: 260, bestseller: false, inStock: false }
];
