import { RankingService } from './RankingService.js';
import { ContextBuilder } from './ContextBuilder.js';
import { PromptBuilder } from './PromptBuilder.js';
import { LLMProvider } from '../providers/LLMProvider.js';

export class KnowledgeService {
  constructor({ conceptRepository, graphTraversal, retrievalService, profileCompiler = null }) {
    this.conceptRepository = conceptRepository;
    this.graphTraversal = graphTraversal;
    this.retrievalService = retrievalService;
    this.profileCompiler = profileCompiler;
  }

  /**
   * Main query pipeline combining:
   * 1. Deterministic SQL Formula Lookup
   * 2. Semantic matching to Graph Nodes & DFS Prerequisite Traversal
   * 3. BM25 search chunk retrieval
   * 4. Context assembly and LLM execution
   */
  async query(userId, queryStr, book_id, chapter_num = null) {
    if (!queryStr || !book_id) {
      throw new Error('Query and Book ID are required.');
    }

    // --- Step 1: Deterministic SQL Formula Lookup ---
    try {
      const formulaResult = await this.retrievalService.lookupFormula(queryStr, book_id, chapter_num);
      if (formulaResult && formulaResult.length > 0) {
        console.log(`🔮 Strategy A Triggered: Deterministic SQL Formula Lookup`);
        return {
          answer: `Here is the relevant formula found in the database:\n\n### ${formulaResult[0].title || 'Formula'}\n${formulaResult[0].content}\n\n*(Retrieved directly from database index via deterministic SQL lookup)*`,
          strategyUsed: 'Deterministic SQL Lookup',
          chunksRetrieved: formulaResult,
          traversalPath: null
        };
      }
    } catch (err) {
      console.warn('Strategy A (Formula lookup) skipped or failed:', err.message);
    }

    // --- Step 2: Semantic Concept Node Mapping ---
    console.log(`🔮 Strategy B Triggered: Knowledge Graph + Semantic Synthesis`);
    let matchedConcepts = [];
    try {
      const allConcepts = await this.conceptRepository.getConceptsByBook(userId, book_id);
      
      const stopWords = new Set(['what', 'is', 'define', 'definition', 'state', 'the', 'of', 'a', 'an', 'and', 'or', 'in', 'on', 'for', 'to', 'with', 'by', 'at', 'from', 'about', 'how', 'you', 'calculate', 'relationship', 'between']);
      const getNonStopWords = (text) => {
        return text.toLowerCase()
          .replace(/[^\w\s]/g, '')
          .split(/\s+/)
          .filter(w => w.length > 2 && !stopWords.has(w));
      };
      
      const queryWords = getNonStopWords(queryStr);
      
      allConcepts.forEach(c => {
        if (c.title) {
          const titleWords = getNonStopWords(c.title);
          const hasOverlap = titleWords.some(w => queryWords.includes(w));
          if (hasOverlap) {
            matchedConcepts.push(c);
          }
        }
      });
      console.log(`Matched concept nodes:`, matchedConcepts.map(c => c.title));
    } catch (err) {
      console.warn('Failed to scan concept nodes matching query keywords:', err.message);
    }

    // --- Step 3: DFS Prerequisite Traversal ---
    const allPrereqs = [];
    const seenIds = new Set();
    
    for (const mc of matchedConcepts) {
      try {
        const prereqs = await this.graphTraversal.getPrerequisites(userId, mc.id);
        for (const p of prereqs) {
          if (!seenIds.has(p.id)) {
            seenIds.add(p.id);
            allPrereqs.push(p);
          }
        }
      } catch (err) {
        console.warn(`Failed to traverse graph prerequisites for node ${mc.id}:`, err.message);
      }
    }

    // --- Step 4: Semantic search chunk retrieval ---
    let searchChunks = [];
    try {
      searchChunks = await this.retrievalService.retrieveSemanticChunks(queryStr, book_id, chapter_num);
    } catch (err) {
      console.warn('FastAPI semantic search chunk retrieval failed:', err.message);
    }

    // --- Step 5: Deduplicate and Rank ---
    const { graphNodes, searchChunks: rankedChunks } = RankingService.rankAndDeduplicate(allPrereqs, searchChunks);

    // --- Step 6: Context & Prompt Assembly ---
    const { graphContext, searchContext, traversalPath } = ContextBuilder.buildContext(graphNodes, rankedChunks);
    const studentProfile = this.profileCompiler ? await this.profileCompiler.getCompiledProfile(userId, book_id) : '';
    const prompt = PromptBuilder.buildPrompt(queryStr, graphContext, searchContext, traversalPath, studentProfile);

    // --- Step 7: LLM Call ---
    let answer = '';
    try {
      answer = await LLMProvider.generateCompletion(prompt);
    } catch (err) {
      console.error('LLM generation failed:', err.message);
      throw new Error(`Failed to generate explanation. Both Gemini and Groq are unavailable: ${err.message}`);
    }

    return {
      answer,
      strategyUsed: graphNodes.length > 0 ? 'Knowledge Graph Path + RAG' : 'BM25 + Semantic Synthesis',
      chunksRetrieved: [...graphNodes, ...rankedChunks],
      traversalPath: traversalPath || null
    };
  }
}
export default KnowledgeService;
