import re
import json
import uuid
import time
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Request, Depends, HTTPException, status
from pydantic import BaseModel

from app.database import db
from app.auth import get_current_user_id
from app.ai_helper import call_ai

router = APIRouter(tags=["Notes & AI Explanation"])

class SaveNotePayload(BaseModel):
    formulas: Optional[str] = ""
    insights: Optional[str] = ""
    problems: Optional[str] = ""
    drawing: Optional[str] = ""
    concepts: List[Dict[str, Any]]
    book_id: Optional[str] = "ross_probability_statistics"

class ExplainPayload(BaseModel):
    text: str
    conceptId: Optional[str] = None
    mode: Optional[str] = "simple"

class GenerateCardsPayload(BaseModel):
    chapterNum: int
    formulas: Optional[str] = ""
    insights: Optional[str] = ""
    problems: Optional[str] = ""
    book_id: Optional[str] = "ross_probability_statistics"

# --- Helper logic from saveChapterNotesAndConcepts ---
async def save_chapter_notes_and_concepts(user_id: str, book_uuid: str, chapter_num: int, payload: SaveNotePayload):
    # 1. Save note details
    await db.note.upsert(
        where={
            "userId_bookId_chapterNum": {
                "userId": user_id,
                "bookId": book_uuid,
                "chapterNum": chapter_num
            }
        },
        update={
            "formulas": payload.formulas or "",
            "insights": payload.insights or "",
            "problems": payload.problems or "",
            "drawing": payload.drawing or ""
        },
        create={
            "userId": user_id,
            "bookId": book_uuid,
            "chapterNum": chapter_num,
            "formulas": payload.formulas or "",
            "insights": payload.insights or "",
            "problems": payload.problems or "",
            "drawing": payload.drawing or ""
        }
    )

    # 2. Save concepts details (from saveConceptsForChapter in PrismaConceptRepository)
    existing = await db.concept.find_many(
        where={
            "bookId": book_uuid,
            "chapterNum": chapter_num
        }
    )
    existing_ids = {e.id for e in existing}
    
    # Map incoming concepts
    # In Node conceptMapper.toPersistence maps ids using toUUID
    from infrastructure.prisma.utils import toUUID # Wait, we can write our own to_uuid in python!
    import hashlib
    
    def to_uuid(key: str) -> str:
        if not key:
            return None
        uuid_regex = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE)
        if uuid_regex.match(key):
            return key.lower()
        # Compute sha1 hash
        h = hashlib.sha1(key.encode("utf-8")).hexdigest()
        return "-".join([
            h[0:8],
            h[8:12],
            "5" + h[13:16],
            str(hex((int(h[16:18], 16) & 0x3f) | 0x80))[2:4] + h[18:20],
            h[20:32]
        ])

    incoming_records = []
    for c in payload.concepts:
        cid = to_uuid(c.get("id"))
        incoming_records.append({
            "id": cid,
            "sqliteId": c.get("id"),
            "bookId": book_uuid,
            "chapterNum": chapter_num,
            "title": c.get("title") or "",
            "info": c.get("info") or "",
            "keywords": json.dumps(c.get("keywords") or []),
            "parentId": to_uuid(c.get("parentId")) if c.get("parentId") else None,
            "aiExplanation": c.get("aiExplanation") or "",
            "type": c.get("type") or "concept",
            "status": c.get("status") or "PENDING"
        })

    incoming_ids = {r["id"] for r in incoming_records}
    
    # Delete missing concepts
    ids_to_delete = list(existing_ids - incoming_ids)
    if ids_to_delete:
        await db.concept.delete_many(
            where={"id": {"in": ids_to_delete}}
        )
        
    # Upsert incoming records & student concept states
    for idx, record in enumerate(incoming_records):
        dto = payload.concepts[idx]
        res = await db.concept.upsert(
            where={"id": record["id"]},
            update={
                "title": record["title"],
                "info": record["info"],
                "keywords": record["keywords"],
                "parentId": record["parentId"],
                "aiExplanation": record["aiExplanation"],
                "type": record["type"],
                "status": record["status"]
            },
            create=record
        )
        
        # Upsert student concept state to prevent washout
        next_review_val = dto.get("nextReview")
        next_review_bigint = int(next_review_val) if next_review_val is not None else 0
        
        await db.studentconceptstate.upsert(
            where={
                "userId_conceptId": {
                    "userId": user_id,
                    "conceptId": res.id
                }
            },
            update={
                "interval": dto.get("interval") or 0,
                "repetition": dto.get("repetition") or 0,
                "easeFactor": dto.get("easeFactor") if dto.get("easeFactor") is not None else 2.5,
                "nextReview": next_review_bigint,
                "drawing": dto.get("drawing") or "",
                "mastery": dto.get("mastery") or 0.0,
                "slipsCount": dto.get("slipsCount") or 0,
                "guessesCount": dto.get("guessesCount") or 0
            },
            create={
                "userId": user_id,
                "conceptId": res.id,
                "interval": dto.get("interval") or 0,
                "repetition": dto.get("repetition") or 0,
                "easeFactor": dto.get("easeFactor") if dto.get("easeFactor") is not None else 2.5,
                "nextReview": next_review_bigint,
                "drawing": dto.get("drawing") or "",
                "mastery": dto.get("mastery") or 0.0,
                "slipsCount": dto.get("slipsCount") or 0,
                "guessesCount": dto.get("guessesCount") or 0
            }
        )

    # 3. Sync concept links (bi-directional edges from Markdown links [[Concept Title]])
    all_concepts = await db.concept.find_many(where={"bookId": book_uuid})
    title_to_id_map = {c.title.lower().strip(): c.id for c in all_concepts if c.title}
    
    link_regex = re.compile(r"\[\[([^\]|]+)(?:\|[^\]]+)?\]\]")
    
    for c_dto in payload.concepts:
        source_uuid = to_uuid(c_dto.get("id"))
        if not source_uuid:
            continue
            
        # Clean old outgoing connections of relation type 'uses'
        await db.edge.delete_many(
            where={
                "sourceId": source_uuid,
                "relation": "uses"
            }
        )
        
        info_text = c_dto.get("info") or ""
        matches = link_regex.findall(info_text)
        unique_targets = set()
        
        for m in matches:
            target_title = m.strip().lower()
            target_uuid = title_to_id_map.get(target_title)
            if target_uuid and target_uuid != source_uuid:
                unique_targets.add(target_uuid)
                
        # Create edges
        for target_uuid in unique_targets:
            try:
                edge_exist = await db.edge.find_first(
                    where={
                        "bookId": book_uuid,
                        "sourceId": source_uuid,
                        "targetId": target_uuid,
                        "relation": "uses"
                    }
                )
                if not edge_exist:
                    await db.edge.create(
                        data={
                            "bookId": book_uuid,
                            "sourceId": source_uuid,
                            "targetId": target_uuid,
                            "relation": "uses",
                            "status": "APPROVED"
                        }
                    )
            except Exception as edge_err:
                print(f"Failed to auto-link edge: {edge_err}")

# --- Routes ---

@router.get("/api/notes")
async def list_notes(book_id: str = "ross_probability_statistics", include_pending: bool = False, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": book_id,
            "ownerId": user_id
        }
    )
    if not book:
        return {}
        
    notes_rows = await db.note.find_many(where={"userId": user_id, "bookId": book.id})
    concepts_rows = await db.concept.find_many(where={"bookId": book.id}, order={"createdAt": "asc"})
    
    # Get student states
    concept_ids = [c.id for c in concepts_rows]
    states = await db.studentconceptstate.find_many(where={"userId": user_id, "conceptId": {"in": concept_ids}})
    states_map = {s.conceptId: s for s in states}
    
    if not include_pending:
        concepts_rows = [c for c in concepts_rows if c.status == "APPROVED"]
        
    # Group concepts by chapter
    concepts_by_chapter = {}
    for c in concepts_rows:
        ch = c.chapterNum
        if ch not in concepts_by_chapter:
            concepts_by_chapter[ch] = []
            
        state = states_map.get(c.id)
        concepts_by_chapter[ch].append({
            "id": c.sqliteId or c.id,
            "title": c.title,
            "info": c.info,
            "keywords": json.loads(c.keywords) if c.keywords else [],
            "interval": state.interval if state else 0,
            "repetition": state.repetition if state else 0,
            "easeFactor": state.easeFactor if state else 2.5,
            "nextReview": state.nextReview if state else 0,
            "drawing": state.drawing if state else "",
            "mastery": state.mastery if state else 0.0,
            "parentId": c.parentId,
            "aiExplanation": c.aiExplanation or "",
            "chapterNum": c.chapterNum
        })
        
    notes_store = {}
    
    # 1. Initialize from Chapters TOC
    chapters = await db.chapter.find_many(where={"bookId": book.id}, order={"num": "asc"})
    for ch in chapters:
        notes_store[ch.num] = {
            "formulas": "",
            "insights": "",
            "problems": "",
            "drawing": "",
            "concepts": concepts_by_chapter.get(ch.num, [])
        }
        
    # 2. Populate from database Note rows
    for n in notes_rows:
        ch = n.chapterNum
        if ch not in notes_store:
            notes_store[ch] = {
                "formulas": "",
                "insights": "",
                "problems": "",
                "drawing": "",
                "concepts": concepts_by_chapter.get(ch, [])
            }
        notes_store[ch]["formulas"] = n.formulas or ""
        notes_store[ch]["insights"] = n.insights or ""
        notes_store[ch]["problems"] = n.problems or ""
        notes_store[ch]["drawing"] = n.drawing or ""
        
    # 3. Add any missing chapters with concepts
    for ch in concepts_by_chapter.keys():
        if ch not in notes_store:
            notes_store[ch] = {
                "formulas": "",
                "insights": "",
                "problems": "",
                "drawing": "",
                "concepts": concepts_by_chapter[ch]
            }
            
    return notes_store

@router.post("/api/notes/{chapter_num}")
async def save_notes(chapter_num: int, payload: SaveNotePayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book workspace not found")
        
    await save_chapter_notes_and_concepts(user_id, book.id, chapter_num, payload)
    return {"success": True}

@router.post("/api/ai/explain")
async def explain_concept(payload: ExplainPayload, user_id: str = Depends(get_current_user_id)):
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=400, detail="Text content is required")
        
    # Check cache first
    if payload.conceptId:
        concept = await db.concept.find_first(
            where={
                "OR": [
                    {"id": payload.conceptId if len(payload.conceptId) == 36 else "00000000-0000-0000-0000-000000000000"},
                    {"sqliteId": payload.conceptId}
                ]
            }
        )
        if concept and concept.aiExplanation:
            return {"explanation": concept.aiExplanation}
            
    prompt = f"""You are an expert statistics and probability professor. 
Explain the following concept or mathematical formula in detail:
"{payload.text}"

Mode: { 'Explain with simple analogies, intuitive descriptions, and real-world examples.' if payload.mode == 'simple' else 'Provide a rigorous mathematical derivation, proof steps, formal theorem definitions, and properties.'}

Make sure to format all equations in LaTeX using $$ for block equations and $ for inline equations. Maintain a premium, educational, and clean tone."""

    try:
        explanation = await call_ai(prompt, gemini_model="gemini-2.5-flash", max_tokens=2048)
        
        # Cache explanation
        if payload.conceptId:
            concept = await db.concept.find_first(
                where={
                    "OR": [
                        {"id": payload.conceptId if len(payload.conceptId) == 36 else "00000000-0000-0000-0000-000000000000"},
                        {"sqliteId": payload.conceptId}
                    ]
                }
            )
            if concept:
                await db.concept.update(
                    where={"id": concept.id},
                    data={"aiExplanation": explanation}
                )
                
        return {"explanation": explanation}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/api/ai/generate-flashcards")
async def generate_flashcards(payload: GenerateCardsPayload, user_id: str = Depends(get_current_user_id)):
    prompt = f"""You are a cognitive science expert who specializes in active recall and spaced repetition flashcard design.
Analyze the following notes written for a chapter in a textbook:
Formulas:
"{payload.formulas}"
Insights:
"{payload.insights}"
Problems:
"{payload.problems}"

Generate a list of 3 to 6 high-quality flashcards (Question & Answer pairs) covering the most important formulas, rules, and proofs mentioned in these notes.
Your response MUST be in raw JSON format matching this schema:
[
  {{
    "title": "Question/Formula definition prompt?",
    "info": "Detailed answer explaining the concept, proof, or variables in the equation.",
    "keywords": ["keyword1", "keyword2"]
  }}
]
Do not wrap the JSON in markdown code blocks or add any other text outside the JSON. Return only the raw JSON."""

    try:
        raw_text = await call_ai(prompt, gemini_model="gemini-2.5-flash", max_tokens=2048)
        
        cleaned_text = raw_text.strip()
        if cleaned_text.startswith("```"):
            cleaned_text = re.sub(r"^```json\s*", "", cleaned_text, flags=re.IGNORECASE)
            cleaned_text = re.sub(r"^```\s*", "", cleaned_text)
            cleaned_text = re.sub(r"```$", "", cleaned_text).strip()
            
        cards = json.loads(cleaned_text)
        
        # Save generated cards to database for this chapter
        book = await db.book.find_first(
            where={
                "slug": payload.book_id,
                "ownerId": user_id
            }
        )
        if not book:
            raise HTTPException(status_code=404, detail="Book not found")
            
        new_cards_added = []
        import random
        for card in cards:
            card_id = f"ai_card_{int(time.time() * 1000)}_{str(random.randint(100000, 999999))}"
            card_uuid = str(uuid.uuid4())
            
            await db.concept.create(
                data={
                    "id": card_uuid,
                    "sqliteId": card_id,
                    "bookId": book.id,
                    "chapterNum": payload.chapterNum,
                    "title": card.get("title") or "",
                    "info": card.get("info") or "",
                    "keywords": json.dumps(card.get("keywords") or []),
                    "status": "PENDING" # Needs review/publish
                }
            )
            
            new_cards_added.append({
                "id": card_id,
                "chapterNum": payload.chapterNum,
                "title": card.get("title"),
                "info": card.get("info"),
                "keywords": card.get("keywords") or [],
                "interval": 0,
                "repetition": 0,
                "easeFactor": 2.5,
                "nextReview": 0
            })
            
        return {"success": True, "cards": new_cards_added}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate flashcards: {e}")
