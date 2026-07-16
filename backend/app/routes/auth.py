import os
import time
import uuid
from typing import Optional
from datetime import datetime, timedelta
from fastapi import APIRouter, Request, Response, Depends, HTTPException, status
from pydantic import BaseModel

from app.database import db
from app.auth import (
    hash_password,
    verify_password,
    generate_access_token,
    generate_refresh_token
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

class RegisterPayload(BaseModel):
    email: str
    password: str
    name: Optional[str] = ""

class LoginPayload(BaseModel):
    email: str
    password: str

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

@router.post("/register")
async def register(payload: RegisterPayload):
    if not payload.email or not payload.password:
        raise HTTPException(status_code=400, detail="Email and password are required.")
    
    existing = await db.user.find_unique(where={"email": payload.email})
    if existing:
        raise HTTPException(status_code=409, detail="User with this email already exists.")
        
    password_hash = hash_password(payload.password)
    user = await db.user.create(
        data={
            "email": payload.email,
            "name": payload.name or "",
            "passwordHash": password_hash
        }
    )
    
    # Auto-seed Sheldon Ross workspace for new user
    try:
        book_id = str(uuid.uuid4())
        book = await db.book.create(
            data={
                "id": book_id,
                "slug": "ross_probability_statistics",
                "title": "Introduction to Probability and Statistics",
                "author": "Sheldon Ross",
                "domain": "Mathematics",
                "ownerId": user.id
            }
        )
        
        # Create default chapters
        import json
        for ch in DEFAULT_CHAPTERS:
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
        print(f"📚 Initialized default Sheldon Ross workspace for new user: {user.email}")
    except Exception as seed_err:
        print(f"Failed to auto-seed workspace for new user: {seed_err}")
        
    return {"success": True, "message": "Successfully registered student account!"}

@router.post("/login")
async def login(payload: LoginPayload, response: Response):
    if not payload.email or not payload.password:
        raise HTTPException(status_code=400, detail="Email and password are required.")
        
    user = await db.user.find_unique(where={"email": payload.email})
    if not user or not verify_password(payload.password, user.passwordHash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
        
    access_token = generate_access_token(user.id, user.email)
    refresh_token = generate_refresh_token()
    
    # Save refresh token in DB
    expires_at = datetime.utcnow() + timedelta(days=7)
    await db.refreshtoken.create(
        data={
            "token": refresh_token,
            "userId": user.id,
            "expiresAt": expires_at
        }
    )
    
    # Set cookies
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        samesite="strict",
        max_age=15 * 60 # 15 min
    )
    
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        samesite="strict",
        max_age=7 * 24 * 60 * 60 # 7 days
    )
    
    # Set standard 'token' cookie as fallback for client libraries
    response.set_cookie(
        key="token",
        value=access_token,
        httponly=True,
        samesite="strict",
        max_age=24 * 60 * 60
    )
    
    return {
        "success": True,
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "learningStyleTag": user.learningStyleTag,
            "masteryVelocity": user.masteryVelocity
        }
    }

@router.post("/logout")
async def logout(request: Request, response: Response):
    refresh_token = request.cookies.get("refresh_token")
    if refresh_token:
        try:
            await db.refreshtoken.delete(where={"token": refresh_token})
        except Exception:
            pass
            
    response.delete_cookie("access_token")
    response.delete_cookie("refresh_token")
    response.delete_cookie("token")
    return {"success": True, "message": "Logged out successfully."}

@router.get("/session")
async def session_check(request: Request):
    from app.auth import get_current_user_id
    try:
        user_id = get_current_user_id(request)
    except HTTPException:
        raise HTTPException(status_code=401, detail="No active session")
        
    user = await db.user.find_unique(where={"id": user_id})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
        
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "learningStyleTag": user.learningStyleTag,
        "masteryVelocity": user.masteryVelocity
    }
