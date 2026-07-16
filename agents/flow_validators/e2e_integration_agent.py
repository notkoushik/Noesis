import os
import sys
import json
import urllib.request

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class E2EIntegrationAgent(AgentBase):
    def __init__(self):
        super().__init__("E2E Integration Agent", "flow_validators")
        self.coprocessor_url = self.get_dynamic_coprocessor_url()

    def get_dynamic_coprocessor_url(self) -> str:
        if "COPROCESSOR_PORT" in os.environ:
            return f"http://127.0.0.1:{os.environ['COPROCESSOR_PORT']}"
        import socket
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(0.5)
        try:
            s.connect(("127.0.0.1", 8000))
            s.close()
            return "http://127.0.0.1:8000"
        except Exception:
            pass
        try:
            import urllib.request
            import json
            response = urllib.request.urlopen("http://127.0.0.1:5000/", timeout=1)
            data = json.loads(response.read().decode())
            if "FastAPI" in data.get("message", "") or "FastAPI" in str(data):
                return "http://127.0.0.1:5000"
        except Exception:
            pass
        return "http://127.0.0.1:8000"

    def make_post(self, endpoint: str, payload: dict) -> dict:
        url = f"{self.coprocessor_url}/{endpoint}"
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=45) as res:
            return json.loads(res.read().decode("utf-8"))

    def run(self) -> bool:
        self.log("Beginning end-to-end system flow validation...")
        
        success = True
        report_lines = ["### System End-to-End Integration Flow Audit\n"]

        # Step 1: Health Check
        self.log("Step 1: Checking Coprocessor health status...")
        try:
            req = urllib.request.Request(f"{self.coprocessor_url}/health")
            with urllib.request.urlopen(req, timeout=5) as res:
                health = json.loads(res.read().decode("utf-8"))
                if health.get("status") == "ok":
                    pass_msg = "Coprocessor health check responded successfully."
                    self.log(pass_msg)
                    report_lines.append(f"- [x] **Step 1 (Health Check)**: {pass_msg} (Mode: {health.get('llm_mode')})")
                else:
                    raise ValueError(f"Unexpected health status: {health}")
        except Exception as e:
            fail_msg = f"Failed Coprocessor health check: {e}"
            self.log_error(fail_msg)
            report_lines.append(f"- [ ] **Step 1 (Health Check)**: {fail_msg}")
            success = False

        # Step 2: Vector Store Retrieval Check
        self.log("Step 2: Checking Vector Store retrieval flow...")
        try:
            # Hit retrieve with a basic query
            payload = {
                "query": "Bayes' Theorem",
                "book_id": "d1b2dfa2-a789-49a1-8852-30021d54a945", # Ross Notes Book
                "chapter_num": 1
            }
            res = self.make_post("retrieve", payload)
            if isinstance(res, list):
                pass_msg = f"Vector search returned {len(res)} chunks without error."
                self.log(pass_msg)
                report_lines.append(f"- [x] **Step 2 (Vector Search)**: {pass_msg}")
            else:
                raise ValueError(f"Retrieve returned non-list output: {res}")
        except Exception as e:
            fail_msg = f"Vector store retrieval crashed: {e}"
            self.log_error(fail_msg)
            report_lines.append(f"- [ ] **Step 2 (Vector Search)**: {fail_msg}")
            success = False

        # Step 3: LLM active recall evaluation
        self.log("Step 3: Checking LLM active recall evaluator API...")
        try:
            payload = {
                "concept_title": "Conditional Probability",
                "reference_answer": "P(A|B) = P(A and B) / P(B)",
                "user_answer": "P(A|B) = P(AB)/P(B)"
            }
            res = self.make_post("evaluate", payload)
            if "rating" in res and "feedback" in res:
                pass_msg = f"LLM active recall evaluation succeeded. Rating: {res.get('rating')}"
                self.log(pass_msg)
                report_lines.append(f"- [x] **Step 3 (Recall Grading)**: {pass_msg}")
            else:
                raise ValueError(f"Evaluate response missing fields: {res}")
        except Exception as e:
            fail_msg = f"Active recall evaluation failed: {e}"
            self.log_error(fail_msg)
            report_lines.append(f"- [ ] **Step 3 (Recall Grading)**: {fail_msg}")
            success = False

        content = "\n".join(report_lines)
        self.write_report("End-to-End Integration Flow Audit", content, success)
        return success

if __name__ == "__main__":
    agent = E2EIntegrationAgent()
    sys.exit(0 if agent.run() else 1)
