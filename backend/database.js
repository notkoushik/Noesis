import {
  bookRepository,
  chapterRepository,
  noteRepository,
  conceptRepository,
  edgeRepository,
  chunkRepository,
  userRepository,
  usageRepository,
  studentConceptStateRepository,
  studentQuestionRepository
} from './container.js';

export const BookRepository = bookRepository;
export const ChapterRepository = chapterRepository;
export const NoteRepository = noteRepository;
export const ConceptRepository = conceptRepository;
export const EdgeRepository = edgeRepository;
export const ChunkRepository = chunkRepository;
export const UserRepository = userRepository;
export const UsageRepository = usageRepository;
export const StudentConceptStateRepository = studentConceptStateRepository;
export const StudentQuestionRepository = studentQuestionRepository;
export const prisma = null; // Removed raw prisma client export to reinforce domain repository separation
export const query = null;  // Reinforce raw SQLite removal
export const db = null;
