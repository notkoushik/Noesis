import re
import json
import uuid
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Request, Response, Depends, HTTPException, status
from pydantic import BaseModel

from app.database import db
from app.auth import get_current_user_id
from app.ai_helper import call_ai

router = APIRouter(tags=["Books & Chapters"])

class CreateBookPayload(BaseModel):
    id: str
    title: str
    author: Optional[str] = ""

class ResetBookPayload(BaseModel):
    book_id: Optional[str] = "ross_probability_statistics"

class SaveChaptersPayload(BaseModel):
    chapters: List[Dict[str, Any]]
    book_id: Optional[str] = "ross_probability_statistics"

class IndexPayload(BaseModel):
    image: Optional[str] = None
    images: Optional[List[str]] = None
    text: Optional[str] = None

# Default Sheldon Ross chapters for reset
DEFAULT_CHAPTERS = [
    {"num": 1, "title": "Introduction to Statistics", "color": "primary", "desc": "Descriptive statistics, frequency distributions, histograms, sample mean, variance, and standard deviation.", "topics": ["Descriptive Statistics", "Frequency Tables", "Histograms", "Sample Mean", "Variance"], "pages": "1-35"},
    {"num": 2, "title": "Elements of Probability", "color": "blue", "desc": "Sample spaces, events, axioms of probability, equally likely outcomes, conditional probability, Bayes' formula.", "topics": ["Sample Space", "Bayes' Formula", "Conditional Probability", "Independence"], "pages": "37-90"},
    {"num": 3, "title": "Random Variables & Expectation", "color": "purple", "desc": "Discrete and continuous random variables, expectation, variance, covariance, and moment generating functions.", "topics": ["Discrete RV", "Continuous RV", "Expectation", "Variance", "MGF"], "pages": "91-154"},
    {"num": 4, "title": "Special Random Variables", "color": "gold", "desc": "Binomial, Poisson, hypergeometric, normal, exponential, gamma, chi-square, and t-distributions.", "topics": ["Binomial", "Poisson", "Normal", "Exponential", "t-Distribution"], "pages": "155-228"},
    {"num": 5, "title": "Distributions of Sampling Statistics", "color": "orange", "desc": "Sampling distributions, Central Limit Theorem, distributions of sample mean and variance.", "topics": ["Central Limit Theorem", "Sample Mean Dist.", "Sample Variance Dist."], "pages": "229-262"},
    {"num": 6, "title": "Parameter Estimation", "color": "primary", "desc": "Maximum likelihood estimation, confidence intervals for mean, proportion, and variance.", "topics": ["MLE", "Confidence Intervals", "Point Estimation", "Interval Estimation"], "pages": "263-330"},
    {"num": 7, "title": "Hypothesis Testing", "color": "blue", "desc": "Significance tests, p-values, t-tests, chi-square tests, F-tests, and power of a test.", "topics": ["p-values", "t-test", "Chi-square Test", "Type I/II Errors", "Power"], "pages": "331-406"},
    {"num": 8, "title": "Regression", "color": "purple", "desc": "Simple and multiple linear regression, least squares, coefficient of determination, and prediction intervals.", "topics": ["Simple Regression", "Multiple Regression", "Least Squares", "R-squared"], "pages": "407-480"},
    {"num": 9, "title": "Analysis of Variance", "color": "gold", "desc": "One-way ANOVA, two-way ANOVA, F-test for regression, interaction effects.", "topics": ["One-way ANOVA", "Two-way ANOVA", "F-test", "Interaction"], "pages": "481-530"},
    {"num": 10, "title": "Goodness of Fit Tests", "color": "orange", "desc": "Chi-square goodness-of-fit tests, tests for independence in contingency tables.", "topics": ["Chi-square GoF", "Contingency Tables", "Independence Tests"], "pages": "531-564"},
    {"num": 11, "title": "Nonparametric Hypothesis Tests", "color": "primary", "desc": "Sign test, signed-rank test, rank-sum test, runs test, Spearman rank correlation.", "topics": ["Sign Test", "Wilcoxon", "Rank-Sum Test", "Spearman Correlation"], "pages": "565-614"},
    {"num": 12, "title": "Quality Control", "color": "blue", "desc": "Control charts for measurements and attributes, X-bar, R, p, and c charts, acceptance sampling.", "topics": ["Control Charts", "X-bar Chart", "R Chart", "Acceptance Sampling"], "pages": "615-654"},
    {"num": 13, "title": "Life Testing", "color": "purple", "desc": "Hazard rate, exponential and Weibull models, reliability, censored data analysis.", "topics": ["Hazard Rate", "Exponential Model", "Weibull Model", "Reliability"], "pages": "655-692"},
    {"num": 14, "title": "Simulation, Bootstrap & Permutation Tests", "color": "gold", "desc": "Monte Carlo simulation, bootstrap confidence intervals, permutation tests.", "topics": ["Monte Carlo", "Bootstrap", "Permutation Tests", "Simulation"], "pages": "693-730"},
    {"num": 15, "title": "Appendix: Tables & References", "color": "orange", "desc": "Standard normal table, t-table, chi-square table, F-distribution table, and references.", "topics": ["Z-table", "t-table", "Chi-square Table", "F-table"], "pages": "731-760"}
]

async def classify_book_domain(title: str, author: str) -> str:
    prompt = f"""You are a book domain classifier. Given the title and author of a book, classify it into exactly ONE of these domains:
- mathematics  (statistics, probability, calculus, algebra, geometry)
- business      (MBA, management, finance, marketing, strategy, economics, accounting)
- medicine      (MBBS, anatomy, pharmacology, physiology, pathology, clinical, surgery)
- physics       (mechanics, electrodynamics, optics, quantum, thermodynamics)
- chemistry     (organic, inorganic, biochemistry, physical chemistry)
- computer_science (algorithms, programming, data structures, networking, AI, ML)
- law           (legal, jurisprudence, contracts, constitutional)
- humanities    (history, philosophy, literature, sociology, psychology)
- general       (does not clearly fit any specific domain above)

Book Title: "{title}"
Author: "{author or 'Unknown'}"

Respond with ONLY the single domain word from the list above. No explanation, no punctuation."""
    
    try:
        domain = await call_ai(prompt, gemini_model="gemini-2.5-flash-lite", max_tokens=10)
        domain_cleaned = domain.strip().lower()
        valid = ['mathematics','business','medicine','physics','chemistry','computer_science','law','humanities','general']
        return domain_cleaned if domain_cleaned in valid else 'general'
    except Exception as e:
        print(f"Domain classification failed, defaulting to general: {e}")
        return 'general'

def base64_to_generative_part(base64_data_url: str) -> dict:
    matches = re.match(r"^data:([A-Za-z\-+\/]+);base64,(.+)$", base64_data_url)
    if not matches:
        raise HTTPException(status_code=400, detail="Invalid base64 data URL format.")
    return {
        "inlineData": {
            "data": matches.group(2),
            "mimeType": matches.group(1)
        }
    }

# --- Routes ---

@router.get("/api/books")
async def list_books(user_id: str = Depends(get_current_user_id)):
    # We return books owned by this user
    books = await db.book.find_many(where={"ownerId": user_id})
    return [
        {
            "id": b.slug,
            "title": b.title,
            "author": b.author,
            "domain": b.domain
        }
        for b in books
    ]

@router.post("/api/books")
async def create_book(payload: CreateBookPayload, user_id: str = Depends(get_current_user_id)):
    if not payload.id or not payload.title:
        raise HTTPException(status_code=400, detail="Book ID and Title are required")
        
    domain = await classify_book_domain(payload.title, payload.author)
    
    # Check if a book with this slug already exists for this owner
    existing = await db.book.find_first(
        where={
            "slug": payload.id,
            "ownerId": user_id
        }
    )
    if existing:
        raise HTTPException(status_code=409, detail="A book with this ID already exists.")
        
    book_uuid = str(uuid.uuid4())
    await db.book.create(
        data={
            "id": book_uuid,
            "slug": payload.id,
            "title": payload.title,
            "author": payload.author or "",
            "domain": domain,
            "ownerId": user_id
        }
    )
    return {"success": True, "message": f"Created book workspace '{payload.title}'!", "domain": domain}

@router.delete("/api/books/{book_slug}")
async def delete_book(book_slug: str, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": book_slug,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")
        
    await db.book.delete(where={"id": book.id})
    return {"success": True, "message": f"Successfully deleted book workspace '{book_slug}'!"}

@router.get("/api/chapters")
async def list_chapters(book_id: str = "ross_probability_statistics", user_id: str = Depends(get_current_user_id)):
    # First resolve actual book UUID from slug or UUID
    book = await db.book.find_first(
        where={
            "OR": [
                {"id": book_id if len(book_id) == 36 else "00000000-0000-0000-0000-000000000000"},
                {"slug": book_id}
            ],
            "ownerId": user_id
        }
    )
    if not book:
        return []
        
    chapters = await db.chapter.find_many(
        where={"bookId": book.id},
        order={"num": "asc"}
    )
    
    return [
        {
            "num": ch.num,
            "title": ch.title,
            "color": ch.color,
            "desc": ch.desc,
            "topics": json.loads(ch.topics) if ch.topics else [],
            "pages": ch.pages
        }
        for ch in chapters
    ]

@router.post("/api/book/reset")
async def reset_chapters(payload: ResetBookPayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book workspace not found")
        
    # Delete current chapters
    await db.chapter.delete_many(where={"bookId": book.id})
    
    # Save new target chapters
    target_chapters = []
    if payload.book_id == "ross_probability_statistics":
        target_chapters = DEFAULT_CHAPTERS
    elif payload.book_id == "atomic_habits":
        target_chapters = [
            {"num": 1, "title": "The Surprising Power of Atomic Habits", "color": "primary", "desc": "The fundamentals of how small habits compound into massive changes.", "topics": ["Compound effect", "1% better", "System vs goals"], "pages": "13-28"},
            {"num": 2, "title": "How Your Habits Shape Your Identity", "color": "blue", "desc": "Identity-based habits and the three layers of behavior change.", "topics": ["Identity", "Outcomes", "Processes"], "pages": "29-42"},
            {"num": 3, "title": "How to Build Better Habits in 4 Simple Steps", "color": "purple", "desc": "The Cue, Craving, Response, and Reward feedback loop.", "topics": ["Cue", "Craving", "Response", "Reward"], "pages": "43-58"},
            {"num": 4, "title": "The Man Who Didn't Look Right", "color": "gold", "desc": "How the brain automatically tracks and executes habits without conscious thought.", "topics": ["Habit scorecard", "Awareness", "Automaticity"], "pages": "59-68"},
            {"num": 5, "title": "The Best Way to Start a New Habit", "color": "orange", "desc": "Implementation intentions and habit stacking.", "topics": ["Habit stacking", "Time and location", "Implementation"], "pages": "69-80"}
        ]
        
    for ch in target_chapters:
        await db.chapter.create(
            data={
                "bookId": book.id,
                "num": ch["num"],
                "title": ch["title"],
                "color": ch["color"],
                "desc": ch["desc"],
                "topics": json.dumps(ch["topics"]),
                "pages": ch["pages"]
            }
        )
        
    return {"success": True, "message": f"Reset index for book workspace '{payload.book_id}' successfully."}

@router.post("/api/book/index")
async def parse_book_index(payload: IndexPayload, user_id: str = Depends(get_current_user_id)):
    PARSE_PROMPT = """You are a professional textbook parsing assistant.
Scan the provided index page / Table of Contents data (which may be text or image(s) representing consecutive pages).
Extract the chapters into a single chronological structured JSON list matching this schema:
[
  {
    "num": 1,
    "title": "Introduction to Probability",
    "color": "primary",
    "desc": "Short 1-2 sentence description of what the chapter covers based on the index subtopics.",
    "topics": ["Sample Spaces", "Events", "Axioms"],
    "pages": "1-30"
  }
]
Ensure the output is valid JSON. Do not wrap in markdown or add text outside of JSON. Return only the raw JSON."""

    raw_text = ""
    if payload.text and payload.text.strip():
        raw_text = await call_ai(
            [PARSE_PROMPT, f"Raw Index Text Input:\n{payload.text}"],
            gemini_model="gemini-2.5-flash",
            groq_model="llama-3.3-70b-versatile",
            max_tokens=4096
        )
    else:
        base64_images = []
        if payload.images:
            base64_images = payload.images
        elif payload.image:
            base64_images = [payload.image]
            
        if not base64_images:
            raise HTTPException(status_code=400, detail="Either plain text or at least one base64 image is required.")
            
        # Daily rate limit check (conservation of image quotas)
        one_day_ago = datetime.utcnow() - timedelta(days=1)
        count = await db.usagelog.count(
            where={
                "userId": user_id,
                "action": "image_index_parse",
                "createdAt": {"gte": one_day_ago}
            }
        )
        if count >= 5: # Limit to 5 scans per day
            raise HTTPException(
                status_code=429,
                detail="Daily image scanning limit reached (5/5). Please paste the plain text of your Table of Contents instead."
            )
            
        image_parts = [base64_to_generative_part(img) for img in base64_images]
        raw_text = await call_ai(
            [PARSE_PROMPT, *image_parts],
            gemini_model="gemini-2.5-flash",
            max_tokens=4096
        )
        
        await db.usagelog.create(
            data={
                "userId": user_id,
                "action": "image_index_parse",
                "timestamp": int(time.time() * 1000)
            }
        )
        
    cleaned_text = raw_text.strip()
    if cleaned_text.startswith("```"):
        cleaned_text = re.sub(r"^```json\s*", "", cleaned_text, flags=re.IGNORECASE)
        cleaned_text = re.sub(r"^```\s*", "", cleaned_text)
        cleaned_text = re.sub(r"```$", "", cleaned_text).strip()
        
    try:
        new_chapters = json.loads(cleaned_text)
    except Exception:
        raise HTTPException(
            status_code=422,
            detail="AI returned invalid JSON. Try rephrasing the text or uploading a clearer image."
        )
        
    if not isinstance(new_chapters, list) or len(new_chapters) == 0:
        raise HTTPException(
            status_code=422,
            detail="Failed to extract any chapters. Try uploading a clearer picture or pasting clear index text."
        )
        
    return {
        "success": True,
        "message": f"Parsed {len(new_chapters)} chapters successfully!",
        "chapters": new_chapters
    }

@router.post("/api/book/chapters/save")
async def save_chapters(payload: SaveChaptersPayload, user_id: str = Depends(get_current_user_id)):
    book = await db.book.find_first(
        where={
            "slug": payload.book_id,
            "ownerId": user_id
        }
    )
    if not book:
        raise HTTPException(status_code=404, detail="Book workspace not found")
        
    # Delete current chapters
    await db.chapter.delete_many(where={"bookId": book.id})
    
    # Save new edited chapters
    for ch in payload.chapters:
        await db.chapter.create(
            data={
                "bookId": book.id,
                "num": ch["num"],
                "title": ch["title"],
                "color": ch["color"],
                "desc": ch["desc"],
                "topics": json.dumps(ch["topics"]),
                "pages": ch["pages"]
            }
        )
        
    return {"success": True, "message": f"Successfully saved {len(payload.chapters)} chapters!"}
