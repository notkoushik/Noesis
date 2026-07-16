import { prisma } from '../infrastructure/prisma/client.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function main() {
  try {
    const books = await prisma.book.findMany();
    console.log("=== BOOKS ===");
    console.log(books);
    
    const chapters = await prisma.chapter.findMany();
    console.log("=== CHAPTERS ===");
    console.log(chapters.map(c => ({ id: c.id, bookId: c.bookId, num: c.num, title: c.title })));

    const users = await prisma.user.findMany();
    console.log("=== USERS ===");
    console.log(users.map(u => ({ id: u.id, email: u.email })));
  } catch (err) {
    console.error("Error:", err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
