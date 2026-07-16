import re
import json
import time
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Request, Depends, HTTPException, status
from pydantic import BaseModel

from app.database import db
from app.auth import get_current_user_id
from app.ai_helper import call_ai

router = APIRouter(tags=["AI Services & Coaching"])

class IngestChapterPayload(BaseModel):
    text: str
    book_id: str
    chapter_num: int

class QueryKnowledgePayload(BaseModel):
    query: str
    book_id: str
    chapter_num: Optional[int] = None

# --- Helper logic for Graph DFS Traversal ---
async def get_prerequisites_recursive(user_id: str, concept_uuid: str, visited=None) -> list:
    if visited is None:
        visited = set()
        
    if concept_uuid in visited:
        return []
    visited.add(concept_uuid)
    
    edges = await db.edge.find_many(
        where={
            "sourceId": concept_uuid,
            "relation": {"in": ["depends_on", "uses", "extends", "belongs_to"]}
        },
        include={"target": True}
    )
    
    results = []
    for e in edges:
        target_concept = e.target
        if target_concept:
            # Check student state
            state = await db.studentconceptstate.find_unique(
                where={
                    "userId_conceptId": {
                        "userId": user_id,
                        "conceptId": target_concept.id
                    }
                }
            )
            # Add this target concept with state to results
            results.append({
                "id": target_concept.sqliteId or target_concept.id,
                "title": target_concept.title,
                "info": target_concept.info,
                "chapter_num": target_concept.chapterNum,
                "type": target_concept.type,
                "mastery": state.mastery if state else 0.0,
                "repetition": state.repetition if state else 0,
                "nextReview": state.nextReview if state else 0
            })
            
            # Recurse
            sub_results = await get_prerequisites_recursive(user_id, target_concept.id, visited)
            results.extend(sub_results)
            
    return results

# Helper to rank and deduplicate
def rank_and_deduplicate(graph_nodes: list, search_chunks: list, max_chunks: int = 5) -> dict:
    seen_ids = set()
    seen_titles = set()
    result_graph = []
    result_search = []
    
    for node in graph_nodes:
        seen_ids.add(node["id"])
        if node["title"]:
            seen_titles.add(node["title"].lower().strip())
        result_graph.append(node)
        
    for chunk in search_chunks:
        cid = chunk.get("id")
        title = chunk.get("title") or ""
        
        if cid in seen_ids or (title and title.lower().strip() in seen_titles):
            continue
            
        seen_ids.add(cid)
        if title:
            seen_titles.add(title.lower().strip())
        result_search.append(chunk)
        
    return {
        "graphNodes": result_graph,
        "searchChunks": result_search[:max_chunks]
    }

# Helper to build context
def build_context(graph_nodes: list, search_chunks: list) -> dict:
    graph_context = ""
    now = int(time.time() * 1000)
    if graph_nodes:
        graph_context = "\n\n".join(
            f"[Concept Node {idx+1}] (Title: {n['title']}, Type: {n['type'] or 'concept'}, Chapter: {n['chapter_num']}, Student Mastery: {round(n['mastery']*100)}% [Status: {'Due for Review' if (n['nextReview'] > 0 and n['nextReview'] <= now) else ('Mastered' if n['mastery'] >= 0.8 else 'Learning')}]):\n{n['info']}"
            for idx, n in enumerate(graph_nodes)
        )
        
    search_context = ""
    if search_chunks:
        search_context = "\n\n".join(
            f"[Search Chunk {idx+1}] (Title: {c.get('title', 'Untitled')}, Chapter: {c.get('chapter_num', 'General')}):\n{c.get('content') or c.get('info') or ''}"
            for idx, c in enumerate(search_chunks)
        )
        
    traversal_path = " ➔ ".join(n["title"] for n in graph_nodes)
    return {
        "graphContext": graph_context,
        "searchContext": search_context,
        "traversalPath": traversal_path
    }

# --- Routes ---

@router.get("/api/student/analytics")
async def get_student_analytics(book_id: str = "ross_probability_statistics", user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": book_id,
            "ownerId": user_id
        }
    )
    if not book:
        return {}
        
    concepts = await db.concept.find_many(where={"bookId": book.id})
    concept_ids = [c.id for c in concepts]
    
    states = await db.studentconceptstate.find_many(where={"userId": user_id, "conceptId": {"in": concept_ids}})
    states_map = {s.conceptId: s for s in states}
    
    now = int(time.time() * 1000)
    analytics_by_chapter = {}
    total_cards = 0
    mastered_count = 0
    queue_size = 0
    
    for c in concepts:
        ch = c.chapterNum or 1
        if ch not in analytics_by_chapter:
            analytics_by_chapter[ch] = {
                "chapterNum": ch,
                "totalCards": 0,
                "masteredCards": 0,
                "reviewQueueCount": 0,
                "sumMastery": 0.0,
                "avgMastery": 0.0
            }
            
        state = states_map.get(c.id)
        mastery = state.mastery if state else 0.0
        next_review = state.nextReview if state else 0
        
        analytics_by_chapter[ch]["totalCards"] += 1
        total_cards += 1
        analytics_by_chapter[ch]["sumMastery"] += mastery
        
        if mastery >= 0.8:
            analytics_by_chapter[ch]["masteredCards"] += 1
            mastered_count += 1
            
        is_due = next_review > 0 and next_review <= now
        if is_due:
            analytics_by_chapter[ch]["reviewQueueCount"] += 1
            queue_size += 1
            
    chapters_list = []
    for ch_val in analytics_by_chapter.values():
        ch_val["avgMastery"] = round(ch_val["sumMastery"] / ch_val["totalCards"], 2) if ch_val["totalCards"] > 0 else 0.0
        del ch_val["sumMastery"]
        chapters_list.append(ch_val)
        
    return {
        "book_id": book_id,
        "totalCards": total_cards,
        "masteredCount": mastered_count,
        "masteryRate": round(mastered_count / total_cards, 2) if total_cards > 0 else 0.0,
        "reviewQueueSize": queue_size,
        "chapters": chapters_list
    }

@router.get("/api/student/coaching-insight")
async def get_coaching_insights(book_id: str = "ross_probability_statistics", user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
        
    user = await db.user.find_unique(where={"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    concepts = await db.concept.find_many(where={"bookId": book.id})
    concept_ids = [c.id for c in concepts]
    
    states = await db.studentconceptstate.find_many(where={"userId": user_id, "conceptId": {"in": concept_ids}})
    
    total_reviews = 0
    total_slips = 0
    total_guesses = 0
    sum_mastery = 0.0
    
    for s in states:
        total_slips += s.slipsCount or 0
        total_guesses += s.guessesCount or 0
        total_reviews += s.repetition or 0
        sum_mastery += s.mastery or 0.0
        
    avg_mastery = sum_mastery / len(states) if states else 0.0
    
    # Retrieve Bloom stats for user questions
    question_stats = await db.studentquestion.group_by(
        by=["category"],
        where={"userId": user_id, "bookId": book.id},
        _count={"category": True},
        _avg={"complexity": True}
    )
    
    bloom_summary = "\n".join(
        f"* {s['category']}: {s['_count']['category']} question(s) (Avg complexity: {round(s['_avg']['complexity'] or 0.0, 2)})"
        for s in question_stats
    ) if question_stats else "* No questions logged yet."
    
    coaching_prompt = f"""
You are an academic coach and study mentor. Write a motivating coaching briefing for the student based on their verified study facts:

## Student Profile
- Name: {user.name or 'Student'}
- Learning Style Tag: {user.learningStyleTag or 'Concept Explorer'}
- Mastery Velocity (Relative progress trend): {user.masteryVelocity:.4f}

## Active Recall Stats
- Concepts Reviewed: {len(states)}
- Total Active Recall Repetitions: {total_reviews}
- Average Concept Mastery: {avg_mastery * 100:.1f}%
- Total Careless Slips (High mastery but incorrect recall): {total_slips}
- Total Lucky Guesses (Low mastery but correct recall): {total_guesses}

## Cognitive Question Classification (Bloom's Taxonomy Distribution)
{bloom_summary}

---
Task:
Provide 2-3 short, highly actionable paragraphs of mentor-style narrative coaching.
- Ground your analysis in Bloom's Taxonomy levels of their questions.
- Discuss their relative mastery velocity and slip/guess patterns.
- Keep it highly professional, premium, encouraging, and clear. Avoid listing raw numbers directly in text unless explaining the trend. Use standard markdown.
"""

    insight = "Ask some questions to the AI Tutor or review your concepts first to receive personalized coaching insights."
    try:
        if states or question_stats:
            insight = await call_ai(coaching_prompt, gemini_model="gemini-2.5-flash", max_tokens=1024)
    except Exception as e:
        print(f"Failed to generate coaching insights: {e}")
        insight = "Coaching insight compilation failed due to LLM provider load limit. Please try again shortly."
        
    return {
        "insight": insight,
        "stats": {
            "totalSlips": total_slips,
            "totalGuesses": total_guesses,
            "masteryVelocity": user.masteryVelocity,
            "learningStyleTag": user.learningStyleTag
        }
    }

@router.post("/api/ai/ingest-chapter")
async def ingest_chapter(payload: IngestChapterPayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
        
    # 1. Run LangGraph split pipeline
    from scripts.ingest import run_state_graph
    try:
        result = run_state_graph(payload.text, book.id, payload.chapter_num)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {e}")
        
    if not result.get("success"):
        raise HTTPException(status_code=500, detail=f"Ingestion split failed: {result.get('errors')}")
        
    # 2. Persist chapter payload in Postgres
    chapter_payload = result["payload"]
    
    # Upsert Notes text
    notes_data = chapter_payload.get("notes") or {}
    await db.note.upsert(
        where={
            "userId_bookId_chapterNum": {
                "userId": user_id,
                "bookId": book.id,
                "chapterNum": payload.chapter_num
            }
        },
        update={
            "formulas": notes_data.get("formulas") or "",
            "problems": notes_data.get("problems") or "",
            "insights": ""
        },
        create={
            "userId": user_id,
            "bookId": book.id,
            "chapterNum": payload.chapter_num,
            "formulas": notes_data.get("formulas") or "",
            "problems": notes_data.get("problems") or "",
            "insights": ""
        }
    )
    
    # Clear out old chunks
    await db.chunk.delete_many(where={"bookId": book.id, "chapterNum": payload.chapter_num})
    
    # Save new chunks
    chunks = chapter_payload.get("chunks") or []
    for chunk in chunks:
        await db.chunk.create(
            data={
                "id": chunk["id"],
                "bookId": book.id,
                "chapterNum": payload.chapter_num,
                "chunkType": chunk["chunk_type"],
                "content": chunk["content"],
                "tags": json.dumps(chunk.get("tags") or [])
            }
        )
        
    # Save Concepts (uses save_chapter_notes_and_concepts concept persistence steps)
    from app.routes.notes import save_chapter_notes_and_concepts, SaveNotePayload
    concepts_payload = SaveNotePayload(
        formulas=notes_data.get("formulas") or "",
        problems=notes_data.get("problems") or "",
        concepts=chapter_payload.get("concepts") or []
    )
    await save_chapter_notes_and_concepts(user_id, book.id, payload.chapter_num, concepts_payload)
    
    # Save new dependency Edges
    edges = chapter_payload.get("edges") or []
    for edge in edges:
        try:
            # We map source and target IDs
            source_concept = await db.concept.find_first(where={"sqliteId": edge["source_id"]})
            target_concept = await db.concept.find_first(where={"sqliteId": edge["target_id"]})
            if source_concept and target_concept:
                await db.edge.create(
                    data={
                        "bookId": book.id,
                        "sourceId": source_concept.id,
                        "targetId": target_concept.id,
                        "relation": edge["relation"],
                        "status": "PENDING"
                    }
                )
        except Exception as edge_err:
            print(f"Skipped adding ingested edge: {edge_err}")
            
    # 3. Dynamically index new chunks into ChromaDB vector store
    try:
        from scripts.retrieve import get_vector_store
        vector_store = get_vector_store()
        
        texts = [ch["content"] for ch in chunks]
        metadatas = [{
            "id": ch["id"],
            "book_id": book.id,
            "chapter_num": payload.chapter_num,
            "chunk_type": ch["chunk_type"],
            "tags": json.dumps(ch.get("tags") or [])
        } for ch in chunks]
        ids = [ch["id"] for ch in chunks]
        
        if texts:
            vector_store.add_texts(texts=texts, metadatas=metadatas, ids=ids)
            print(f"Indexed {len(texts)} chunks into ChromaDB vector store.")
    except Exception as index_err:
        print(f"ChromaDB indexing failed during ingestion: {index_err}")
        
    return {"success": True, "message": f"Successfully ingested chapter {payload.chapter_num}!", "chunksCount": result["chunks_count"]}

@router.post("/api/ai/query-knowledge-engine")
async def query_knowledge_engine(payload: QueryKnowledgePayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book workspace not found.")
        
    # --- Strategy A: Deterministic SQL Formula Lookup ---
    try:
        query_words = [w.strip().lower() for w in re.findall(r"\w+", payload.query) if len(w) > 3]
        if query_words:
            # Check for chunks of type 'formula' that match query terms
            # We fetch all formula chunks in book and check containment
            formula_chunks = await db.chunk.find_many(
                where={
                    "bookId": book.id,
                    "chunkType": "formula"
                }
            )
            matched_formulas = []
            for f in formula_chunks:
                content_lower = f.content.lower()
                if any(qw in content_lower for qw in query_words):
                    matched_formulas.append(f)
                    
            if matched_formulas:
                print("🔮 Strategy A Triggered: Deterministic SQL Formula Lookup")
                return {
                    "answer": f"Here is the relevant formula found in the database:\n\n### {matched_formulas[0].content[:30]}...\n{matched_formulas[0].content}\n\n*(Retrieved directly from database index via deterministic SQL lookup)*",
                    "strategyUsed": "Deterministic SQL Lookup",
                    "chunksRetrieved": [{"id": f.id, "content": f.content} for f in matched_formulas],
                    "traversalPath": None
                }
    except Exception as formula_err:
        print(f"Strategy A (Formula lookup) failed: {formula_err}")

    # --- Strategy B: Knowledge Graph & Semantic Search ---
    print("🔮 Strategy B Triggered: Knowledge Graph + Semantic Synthesis")
    matched_concepts = []
    try:
        all_concepts = await db.concept.find_many(where={"bookId": book.id})
        
        stop_words = {"what", "is", "define", "definition", "state", "the", "of", "a", "an", "and", "or", "in", "on", "for", "to", "with", "by", "at", "from", "about", "how", "you", "calculate", "relationship", "between"}
        def get_non_stop_words(text: str):
            words = re.findall(r"\w+", text.lower())
            return [w for w in words if len(w) > 2 and w not in stop_words]
            
        query_terms = get_non_stop_words(payload.query)
        for c in all_concepts:
            if c.title:
                title_terms = get_non_stop_words(c.title)
                if any(qt in title_terms for qt in query_terms):
                    matched_concepts.append(c)
    except Exception as graph_err:
        print(f"Failed to scan concepts for node matching: {graph_err}")
        
    # DFS Prerequisite Traversal
    all_prereqs = []
    seen_ids = set()
    for mc in matched_concepts:
        try:
            prereqs = await get_prerequisites_recursive(user_id, mc.id)
            for p in prereqs:
                if p["id"] not in seen_ids:
                    seen_ids.add(p["id"])
                    all_prereqs.append(p)
        except Exception as traversal_err:
            print(f"Prerequisite traversal failed for concept {mc.title}: {traversal_err}")
            
    # Retrieve semantic chunks from vector database
    search_chunks = []
    try:
        from scripts.retrieve import retrieve_chunks
        # Retrieve chunks using the Python vector search
        ch_num = payload.chapter_num
        retrieved = retrieve_chunks(payload.query, book.id, ch_num)
        
        for ch in retrieved:
            meta = ch.get("metadata") or {}
            search_chunks.append({
                "id": ch.get("id"),
                "content": ch.get("content"),
                "title": meta.get("title") or "Untitled",
                "chapter_num": meta.get("chapter_num")
            })
    except Exception as retrieve_err:
        print(f"Retrieval search failed: {retrieve_err}")
        
    # Deduplicate and Rank
    ranked = rank_and_deduplicate(all_prereqs, search_chunks)
    
    # Build Context
    context_data = build_context(ranked["graphNodes"], ranked["searchChunks"])
    
    # Build Prompt
    from knowledge_engine.services.PromptBuilder import PromptBuilder # Import original prompt helper
    # In python, we can define it directly:
    context_section = ""
    if context_data["graphContext"]:
        context_section += f"\nFOUNDATIONAL KNOWLEDGE GRAPH PATH (in prerequisite order):\nThese concepts build on top of each other. Walk through the explanation following this conceptual path: \"{context_data['traversalPath']}\".\n---\n{context_data['graphContext']}\n---\n"
        
    if context_data["searchContext"]:
        context_section += f"\nADDITIONAL SEARCH DETAILS:\nUse these chunks for specific definitions, formulas, or practice problem examples:\n---\n{context_data['searchContext']}\n---\n"
        
    if not context_data["graphContext"] and not context_data["searchContext"]:
        context_section += "\n*(Note: No notes or chunks for this chapter/book are ingested in the database yet. Answer using general statistics and probability knowledge.)*\n"
        
    prompt = f"""You are a professional textbook teaching assistant.
Answer the following user question:
"{payload.query}"

{context_section}

Guidelines:
1. Provide a clear, comprehensive answer using the context.
2. If a foundational knowledge path is provided, explain the concepts in that logical order. Explain the prerequisite concepts first before moving to more advanced concepts.
3. Format all equations/math using LaTeX ($ for inline, $$ for block formulas).
4. Maintain a premium, academic, and direct tone.
5. ADAPT TO STUDENT MASTERY: For each concept node in the FOUNDATIONAL KNOWLEDGE GRAPH PATH, note the "Student Mastery" percentage:
   - If mastery is high (>= 80%), treat it as mastered. Do not explain basic definitions of it in depth; reference it briefly and focus on the next concept.
   - If mastery is low (< 80%), explain it thoroughly using intuitive descriptions and step-by-step examples.
   - If a prerequisite concept on the path has very low mastery (< 50%), dedicate extra care to it.
   - If the student's question assumes knowledge of a prerequisite that they have not mastered, gently remind them of this diagnostic insight (e.g., "Note: We'll start with [Prerequisite] since your mastery is currently 20%...")."""

    # Call LLM
    try:
        answer = await call_ai(prompt, gemini_model="gemini-2.5-flash", max_tokens=2048)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM query failed: {e}")
        
    # Dynamic Bloom's Taxonomy Classification
    category = "Understand"
    complexity = 2.0
    
    classify_prompt = f"""You are an educational AI assistant. Analyze the following question asked by a student in a textbook learning workspace:
"{payload.query}"

Classify this question into exactly one of the six levels of Bloom's Taxonomy:
- Remember (Recalls facts, equations, terms directly)
- Understand (Explains concepts, interprets distributions)
- Apply (Uses formula to solve numeric problems or calculate values)
- Analyze (Compares concepts, critiques proofs, breaks down systems)
- Evaluate (Justifies decision, checks correctness of another claim)
- Create (Generates proof, design, or structures new context)

Also estimate the cognitive complexity level as a float between 1.0 (simplest Remember) and 6.0 (highest Create).

Respond ONLY with a valid JSON block containing:
{{
  "category": "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create",
  "complexity": 2.5
}}"""

    try:
        raw_classify = await call_ai(classify_prompt, gemini_model="gemini-2.5-flash-lite", max_tokens=128)
        cleaned = raw_classify.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```json\s*", "", cleaned, flags=re.IGNORECASE)
            cleaned = re.sub(r"^```\s*", "", cleaned)
            cleaned = re.sub(r"```$", "", cleaned).strip()
            
        parsed = json.loads(cleaned)
        if parsed.get("category") in ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create']:
            category = parsed["category"]
        if isinstance(parsed.get("complexity"), (int, float)):
            complexity = float(parsed["complexity"])
    except Exception as classify_err:
        print(f"Failed to dynamically classify Bloom level: {classify_err}")
        
    # Log question to DB
    try:
        await db.studentquestion.create(
            data={
                "userId": user_id,
                "bookId": book.id,
                "chapterNum": payload.chapter_num or 1,
                "question": payload.query,
                "answer": answer,
                "category": category,
                "complexity": complexity
            }
        )
        
        # Recompute dynamic learningStyleTag
        user_stats = await db.studentquestion.group_by(
            by=["category"],
            where={"userId": user_id, "bookId": book.id},
            _count={"category": True}
        )
        if user_stats:
            max_count = -1
            primary_cat = "Understand"
            for stat in user_stats:
                cnt = stat["_count"]["category"]
                if cnt > max_count:
                    max_count = cnt
                    primary_cat = stat["category"]
                    
            tag_map = {
                'Remember': 'Fact Memorizer',
                'Understand': 'Concept Explorer',
                'Apply': 'Problem Solver',
                'Analyze': 'Analytical Thinker',
                'Evaluate': 'Critical Evaluator',
                'Create': 'Creative Designer'
            }
            learning_style_tag = tag_map.get(primary_cat, 'Concept Explorer')
            await db.user.update(
                where={"id": user_id},
                data={"learningStyleTag": learning_style_tag}
            )
    except Exception as log_err:
        print(f"Failed to log question or update learningStyleTag: {log_err}")
        
    return {
        "answer": answer,
        "strategyUsed": "Knowledge Graph + Semantic Synthesis",
        "chunksRetrieved": ranked["searchChunks"],
        "traversalPath": context_data["traversalPath"],
        "classification": {
            "category": category,
            "complexity": complexity
        }
    }
