import os
import sys
import json
import urllib.request
import urllib.error

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class HomeworkAssessmentAgent(AgentBase):
    def __init__(self):
        super().__init__("Homework Assessment Agent", "testing_features")
        self.api_url = f"http://127.0.0.1:{os.environ.get('PORT', 5000)}"
        self.session_cookies = ''

    def authenticate(self, email: str, name: str) -> bool:
        credentials = {
            "email": email,
            "password": "homeworkPassword123!",
            "name": name
        }
        
        # 1. Register (ignore if already registered)
        try:
            req = urllib.request.Request(
                f"{self.api_url}/api/auth/register",
                data=json.dumps(credentials).encode("utf-8"),
                headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=5) as res:
                pass
        except Exception:
            pass

        # 2. Login and capture cookies
        try:
            req = urllib.request.Request(
                f"{self.api_url}/api/auth/login",
                data=json.dumps({
                    "email": credentials["email"],
                    "password": credentials["password"]
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"}
            )
            with urllib.request.urlopen(req, timeout=5) as res:
                headers = res.info()
                set_cookies = headers.get_all("Set-Cookie") or []
                self.session_cookies = "; ".join([c.split(";")[0] for c in set_cookies])
                return True
        except Exception as e:
            self.log_error(f"Agent authentication failed for {email}", str(e))
            return False

    def make_post(self, endpoint: str, payload: dict) -> dict:
        url = f"{self.api_url}/{endpoint}"
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Cookie": self.session_cookies
            }
        )
        with urllib.request.urlopen(req, timeout=15) as res:
            return json.loads(res.read().decode("utf-8"))

    def make_get(self, endpoint: str) -> dict:
        url = f"{self.api_url}/{endpoint}"
        req = urllib.request.Request(
            url,
            headers={"Cookie": self.session_cookies}
        )
        with urllib.request.urlopen(req, timeout=10) as res:
            return json.loads(res.read().decode("utf-8"))

    def run(self) -> bool:
        self.log("Auditing active recall homework assignment creation, submission, and grading flow...")
        
        book_id = 'book_1783939376529'
        report_lines = [
            "### Active Recall Homework Assignment Pipeline Audit\n",
            "This agent validates that tutors can assign concept cards, students can respond to recall prompts, AI evaluates them, and scores map to the gradebook."
        ]

        try:
            # Step 1: Login as Tutor & create assignment
            self.log("1. Authenticating as Tutor...")
            if not self.authenticate("qa_homework_tutor@local", "QA Homework Tutor"):
                return False

            # Fetch approved concepts to assign
            self.log("Fetching approved concepts to assign...")
            concept_res = self.make_get(f"api/tutor/concepts?book_id={book_id}")
            concepts = concept_res.get("concepts", [])
            if not concepts:
                # If no concepts exist, find any concept or log warning
                raise ValueError("No concepts found in book workspace to assign. Run database integrity first.")

            # Assign first concept card
            target_concept = concepts[0]
            self.log(f"Selected concept card to assign: {target_concept['title']}")

            self.log("Creating homework assignment...")
            assign_res = self.make_post("api/tutor/assignments", {
                "title": "Recall Challenge: Prerequisite foundations",
                "bookId": book_id,
                "conceptIds": [target_concept["id"]],
                "dueDate": "2026-12-31T23:59:59.000Z"
            })
            
            if assign_res.get("success") is not True:
                raise ValueError(f"Failed to create assignment: {assign_res}")

            assignment = assign_res.get("assignment", {})
            assignment_id = assignment.get("id")
            pass_msg = f"Tutor successfully created assignment '{assignment.get('title')}' with ID: {assignment_id}"
            self.log(pass_msg)
            report_lines.append(f"- [x] **Assignment Creation**: {pass_msg}")

            # Step 2: Login as Student, list homework, and submit recall response
            self.log("2. Authenticating as Student...")
            if not self.authenticate("qa_homework_student@local", "QA Homework Student"):
                return False

            self.log("Querying assigned homework lists...")
            stud_assigns = self.make_get(f"api/student/assignments?book_id={book_id}")
            assigned_list = stud_assigns.get("assignments", [])
            matching_homework = next((a for a in assigned_list if a["id"] == assignment_id), None)
            
            if not matching_homework:
                raise ValueError("Assigned homework not visible to student.")

            self.log("Submitting active recall explanations to LLM-as-a-Judge...")
            submit_res = self.make_post(f"api/student/assignments/{assignment_id}/submit", {
                "responses": {
                    target_concept["id"]: "This is a recall description of conditional probability."
                }
            })

            if submit_res.get("success") is not True:
                raise ValueError(f"Failed to submit student homework: {submit_res}")

            submission_info = submit_res.get("submission", {})
            pass_msg = f"Student submitted assignment. AI graded recall score: {submission_info.get('score')}%"
            self.log(pass_msg)
            report_lines.append(f"- [x] **Student Submission & AI Grading**: {pass_msg}")

            # Step 3: Login back as Tutor & inspect gradebook
            self.log("3. Re-authenticating as Tutor to verify gradebook...")
            if not self.authenticate("qa_homework_tutor@local", "QA Homework Tutor"):
                return False

            gradebook_res = self.make_get(f"api/tutor/assignments/{assignment_id}/gradebook")
            submissions = gradebook_res.get("submissions", [])
            matching_sub = next((s for s in submissions if s["userId"] == submission_info.get("userId") or s["user"]["email"] == "qa_homework_student@local"), None)

            if not matching_sub:
                raise ValueError("Student submission not listed in tutor's gradebook.")

            pass_msg = f"Gradebook verified. Student submission is graded and recorded. Recorded Score: {matching_sub.get('score')}%"
            self.log(pass_msg)
            report_lines.append(f"- [x] **Gradebook Inspection**: {pass_msg}")
            success = True

        except Exception as e:
            fail_msg = f"Homework pipeline audit failed! Error: {e}"
            self.log_error(fail_msg)
            report_lines.append(f"- [ ] **Audit Status**: {fail_msg}")
            success = False

        content = "\n".join(report_lines)
        self.write_report("Active Recall Homework Audit", content, success)
        return success

if __name__ == "__main__":
    agent = HomeworkAssessmentAgent()
    sys.exit(0 if agent.run() else 1)
