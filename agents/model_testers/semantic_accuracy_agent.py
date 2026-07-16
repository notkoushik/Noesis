import os
import sys
import json
import time
import re

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase
from common.llm_helper import query_model

def safe_json_loads(json_str: str) -> dict:
    json_str = json_str.strip()
    if json_str.startswith("```"):
        json_str = re.sub(r'^```[a-zA-Z]*\n', '', json_str)
        json_str = re.sub(r'\n```$', '', json_str)
        json_str = json_str.strip()

    try:
        return json.loads(json_str)
    except json.JSONDecodeError:
        def escape_string_match(match):
            val = match.group(0)
            escaped = re.sub(r'\\(?![nrt"/])', r'\\\\', val)
            return escaped

        fixed_str = re.sub(r'"([^"\\]|\\.)*"', escape_string_match, json_str)
        try:
            return json.loads(fixed_str)
        except json.JSONDecodeError as e:
            rating_match = re.search(r'"rating"\s*:\s*(\d)', json_str)
            feedback_match = re.search(r'"feedback"\s*:\s*"((?:[^"\\]|\\.)*)"', json_str)
            if rating_match and feedback_match:
                fb = feedback_match.group(1).replace('\\"', '"')
                return {
                    "rating": int(rating_match.group(1)),
                    "feedback": fb
                }
            raise e

class SemanticAccuracyAgent(AgentBase):
    def __init__(self):
        super().__init__("Semantic Accuracy Agent", "model_testers")

    def run(self) -> bool:
        self.log("Evaluating model grading accuracy against Golden Dataset...")
        
        # Golden dataset containing concepts, references, attempts, and expected ranges
        golden_dataset = [
            {
                "concept": "Bayes' Theorem",
                "reference": "P(A|B) = P(B|A)*P(A)/P(B)",
                "attempt": "P(A|B) is the conditional probability of A given B, which is equal to the probability of B given A times the prior of A divided by the probability of B.",
                "expected_min_rating": 2, # Good or Easy (2 or 3)
                "description": "Correct conceptual description"
            },
            {
                "concept": "Mutually Exclusive Events",
                "reference": "Events that cannot occur at the same time: P(A and B) = 0.",
                "attempt": "Two events that are independent and have the same probability.",
                "expected_min_rating": 1, # Should be graded as 1 (Hard / Wrong)
                "description": "Incorrect concept (confusing mutually exclusive with independent)"
            }
        ]

        success = True
        report_lines = [
            "### Golden Dataset Recall Evaluation Summary\n",
            "| Concept | Expected Grade Range | Model Grade | Status | Feedback Snippet |",
            "| :--- | :---: | :---: | :---: | :--- |"
        ]

        for item in golden_dataset:
            prompt = f"""
            You are a strict grading assistant. Compare the user's active recall attempt against the reference answer.
            Concept: "{item['concept']}"
            Reference Answer: "{item['reference']}"
            User Attempt: "{item['attempt']}"
            
            Grading Criteria:
            - If the user attempt is conceptually wrong, confusing, or describes a completely different concept (e.g., confusing independent events with mutually exclusive events), you MUST assign a rating of 1 (Hard).
            - If the user attempt is partially correct but missing core equations or conditions, assign a rating of 2 (Good).
            - If the user attempt is mathematically equivalent and conceptually correct, assign a rating of 3 (Easy).
            
            You MUST output the response strictly as a JSON object matching this schema:
            {{
               "rating": 1 or 2 or 3,
               "feedback": "a concise constructive explanation in LaTeX"
            }}
            """
            self.log(f"Testing concept grading accuracy: '{item['concept']}'")
            try:
                response_text = query_model(prompt)
                
                # Parse JSON block
                cleaned = response_text.strip()
                if cleaned.startswith("```"):
                    cleaned = cleaned.replace("```json", "").replace("```", "").strip()
                
                result = safe_json_loads(cleaned)
                rating = int(result.get("rating", 1))
                feedback = result.get("feedback", "No feedback provided.")
                
                # Assertions
                status = "🟢 PASS"
                if item["expected_min_rating"] == 1 and rating != 1:
                    # Model was too lenient on a wrong answer
                    status = "🔴 FAIL (Too Lenient)"
                    success = False
                elif item["expected_min_rating"] > 1 and rating < 2:
                    # Model was too strict on a correct answer
                    status = "🔴 FAIL (Too Strict)"
                    success = False
                
                short_feedback = feedback[:80] + "..." if len(feedback) > 80 else feedback
                report_lines.append(f"| {item['concept']} | >= {item['expected_min_rating']} | {rating} | {status} | {short_feedback} |")
                
            except Exception as e:
                self.log_error(f"Grading failed for concept '{item['concept']}'", str(e))
                report_lines.append(f"| {item['concept']} | N/A | Error | 🔴 FAIL | Exception: {e} |")
                success = False

        content = "\n".join(report_lines)
        self.write_report("Semantic Evaluator Grading Accuracy", content, success)
        return success

if __name__ == "__main__":
    agent = SemanticAccuracyAgent()
    sys.exit(0 if agent.run() else 1)
