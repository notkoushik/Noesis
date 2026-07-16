import math
import json
import time
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Request, Depends, HTTPException, status
from pydantic import BaseModel

from app.database import db
from app.auth import get_current_user_id

router = APIRouter(tags=["Concepts & Graph"])

async def resolve_book_uuid(book_id: str, user_id: str) -> Optional[str]:
    book = await db.book.find_first(
        where={
            "OR": [
                {"id": book_id if len(book_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"slug": book_id}
            ],
            "ownerId": user_id
        }
    )
    if book:
        return book.id
    book = await db.book.find_first(
        where={
            "OR": [
                {"id": book_id if len(book_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"slug": book_id}
            ]
        }
    )
    return book.id if book else None

class ConceptUpdatePayload(BaseModel):
    id: Optional[str] = None
    title: str
    info: str
    parentId: Optional[str] = None
    bookId: str
    chapterNum: int
    type: Optional[str] = "concept"
    keywords: Optional[List[str]] = None

class ApproveConceptPayload(BaseModel):
    concept_id: str

class EdgeCreatePayload(BaseModel):
    book_id: str
    source_id: str
    target_id: str
    relation: str
    status: Optional[str] = "PENDING"

class EdgeDeletePayload(BaseModel):
    book_id: str
    source_id: str
    target_id: str
    relation: str

class PublishPayload(BaseModel):
    book_id: str
    chapter_num: int

class ReviewPayload(BaseModel):
    rating: int # 1 = Hard, 2 = Good, 3 = Easy

class EvaluatePayload(BaseModel):
    userAnswer: str

# Helper SM-2 calculator
def calculate_mastery(repetition: int, ease_factor: float) -> float:
    if repetition == 0:
        return 0.0
    base_mastery = 0.3 + 0.2 * (repetition - 1)
    ease_modifier = (ease_factor - 2.5) * 0.1
    return max(0.1, min(1.0, base_mastery + ease_modifier))

async def update_spaced_repetition_state(user_id: str, concept_id: str, rating: int) -> dict:
    # concept_id is UUID here
    student_state = await db.studentconceptstate.find_unique(
        where={
            "userId_conceptId": {
                "userId": user_id,
                "conceptId": concept_id
            }
        }
    )
    
    old_mastery = student_state.mastery if student_state else 0.0
    slips_count = student_state.slipsCount if student_state else 0
    guesses_count = student_state.guessesCount if student_state else 0
    
    if rating == 1 and old_mastery >= 0.7:
        slips_count += 1
    elif rating == 3 and old_mastery < 0.3:
        guesses_count += 1
        
    interval = student_state.interval if student_state else 0
    repetition = student_state.repetition if student_state else 0
    ease_factor = student_state.easeFactor if student_state else 2.5
    
    if rating == 1:
        repetition = 0
        interval = 1
        ease_factor = max(1.3, ease_factor - 0.2)
    elif rating == 2:
        repetition += 1
        if repetition == 1:
            interval = 1
        elif repetition == 2:
            interval = 6
        else:
            interval = math.ceil(interval * ease_factor)
    else:
        repetition += 1
        if repetition == 1:
            interval = 3
        elif repetition == 2:
            interval = 8
        else:
            interval = math.ceil(interval * ease_factor * 1.2)
        ease_factor = min(3.0, ease_factor + 0.15)
        
    next_review = int((time.time() + interval * 24 * 60 * 60) * 1000)
    new_mastery = calculate_mastery(repetition, ease_factor)
    delta = new_mastery - old_mastery
    
    # Save the updated student state
    if student_state:
        updated_state = await db.studentconceptstate.update(
            where={"id": student_state.id},
            data={
                "interval": interval,
                "repetition": repetition,
                "easeFactor": ease_factor,
                "nextReview": next_review,
                "mastery": new_mastery,
                "slipsCount": slips_count,
                "guessesCount": guesses_count
            }
        )
    else:
        updated_state = await db.studentconceptstate.create(
            data={
                "userId": user_id,
                "conceptId": concept_id,
                "interval": interval,
                "repetition": repetition,
                "easeFactor": ease_factor,
                "nextReview": next_review,
                "mastery": new_mastery,
                "slipsCount": slips_count,
                "guessesCount": guesses_count
            }
        )
        
    # Update user masteryVelocity
    user = await db.user.find_unique(where={"id": user_id})
    if user:
        next_velocity = round(user.masteryVelocity * 0.9 + delta * 0.1, 4)
        await db.user.update(
            where={"id": user_id},
            data={"masteryVelocity": next_velocity}
        )
        
    return {
        "interval": interval,
        "repetition": repetition,
        "easeFactor": ease_factor,
        "nextReview": next_review,
        "mastery": new_mastery,
        "slipsCount": slips_count,
        "guessesCount": guesses_count
    }

# --- Endpoints ---

@router.get("/api/tutor/concepts")
async def list_tutor_concepts(book_id: str, chapter_num: Optional[int] = None, status: Optional[str] = None, user_id: str = Depends(get_current_user_id)):
    book_uuid = await resolve_book_uuid(book_id, user_id)
    if not book_uuid:
        return {"success": False, "error": "Book workspace not found", "concepts": []}
        
    where_clause = {"bookId": book_uuid}
    if chapter_num is not None:
        where_clause["chapterNum"] = chapter_num
    if status is not None:
        where_clause["status"] = status
        
    concepts = await db.concept.find_many(where=where_clause, order={"createdAt": "asc"})
    
    # Get student states
    concept_ids = [c.id for c in concepts]
    states = await db.studentconceptstate.find_many(where={"userId": user_id, "conceptId": {"in": concept_ids}})
    states_map = {s.conceptId: s for s in states}
    
    mapped = [
        {
            "id": c.sqliteId or c.id,
            "title": c.title,
            "info": c.info,
            "keywords": json.loads(c.keywords) if c.keywords else [],
            "interval": states_map[c.id].interval if c.id in states_map else 0,
            "repetition": states_map[c.id].repetition if c.id in states_map else 0,
            "easeFactor": states_map[c.id].easeFactor if c.id in states_map else 2.5,
            "nextReview": states_map[c.id].nextReview if c.id in states_map else 0,
            "mastery": states_map[c.id].mastery if c.id in states_map else 0.0,
            "status": c.status,
            "chapterNum": c.chapterNum
        }
        for c in concepts
    ]
    return {"success": True, "concepts": mapped}

@router.post("/api/tutor/concepts/update")
async def update_concept(payload: ConceptUpdatePayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.bookId,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book workspace not found")
        
    parent_uuid = None
    if payload.parentId:
        parent = await db.concept.find_first(
            where={
                "OR": [
                    {"id": payload.parentId if len(payload.parentId) == 36 else "00000000-0000-0000-0000-000000000000"},
                    {"sqliteId": payload.parentId}
                ]
            }
        )
        if parent:
            parent_uuid = parent.id
            
    keywords_str = json.dumps(payload.keywords or [])
    
    if payload.id:
        concept = await db.concept.find_first(
            where={
                "OR": [
                    {"id": payload.id if len(payload.id) == 36 else "00000000-0000-0000-0000-000000000000"},
                    {"sqliteId": payload.id}
                ]
            }
        )
        if not concept:
            raise HTTPException(status_code=404, detail="Concept not found")
            
        await db.concept.update(
            where={"id": concept.id},
            data={
                "title": payload.title,
                "info": payload.info,
                "parentId": parent_uuid,
                "chapterNum": payload.chapterNum,
                "type": payload.type or "concept",
                "keywords": keywords_str
            }
        )
    else:
        concept_uuid = str(uuid.uuid4())
        await db.concept.create(
            data={
                "id": concept_uuid,
                "bookId": book.id,
                "title": payload.title,
                "info": payload.info,
                "parentId": parent_uuid,
                "chapterNum": payload.chapterNum,
                "type": payload.type or "concept",
                "keywords": keywords_str,
                "status": "APPROVED" # Custom created concepts default to approved
            }
        )
        
    return {"success": True}

@router.post("/api/tutor/concepts/approve")
async def approve_concept(payload: ApproveConceptPayload, user_id: str = Depends(get_current_user_id)):
    concept = await db.concept.find_first(
        where={
            "OR": [
                {"id": payload.concept_id if len(payload.concept_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": payload.concept_id}
            ]
        }
    )
    if not concept:
        raise HTTPException(status_code=404, detail="Concept not found")
        
    await db.concept.update(
        where={"id": concept.id},
        data={"status": "APPROVED"}
    )
    return {"success": True}

@router.get("/api/tutor/edges")
async def list_tutor_edges(book_id: str, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": book_id,
            "ownerId": user_id
        }
    )
    if not book:
        return []
        
    edges = await db.edge.find_many(
        where={"bookId": book.id},
        include={"source": True, "target": True}
    )
    
    return [
        {
            "id": e.id,
            "source_id": e.source.sqliteId if e.source else e.sourceId,
            "target_id": e.target.sqliteId if e.target else e.targetId,
            "relation": e.relation,
            "status": e.status
        }
        for e in edges
    ]

@router.post("/api/tutor/edges/create")
async def create_edge(payload: EdgeCreatePayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
        
    source = await db.concept.find_first(
        where={
            "OR": [
                {"id": payload.source_id if len(payload.source_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": payload.source_id}
            ]
        }
    )
    target = await db.concept.find_first(
        where={
            "OR": [
                {"id": payload.target_id if len(payload.target_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": payload.target_id}
            ]
        }
    )
    
    if not source or not target:
        raise HTTPException(status_code=404, detail="Source or Target concept not found")
        
    edge_uuid = str(uuid.uuid4())
    await db.edge.create(
        data={
            "id": edge_uuid,
            "bookId": book.id,
            "sourceId": source.id,
            "targetId": target.id,
            "relation": payload.relation,
            "status": payload.status or "PENDING"
        }
    )
    return {"success": True}

@router.post("/api/tutor/edges/delete")
async def delete_edge(payload: EdgeDeletePayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
        
    source = await db.concept.find_first(
        where={
            "OR": [
                {"id": payload.source_id if len(payload.source_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": payload.source_id}
            ]
        }
    )
    target = await db.concept.find_first(
        where={
            "OR": [
                {"id": payload.target_id if len(payload.target_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": payload.target_id}
            ]
        }
    )
    
    if not source or not target:
        raise HTTPException(status_code=404, detail="Source or Target concept not found")
        
    await db.edge.delete_many(
        where={
            "bookId": book.id,
            "sourceId": source.id,
            "targetId": target.id,
            "relation": payload.relation
        }
    )
    return {"success": True}

@router.post("/api/tutor/publish")
async def publish_chapter_concepts(payload: PublishPayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
        
    await db.concept.update_many(
        where={
            "bookId": book.id,
            "chapterNum": payload.chapter_num
        },
        data={"status": "APPROVED"}
    )
    return {"success": True}

@router.post("/api/concepts/{concept_id}/review")
async def review_concept(concept_id: str, payload: ReviewPayload, user_id: str = Depends(get_current_user_id)):
    concept = await db.concept.find_first(
        where={
            "OR": [
                {"id": concept_id if len(concept_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": concept_id}
            ]
        }
    )
    if not concept:
        raise HTTPException(status_code=404, detail="Concept not found")
        
    res = await update_spaced_repetition_state(user_id, concept.id, payload.rating)
    return {
        "success": True,
        "conceptId": concept_id,
        **res
    }

@router.post("/api/concepts/{concept_id}/evaluate")
async def evaluate_concept(concept_id: str, payload: EvaluatePayload, user_id: str = Depends(get_current_user_id)):
    concept = await db.concept.find_first(
        where={
            "OR": [
                {"id": concept_id if len(concept_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"sqliteId": concept_id}
            ]
        }
    )
    if not concept:
        raise HTTPException(status_code=404, detail="Concept card not found.")
        
    # Retrieve prerequisites for GraphRAG
    prerequisites = []
    try:
        prerequisite_edges = await db.edge.find_many(
            where={
                "sourceId": concept.id,
                "relation": {"in": ["depends_on", "uses", "belongs_to"]}
            },
            include={
                "target": {
                    "include": {
                        "studentStates": {
                            "where": {"userId": user_id}
                        }
                    }
                }
            }
        )
        for edge in prerequisite_edges:
            target_concept = edge.target
            if target_concept:
                target_state = target_concept.studentStates[0] if target_concept.studentStates else None
                prerequisites.append({
                    "title": target_concept.title,
                    "mastery": target_state.mastery if target_state else -1.0
                })
    except Exception as err:
        print(f"⚠️ Failed to retrieve prerequisites for GraphRAG: {err}")
        
    # Call evaluate_attempt helper
    from scripts.evaluate import evaluate_attempt
    try:
        eval_res = evaluate_attempt(concept.title, concept.info, payload.userAnswer, prerequisites)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
        
    rating = eval_res.get("rating", 1)
    feedback = eval_res.get("feedback", "No feedback provided.")
    
    # Run SM-2 spacing calculator
    srs_res = await update_spaced_repetition_state(user_id, concept.id, rating)
    
    return {
        "rating": rating,
        "feedback": feedback,
        **srs_res
    }

@router.get("/api/graph/data")
async def get_graph_data(book_id: str, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book workspace not found")
        
    concepts = await db.concept.find_many(where={"bookId": book.id}, order={"createdAt": "asc"})
    concept_ids = [c.id for c in concepts]
    
    states = await db.studentconceptstate.find_many(where={"userId": user_id, "conceptId": {"in": concept_ids}})
    states_map = {s.conceptId: s for s in states}
    
    nodes = []
    for c in concepts:
        state = states_map.get(c.id)
        nodes.append({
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
            "slipsCount": state.slipsCount if state else 0,
            "guessesCount": state.guessesCount if state else 0,
            "parentId": c.parentId,
            "aiExplanation": c.aiExplanation or "",
            "type": c.type,
            "chapterNum": c.chapterNum,
            "status": c.status
        })
        
    edges_db = await db.edge.find_many(
        where={"bookId": book.id},
        include={"source": True, "target": True}
    )
    edges = [
        {
            "id": e.id,
            "source_id": e.source.sqliteId if e.source else e.sourceId,
            "target_id": e.target.sqliteId if e.target else e.targetId,
            "relation": e.relation,
            "status": e.status
        }
        for e in edges_db
    ]
    
    return {
        "nodes": nodes,
        "edges": edges
    }

@router.post("/api/graph/edges")
async def add_graph_edge(payload: EdgeCreatePayload, user_id: str = Depends(get_current_user_id)):
    # Redirects to create_edge endpoint behavior
    return await create_edge(payload, user_id)

@router.delete("/api/graph/edges")
async def remove_graph_edge(payload: EdgeDeletePayload, user_id: str = Depends(get_current_user_id)):
    # Redirects to delete_edge endpoint behavior
    return await delete_edge(payload, user_id)
