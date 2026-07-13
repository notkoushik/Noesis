import { query } from './database.js';

async function check() {
  console.log("=== BOOKS ===");
  const books = await query.all("SELECT * FROM books");
  console.log(books);
  
  console.log("=== CHAPTERS COUNT ===");
  const chapters = await query.all("SELECT book_id, COUNT(*) as count FROM chapters GROUP BY book_id");
  console.log(chapters);
  
  process.exit(0);
}

check();
