async function check() {
  const booksRes = await fetch('http://localhost:5000/api/books');
  const books = await booksRes.json();
  console.log("=== API BOOKS ===");
  console.log(books);
  
  for (const b of books) {
    const chaptersRes = await fetch(`http://localhost:5000/api/chapters?book_id=${b.id}`);
    const chapters = await chaptersRes.json();
    console.log(`=== API CHAPTERS FOR ${b.id} ===`);
    console.log(chapters.length, "chapters");
  }
}

check();
