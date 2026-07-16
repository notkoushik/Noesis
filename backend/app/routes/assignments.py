import json
from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Request, Depends, HTTPException, status
from pydantic import BaseModel

from app.database import db
from app.auth import get_current_user_id

router = APIRouter(tags=["Assignments"])

class CreateAssignmentPayload(BaseModel):
    title: str
    bookId: str
    conceptIds: List[str]
    dueDate: Optional[str] = None

class SubmitAssignmentPayload(BaseModel):
    responses: Dict[str, str] = {}

# Helper to resolve book UUID from slug or ID
async def resolve_book_uuid(slug_or_id: str, user_id: str) -> Optional[str]:
    book = await db.book.find_first(
        where={
            "OR": [
                {"id": slug_or_id if len(slug_or_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"slug": slug_or_id}
            ],
            "ownerId": user_id
        }
    )
    return book.id if book else None

# --- Routes ---

@router.post("/api/tutor/assignments")
async def create_assignment(payload: CreateAssignmentPayload, user_id: str = Depends(get_current_user_id)):
    if not payload.title or not payload.bookId or not payload.conceptIds:
        raise HTTPException(status_code=400, detail="Title, Book ID, and a non-empty array of concept IDs are required.")
        
    book_uuid = await resolve_book_uuid(payload.bookId, user_id)
    if not book_uuid:
        raise HTTPException(status_code=404, detail="Book workspace not found.")
        
    due_date_parsed = None
    if payload.dueDate:
        try:
            # Parse datetime string
            due_date_parsed = datetime.fromisoformat(payload.dueDate.replace("Z", "+00:00"))
        except Exception:
            due_date_parsed = None
            
    assignment = await db.assignment.create(
        data={
            "title": payload.title,
            "bookId": book_uuid,
            "conceptIds": json.dumps(payload.conceptIds),
            "dueDate": due_date_parsed
        }
    )
    
    return {
        "success": True,
        "message": "Assignment created successfully!",
        "assignment": {
            "id": assignment.id,
            "title": assignment.title,
            "conceptIds": json.loads(assignment.conceptIds),
            "dueDate": assignment.dueDate
        }
    }

@router.get("/api/tutor/assignments")
async def list_tutor_assignments(book_id: str, user_id: str = Depends(get_current_user_id)):
    book_uuid = await resolve_book_uuid(book_id, user_id)
    if not book_uuid:
        raise HTTPException(status_code=404, detail="Book workspace not found.")
        
    assignments = await db.assignment.find_many(
        where={"bookId": book_uuid},
        include={
            "submissions": {
                "select": {
                    "id": True,
                    "score": True,
                    "status": True,
                    "userId": True
                }
            }
        },
        order={"createdAt": "desc"}
    )
    
    # Map to JSON format expected by frontend
    mapped = []
    for a in assignments:
        mapped.append({
            "id": a.id,
            "title": a.title,
            "bookId": a.bookId,
            "conceptIds": json.loads(a.conceptIds) if a.conceptIds else [],
            "dueDate": a.dueDate.isoformat() if a.dueDate else None,
            "submissions": [
                {
                    "id": s.id,
                    "score": s.score,
                    "status": s.status,
                    "userId": s.userId
                }
                for s in a.submissions
            ]
        })
        
    return {"success": True, "assignments": mapped}

@router.get("/api/tutor/assignments/{assignment_id}/gradebook")
async def get_gradebook(assignment_id: str, user_id: str = Depends(get_current_user_id)):
    assignment = await db.assignment.find_unique(where={"id": assignment_id})
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found.")
        
    submissions = await db.assignmentsubmission.find_many(
        where={"assignmentId": assignment_id},
        include={
            "user": {
                "select": {
                    "id": True,
                    "name": True,
                    "email": True
                }
            }
        },
        order={"createdAt": "desc"}
    )
    
    mapped_submissions = []
    for s in submissions:
        mapped_submissions.append({
            "id": s.id,
            "assignmentId": s.assignmentId,
            "userId": s.userId,
            "responses": json.loads(s.responses) if s.responses else {},
            "gradeReport": json.loads(s.gradeReport) if s.gradeReport else {},
            "score": s.score,
            "status": s.status,
            "user": {
                "id": s.user.id if s.user else s.userId,
                "name": s.user.name if s.user else "",
                "email": s.user.email if s.user else ""
            }
        })
        
    return {
        "success": True,
        "assignment": {
            "id": assignment.id,
            "title": assignment.title,
            "conceptIds": json.loads(assignment.conceptIds or "[]"),
            "dueDate": assignment.dueDate.isoformat() if assignment.dueDate else None
        },
        "submissions": mapped_submissions
    }

@router.get("/api/student/assignments")
async def list_student_assignments(book_id: str, user_id: str = Depends(get_current_user_id)):
    book_uuid = await resolve_book_uuid(book_id, user_id)
    if not book_uuid:
        raise HTTPException(status_code=404, detail="Book workspace not found.")
        
    assignments = await db.assignment.find_many(
        where={"bookId": book_uuid},
        order={"createdAt": "desc"}
    )
    
    submissions = await db.assignmentsubmission.find_many(
        where={
            "userId": user_id,
            "assignmentId": {"in": [a.id for a in assignments]}
        }
    )
    
    submissions_map = {s.assignmentId: s for s in submissions}
    
    mapped_list = []
    for a in assignments:
        sub = submissions_map.get(a.id)
        mapped_list.append({
            "id": a.id,
            "title": a.title,
            "dueDate": a.dueDate.isoformat() if a.dueDate else None,
            "conceptIdsCount": len(json.loads(a.conceptIds or "[]")),
            "status": sub.status if sub else "PENDING",
            "score": sub.score if sub else None,
            "submissionId": sub.id if sub else None,
            "gradeReport": json.loads(sub.gradeReport) if sub and sub.gradeReport else None
        })
        
    return {"success": True, "assignments": mapped_list}

@router.get("/api/student/assignments/{assignment_id}")
async def get_student_assignment_details(assignment_id: str, user_id: str = Depends(get_current_user_id)):
    assignment = await db.assignment.find_unique(where={"id": assignment_id})
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found.")
        
    concept_ids = json.loads(assignment.conceptIds or "[]")
    
    # Resolve mapped concepts
    from app.routes.notes import to_uuid
    concept_uuids = []
    for cid in concept_ids:
        # Check if it is a UUID or needs conversion
        if len(cid) == 36:
            concept_uuids.append(cid)
        else:
            # Map sqliteId to UUID
            concept_uuids.append(to_uuid(cid))
            
    concepts = await db.concept.find_many(
        where={"id": {"in": concept_uuids}}
    )
    
    # Prepare DTO
    mapped_concepts = []
    for c in concepts:
        mapped_concepts.append({
            "id": c.sqliteId or c.id,
            "title": c.title,
            "info": c.info,
            "aiExplanation": c.aiExplanation or ""
        })
        
    return {
        "success": True,
        "assignment": {
            "id": assignment.id,
            "title": assignment.title,
            "dueDate": assignment.dueDate.isoformat() if assignment.dueDate else None,
            "concepts": mapped_concepts
        }
    }

@router.post("/api/student/assignments/{assignment_id}/submit")
async def submit_assignment(assignment_id: str, payload: SubmitAssignmentPayload, user_id: str = Depends(get_current_user_id)):
    assignment = await db.assignment.find_unique(where={"id": assignment_id})
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found.")
        
    concept_ids = json.loads(assignment.conceptIds or "[]")
    
    from app.routes.notes import to_uuid
    concept_uuids = [cid if len(cid) == 36 else to_uuid(cid) for cid in concept_ids]
    
    concepts = await db.concept.find_many(
        where={"id": {"in": concept_uuids}}
    )
    
    grade_report = {}
    total_rating_sum = 0
    graded_concepts_count = 0
    
    import concurrent.futures
    from scripts.evaluate import evaluate_attempt

    def evaluate_single_concept(concept):
        user_answer = payload.responses.get(concept.sqliteId or concept.id) or payload.responses.get(concept.id) or ""
        rating = 1
        feedback = "Failed to retrieve AI grading report."
        try:
            result = evaluate_attempt(concept.title, concept.info, user_answer)
            rating = result.get("rating", 1)
            feedback = result.get("feedback", "")
        except Exception as err:
            print(f"AI Evaluation failed for concept {concept.title}: {err}")
        return concept.sqliteId or concept.id, {
            "conceptTitle": concept.title,
            "userAnswer": user_answer,
            "referenceAnswer": concept.info,
            "rating": rating,
            "feedback": feedback
        }

    # Parallelize evaluations using ThreadPoolExecutor
    if concepts:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(concepts)) as executor:
            futures = [executor.submit(evaluate_single_concept, c) for c in concepts]
            for future in concurrent.futures.as_completed(futures):
                cid_key, report_data = future.result()
                grade_report[cid_key] = report_data
                total_rating_sum += report_data["rating"]
                graded_concepts_count += 1
        
    # Calculate score scaled from 0 to 100 based on average rating (1-3 scale)
    # Formula: ((avgRating - 1) / 2) * 100
    final_score = 0.0
    if graded_concepts_count > 0:
        avg_rating = total_rating_sum / graded_concepts_count
        final_score = round(((avg_rating - 1) / 2) * 100, 1)
        
    # Upsert the submission
    submission = await db.assignmentsubmission.upsert(
        where={
            "assignmentId_userId": {
                "assignmentId": assignment_id,
                "userId": user_id
            }
        },
        update={
            "responses": json.dumps(payload.responses),
            "gradeReport": json.dumps(grade_report),
            "score": final_score,
            "status": "GRADED"
        },
        create={
            "assignmentId": assignment_id,
            "userId": user_id,
            "responses": json.dumps(payload.responses),
            "gradeReport": json.dumps(grade_report),
            "score": final_score,
            "status": "GRADED"
        }
    )
    
    return {
        "success": True,
        "submissionId": submission.id,
        "score": final_score,
        "status": "GRADED",
        "gradeReport": grade_report
    }
