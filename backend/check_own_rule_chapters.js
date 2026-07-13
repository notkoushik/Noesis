import { query } from './database.js';

async function check() {
  const chapters = await query.all("SELECT * FROM chapters WHERE book_id = 'book_1782236961560' ORDER BY num ASC");
  console.log(chapters);
  process.exit(0);
}

check();
