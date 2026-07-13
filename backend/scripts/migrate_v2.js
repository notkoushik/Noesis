import sqlite3 from 'sqlite3';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, '..', 'notes.db');

const SYSTEM_USER_ID = '88888888-8888-4888-8888-888888888888';

// Deterministic UUID from a string key
function toUUID(key) {
  if (!key) return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(key)) return key.toLowerCase();

  const hash = crypto.createHash('sha1').update(key).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '5' + hash.substring(13, 16),
    ((parseInt(hash.substring(16, 18), 16) & 0x3f) | 0x80).toString(16) + hash.substring(18, 20),
    hash.substring(20, 32)
  ].join('-');
}

async function run() {
  console.log(`Connecting to SQLite database at: ${DB_PATH}`);
  const sqliteDb = new sqlite3.Database(DB_PATH);
  
  const sqliteQuery = {
    all(sql, params = []) {
      return new Promise((resolve, reject) => {
        sqliteDb.all(sql, params, (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        });
      });
    }
  };

  console.log('Connecting to PostgreSQL database via Prisma...');
  const prisma = new PrismaClient();

  try {
    // 1. Ensure System User exists
    console.log('Ensuring System User exists in Postgres...');
    const systemUser = await prisma.user.upsert({
      where: { email: 'system@local' },
      update: {},
      create: {
        id: SYSTEM_USER_ID,
        email: 'system@local',
        name: 'System User'
      }
    });
    console.log(`System User verified: ${systemUser.id}`);

    // 2. Discover all book IDs across all SQLite tables
    console.log('Discovering books from SQLite...');
    const sqliteBooks = await sqliteQuery.all('SELECT * FROM books');
    const sqliteChapters = await sqliteQuery.all('SELECT DISTINCT book_id FROM chapters');
    const sqliteNotes = await sqliteQuery.all('SELECT DISTINCT book_id FROM notes');
    const sqliteConcepts = await sqliteQuery.all('SELECT DISTINCT book_id FROM concepts');
    const sqliteEdges = await sqliteQuery.all('SELECT DISTINCT book_id FROM edges');
    const sqliteChunks = await sqliteQuery.all('SELECT DISTINCT book_id FROM chunks');

    const bookSlugs = new Set();
    sqliteBooks.forEach(b => bookSlugs.add(b.id));
    sqliteChapters.forEach(c => bookSlugs.add(c.book_id));
    sqliteNotes.forEach(n => bookSlugs.add(n.book_id));
    sqliteConcepts.forEach(c => bookSlugs.add(c.book_id));
    sqliteEdges.forEach(e => bookSlugs.add(e.book_id));
    sqliteChunks.forEach(c => bookSlugs.add(c.book_id));

    // Map SQLite string IDs (slugs) to generated Book UUIDs
    const bookUuidMap = new Map();

    console.log(`Migrating books (${bookSlugs.size} found)...`);
    for (const slug of bookSlugs) {
      const sqliteBook = sqliteBooks.find(b => b.id === slug);
      const title = sqliteBook?.title || `Book ${slug}`;
      const author = sqliteBook?.author || '';
      const domain = sqliteBook?.domain || 'general';

      const pgBook = await prisma.book.upsert({
        where: { slug },
        update: {
          title,
          author,
          domain
        },
        create: {
          slug,
          title,
          author,
          domain,
          ownerId: SYSTEM_USER_ID
        }
      });
      bookUuidMap.set(slug, pgBook.id);
      console.log(`- Book slug "${slug}" mapped to UUID "${pgBook.id}"`);
    }

    // 3. Migrate Chapters
    console.log('Migrating Chapters...');
    const rawChapters = await sqliteQuery.all('SELECT * FROM chapters');
    console.log(`Found ${rawChapters.length} chapters in SQLite.`);
    let chaptersCount = 0;
    for (const ch of rawChapters) {
      const bookUuid = bookUuidMap.get(ch.book_id);
      if (!bookUuid) continue;

      await prisma.chapter.upsert({
        where: {
          bookId_num: {
            bookId: bookUuid,
            num: ch.num
          }
        },
        update: {
          title: ch.title || '',
          color: ch.color || 'primary',
          desc: ch.desc || '',
          topics: ch.topics || '[]',
          pages: ch.pages || ''
        },
        create: {
          bookId: bookUuid,
          num: ch.num,
          title: ch.title || '',
          color: ch.color || 'primary',
          desc: ch.desc || '',
          topics: ch.topics || '[]',
          pages: ch.pages || ''
        }
      });
      chaptersCount++;
    }
    console.log(`Migrated ${chaptersCount} chapters.`);

    // 4. Migrate Notes
    console.log('Migrating Notes...');
    const rawNotes = await sqliteQuery.all('SELECT * FROM notes');
    console.log(`Found ${rawNotes.length} notes in SQLite.`);
    let notesCount = 0;
    for (const n of rawNotes) {
      const bookUuid = bookUuidMap.get(n.book_id);
      if (!bookUuid) continue;

      await prisma.note.upsert({
        where: {
          userId_bookId_chapterNum: {
            userId: SYSTEM_USER_ID,
            bookId: bookUuid,
            chapterNum: n.chapter_num
          }
        },
        update: {
          formulas: n.formulas || '',
          insights: n.insights || '',
          problems: n.problems || '',
          drawing: n.drawing || ''
        },
        create: {
          userId: SYSTEM_USER_ID,
          bookId: bookUuid,
          chapterNum: n.chapter_num,
          formulas: n.formulas || '',
          insights: n.insights || '',
          problems: n.problems || '',
          drawing: n.drawing || ''
        }
      });
      notesCount++;
    }
    console.log(`Migrated ${notesCount} notes.`);

    // 5. Migrate Concepts & StudentConceptStates
    console.log('Migrating Concepts & StudentConceptStates...');
    const rawConcepts = await sqliteQuery.all('SELECT * FROM concepts');
    console.log(`Found ${rawConcepts.length} concepts in SQLite.`);
    let conceptsCount = 0;
    for (const c of rawConcepts) {
      const bookUuid = bookUuidMap.get(c.book_id);
      if (!bookUuid) continue;

      const uuid = toUUID(c.id);
      const parentUuid = c.parent_id ? toUUID(c.parent_id) : null;

      // Upsert Concept Card details
      await prisma.concept.upsert({
        where: { id: uuid },
        update: {
          sqliteId: c.id,
          bookId: bookUuid,
          chapterNum: c.chapter_num,
          title: c.title || '',
          info: c.info || '',
          keywords: c.keywords || '[]',
          parentId: parentUuid,
          aiExplanation: c.ai_explanation || '',
          type: c.type || 'concept'
        },
        create: {
          id: uuid,
          sqliteId: c.id,
          bookId: bookUuid,
          chapterNum: c.chapter_num,
          title: c.title || '',
          info: c.info || '',
          keywords: c.keywords || '[]',
          parentId: parentUuid,
          aiExplanation: c.ai_explanation || '',
          type: c.type || 'concept'
        }
      });

      // Upsert Student Spaced Repetition State
      await prisma.studentConceptState.upsert({
        where: {
          userId_conceptId: { userId: SYSTEM_USER_ID, conceptId: uuid }
        },
        update: {
          interval: c.interval || 0,
          repetition: c.repetition || 0,
          easeFactor: c.ease_factor !== null && c.ease_factor !== undefined ? c.ease_factor : 2.5,
          nextReview: BigInt(c.next_review || 0),
          drawing: c.drawing || '',
          mastery: 0.0
        },
        create: {
          userId: SYSTEM_USER_ID,
          conceptId: uuid,
          interval: c.interval || 0,
          repetition: c.repetition || 0,
          easeFactor: c.ease_factor !== null && c.ease_factor !== undefined ? c.ease_factor : 2.5,
          nextReview: BigInt(c.next_review || 0),
          drawing: c.drawing || '',
          mastery: 0.0
        }
      });

      conceptsCount++;
    }
    console.log(`Migrated ${conceptsCount} concepts and student states.`);

    // 6. Migrate Edges
    console.log('Migrating Edges...');
    const rawEdges = await sqliteQuery.all('SELECT * FROM edges');
    console.log(`Found ${rawEdges.length} edges in SQLite.`);
    let edgesCount = 0;
    for (const e of rawEdges) {
      const bookUuid = bookUuidMap.get(e.book_id);
      if (!bookUuid) continue;

      const sourceUuid = toUUID(e.source_id);
      const targetUuid = toUUID(e.target_id);

      await prisma.edge.upsert({
        where: {
          bookId_sourceId_targetId_relation: {
            bookId: bookUuid,
            sourceId: sourceUuid,
            targetId: targetUuid,
            relation: e.relation
          }
        },
        update: {
          status: e.status || 'PENDING'
        },
        create: {
          bookId: bookUuid,
          sourceId: sourceUuid,
          targetId: targetUuid,
          relation: e.relation,
          status: e.status || 'PENDING'
        }
      });
      edgesCount++;
    }
    console.log(`Migrated ${edgesCount} edges.`);

    // 7. Migrate Chunks
    console.log('Migrating Chunks...');
    const rawChunks = await sqliteQuery.all('SELECT * FROM chunks');
    console.log(`Found ${rawChunks.length} chunks in SQLite.`);
    let chunksCount = 0;
    for (const ch of rawChunks) {
      const bookUuid = bookUuidMap.get(ch.book_id);
      if (!bookUuid) continue;

      const uuid = toUUID(ch.id);

      await prisma.chunk.upsert({
        where: { id: uuid },
        update: {
          sqliteId: ch.id,
          bookId: bookUuid,
          chapterNum: ch.chapter_num,
          chunkType: ch.chunk_type,
          content: ch.content,
          tags: ch.tags || '[]',
          metadata: ch.metadata || '{}'
        },
        create: {
          id: uuid,
          sqliteId: ch.id,
          bookId: bookUuid,
          chapterNum: ch.chapter_num,
          chunkType: ch.chunk_type,
          content: ch.content,
          tags: ch.tags || '[]',
          metadata: ch.metadata || '{}'
        }
      });
      chunksCount++;
    }
    console.log(`Migrated ${chunksCount} chunks.`);

    // 8. Migrate UsageLogs
    console.log('Migrating Usage Logs...');
    const rawLogs = await sqliteQuery.all('SELECT * FROM usage_logs');
    console.log(`Found ${rawLogs.length} usage logs in SQLite.`);
    let logsCount = 0;
    for (const log of rawLogs) {
      await prisma.usageLog.create({
        data: {
          userId: SYSTEM_USER_ID,
          action: log.action,
          timestamp: BigInt(log.timestamp)
        }
      });
      logsCount++;
    }
    console.log(`Migrated ${logsCount} usage logs.`);

    console.log('🎉 Data migration v2 completed successfully!');
  } catch (err) {
    console.error('❌ Data migration failed:', err);
  } finally {
    sqliteDb.close();
    await prisma.$disconnect();
  }
}

run();
