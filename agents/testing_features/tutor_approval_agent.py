import os
import sys
import json
import urllib.request
import urllib.error

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class TutorApprovalAgent(AgentBase):
    def __init__(self):
        super().__init__("Tutor Approval Agent", "testing_features")
        self.api_url = f"http://127.0.0.1:{os.environ.get('PORT', 5000)}"
        self.session_cookies = ''

    def authenticate(self) -> bool:
        credentials = {
            "email": "qa_tutor_agent@local",
            "password": "agentPassword123!",
            "name": "QA Tutor Agent"
        }
        
        # 1. Register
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
            self.log_error("Agent authentication handshake failed", str(e))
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
        with urllib.request.urlopen(req, timeout=10) as res:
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
        self.log("Auditing tutor curriculum approval and publication flows...")
        
        if not self.authenticate():
            return False

        success = True
        report_lines = [
            "### Tutor Curriculum Approval Pipeline Audit\n",
            "This agent validates that newly ingested concepts start as `PENDING` and are successfully published by tutors."
        ]

        book_id = 'book_1783939376529'
        
        try:
            # Step 1: Query concepts list
            self.log("1. Checking pending concept query status...")
            res = self.make_get(f"api/tutor/concepts?book_id={book_id}&status=PENDING")
            if res.get("success") is True:
                concepts_count = len(res.get("concepts", []))
                pass_msg = f"Tutor retrieved {concepts_count} pending concepts from relational workspace."
                self.log(pass_msg)
                report_lines.append(f"\n- [x] **Pending Concepts Retrieval**: {pass_msg}")
            else:
                raise ValueError(f"Server response unsuccessful: {res}")

            # Step 2: Test relationship links (edges) query
            self.log("2. Auditing prerequisite linking endpoints...")
            res = self.make_get(f"api/tutor/edges?book_id={book_id}")
            if res.get("success") is True:
                edges_count = len(res.get("edges", []))
                pass_msg = f"Tutor retrieved {edges_count} existing prerequisite links."
                self.log(pass_msg)
                report_lines.append(f"- [x] **Prerequisite Links Retrieval**: {pass_msg}")
            else:
                raise ValueError(f"Prerequisite link retrieve failed: {res}")

            # Step 3: Validate publish transaction
            self.log("3. Simulating chapter publication action...")
            res = self.make_post("api/tutor/publish", {
                "book_id": book_id,
                "chapter_num": 99
            })
            if res.get("success") is True:
                pass_msg = f"Published mock Chapter 99. Concepts updated: {res.get('conceptsCount')}, Edges approved: {res.get('edgesCount')}"
                self.log(pass_msg)
                report_lines.append(f"- [x] **Publish Action**: {pass_msg}")
            else:
                raise ValueError(f"Publish request failed: {res}")

            # Step 4: Validate Class Blindspots Analytics endpoint
            self.log("4. Auditing class analytics & blindspots heatmap...")
            res = self.make_get(f"api/tutor/class-analytics?book_id={book_id}")
            if res.get("success") is True:
                heatmap_count = len(res.get("conceptHeatmap", []))
                students_tracked = res.get("totalStudentsTracked", 0)
                suggestions_count = len(res.get("curriculumSuggestions", []))
                chapters_count = len(res.get("chapterSummaries", []))
                pass_msg = (
                    f"Class analytics returned {heatmap_count} heatmap entries, "
                    f"{students_tracked} students tracked, {chapters_count} chapter summaries, "
                    f"{suggestions_count} curriculum suggestions."
                )
                self.log(pass_msg)
                report_lines.append(f"- [x] **Class Blindspots Analytics**: {pass_msg}")
            else:
                raise ValueError(f"Class analytics request failed: {res}")

        except Exception as e:
            fail_msg = f"Tutor approval audit failed! Error: {e}"
            self.log_error(fail_msg)
            report_lines.append(f"\n- [ ] **Audit Status**: {fail_msg}")
            success = False

        content = "\n".join(report_lines)
        self.write_report("Tutor Approval & Publication Audit", content, success)
        return success

if __name__ == "__main__":
    agent = TutorApprovalAgent()
    sys.exit(0 if agent.run() else 1)
