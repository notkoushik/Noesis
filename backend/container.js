// Infrastructure Services & Mappers
import { TextCompressionService } from './infrastructure/services/TextCompressionService.js';
import { BookMapper } from './infrastructure/mappers/BookMapper.js';
import { ChapterMapper } from './infrastructure/mappers/ChapterMapper.js';
import { NoteMapper } from './infrastructure/mappers/NoteMapper.js';
import { ConceptMapper } from './infrastructure/mappers/ConceptMapper.js';
import { EdgeMapper } from './infrastructure/mappers/EdgeMapper.js';
import { ChunkMapper } from './infrastructure/mappers/ChunkMapper.js';
import { UserMapper } from './infrastructure/mappers/UserMapper.js';
import { UsageMapper } from './infrastructure/mappers/UsageMapper.js';
import { StudentConceptStateMapper } from './infrastructure/mappers/StudentConceptStateMapper.js';
import { PrismaUnitOfWork } from './infrastructure/prisma/PrismaUnitOfWork.js';

// Concrete Prisma Repositories
import { PrismaBookRepository } from './infrastructure/prisma/PrismaBookRepository.js';
import { PrismaChapterRepository } from './infrastructure/prisma/PrismaChapterRepository.js';
import { PrismaNoteRepository } from './infrastructure/prisma/PrismaNoteRepository.js';
import { PrismaConceptRepository } from './infrastructure/prisma/PrismaConceptRepository.js';
import { PrismaEdgeRepository } from './infrastructure/prisma/PrismaEdgeRepository.js';
import { PrismaChunkRepository } from './infrastructure/prisma/PrismaChunkRepository.js';
import { PrismaUserRepository } from './infrastructure/prisma/PrismaUserRepository.js';
import { PrismaUsageRepository } from './infrastructure/prisma/PrismaUsageRepository.js';
import { PrismaStudentConceptStateRepository } from './infrastructure/prisma/PrismaStudentConceptStateRepository.js';
import { PrismaStudentQuestionRepository } from './infrastructure/prisma/PrismaStudentQuestionRepository.js';
import { PrismaStudentProfileRepository } from './infrastructure/prisma/PrismaStudentProfileRepository.js';
import { PrismaActivityEventRepository } from './infrastructure/prisma/PrismaActivityEventRepository.js';

// Domain Services
import { RetrievalService } from './knowledge_engine/services/RetrievalService.js';
import { GraphValidator } from './knowledge_engine/services/GraphValidator.js';
import { GraphTraversal } from './knowledge_engine/services/GraphTraversal.js';
import { GraphService } from './knowledge_engine/services/GraphService.js';
import { KnowledgeService } from './knowledge_engine/services/KnowledgeService.js';
import { ActivityTracker } from './domain/services/ActivityTracker.js';
import { ProfileCompiler } from './domain/services/ProfileCompiler.js';
import { ProfileRecompiler } from './domain/services/ProfileRecompiler.js';

// Application Services
import { KnowledgeApplicationService } from './application/KnowledgeApplicationService.js';

// 1. Instantiate Infrastructure Services & Mappers
const textCompressionService = new TextCompressionService();
const bookMapper = new BookMapper();
const chapterMapper = new ChapterMapper();
const noteMapper = new NoteMapper();
const conceptMapper = new ConceptMapper({ textCompressionService });
const edgeMapper = new EdgeMapper();
const chunkMapper = new ChunkMapper();
const userMapper = new UserMapper();
const usageMapper = new UsageMapper();
const studentConceptStateMapper = new StudentConceptStateMapper();
const unitOfWork = new PrismaUnitOfWork();

// 2. Instantiate Repositories (injecting Mappers)
const bookRepository = new PrismaBookRepository({ bookMapper });
const chapterRepository = new PrismaChapterRepository({ chapterMapper });
const noteRepository = new PrismaNoteRepository({ noteMapper });
const conceptRepository = new PrismaConceptRepository({ conceptMapper });
const edgeRepository = new PrismaEdgeRepository({ edgeMapper });
const chunkRepository = new PrismaChunkRepository({ chunkMapper });
const userRepository = new PrismaUserRepository({ userMapper });
const usageRepository = new PrismaUsageRepository({ usageMapper });
const studentConceptStateRepository = new PrismaStudentConceptStateRepository({ studentConceptStateMapper });
const studentQuestionRepository = new PrismaStudentQuestionRepository();
const studentProfileRepository = new PrismaStudentProfileRepository();
const activityEventRepository = new PrismaActivityEventRepository();

// 3. Instantiate Domain Services (injecting Repositories / Mappers / other Services)
const retrievalService = new RetrievalService({ chunkRepository });
const graphValidator = new GraphValidator({ edgeRepository });
const graphTraversal = new GraphTraversal({ conceptRepository, edgeRepository });

const profileCompiler = new ProfileCompiler({
  studentProfileRepository,
  activityEventRepository,
  studentConceptStateRepository,
  studentQuestionRepository,
  conceptRepository,
  graphTraversal
});
const profileRecompiler = new ProfileRecompiler({ profileCompiler });
const activityTracker = new ActivityTracker({ activityEventRepository, profileRecompiler });

const graphService = new GraphService({
  conceptRepository,
  edgeRepository,
  graphValidator
});

const knowledgeService = new KnowledgeService({
  conceptRepository,
  graphTraversal,
  retrievalService,
  profileCompiler
});

// 4. Instantiate Application Services
const knowledgeApplicationService = new KnowledgeApplicationService({
  noteRepository,
  conceptRepository,
  chunkRepository,
  edgeRepository,
  unitOfWork
});

// Export all initialized singletons
export {
  // Infrastructure
  textCompressionService,
  unitOfWork,

  // Repositories
  bookRepository,
  chapterRepository,
  noteRepository,
  conceptRepository,
  edgeRepository,
  chunkRepository,
  userRepository,
  usageRepository,
  studentConceptStateRepository,
  studentQuestionRepository,
  studentProfileRepository,
  activityEventRepository,

  // Services
  retrievalService,
  graphValidator,
  graphTraversal,
  graphService,
  knowledgeService,
  activityTracker,
  profileCompiler,
  profileRecompiler,

  // Application Layer
  knowledgeApplicationService
};
