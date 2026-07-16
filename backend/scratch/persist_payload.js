import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { knowledgeApplicationService } from '../container.js';

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 4) {
    console.error("Usage: node persist_payload.js <userId> <bookId> <chapterNum> <payloadFilePath>");
    process.exit(1);
  }

  const userId = args[0];
  const bookId = args[1];
  const chapterNum = parseInt(args[2], 10);
  const payloadFilePath = args[3];

  console.log(`Loading payload from ${payloadFilePath}...`);
  const rawPayload = fs.readFileSync(payloadFilePath, 'utf8');
  const payload = JSON.parse(rawPayload);

  console.log(`Persisting payload in DB for user ${userId}, book ${bookId}, chapter ${chapterNum}...`);
  
  try {
    // 1. Persist the returned payload into PostgreSQL/Prisma
    await knowledgeApplicationService.ingestChapterPayload(
      userId,
      bookId,
      chapterNum,
      payload
    );
    console.log("✅ Successfully saved concepts, notes, and edges to database.");

    // 2. Index the new text chunks into the Coprocessor ChromaDB vector store
    const coprocessorPort = process.env.COPROCESSOR_PORT || 8000;
    const indexUrl = `http://127.0.0.1:${coprocessorPort}/index`;
    
    console.log(`Indexing chunks to ChromaDB via Coprocessor at ${indexUrl}...`);
    const chunks = payload.chunks.map(ch => ({
      id: ch.id,
      book_id: bookId,
      chapter_num: chapterNum,
      chunk_type: ch.chunk_type,
      content: ch.content,
      tags: ch.tags
    }));

    const indexRes = await fetch(indexUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chunks })
    });

    if (!indexRes.ok) {
      const errorText = await indexRes.text();
      console.error('❌ Failed to index chunks into ChromaDB:', errorText);
      process.exit(1);
    } else {
      console.log(`✅ Successfully indexed ${chunks.length} chunks into ChromaDB vector store.`);
    }

    process.exit(0);
  } catch (err) {
    console.error("❌ Error persisting payload:", err.message);
    process.exit(1);
  }
}

main();
