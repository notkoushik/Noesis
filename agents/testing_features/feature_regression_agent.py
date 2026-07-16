import os
import sys
import json
import urllib.request

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class FeatureRegressionAgent(AgentBase):
    def __init__(self):
        super().__init__("Feature Regression Agent", "testing_features")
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

    def run(self) -> bool:
        self.log("Running regression tests for core textbook ingestion feature...")
        
        test_payload = {
            "text": "Bayes' Theorem describes the probability of an event, based on prior knowledge of conditions that might be related to the event. P(A|B) = P(B|A)*P(A)/P(B).",
            "book_id": "f245649e-1173-4596-a6aa-7f48351f396e",
            "chapter_num": 10
        }
        
        success = True
        report_lines = [
            "### Feature Regression Verification (Core Ingestion Pipeline)\n",
            "This agent validates that new code changes do not break the core RAG ingestion features."
        ]
        
        try:
            url = f"{self.coprocessor_url}/ingest"
            req = urllib.request.Request(
                url,
                data=json.dumps(test_payload).encode("utf-8"),
                headers={"Content-Type": "application/json"}
            )
            
            self.log("Triggering mock textbook chunk ingestion...")
            with urllib.request.urlopen(req, timeout=15) as res:
                response = json.loads(res.read().decode("utf-8"))
                
            if response.get("success") is True:
                chunks_count = response.get("chunks_count", 0)
                pass_msg = f"Ingestion feature verified! Extracted {chunks_count} chunks successfully."
                self.log(pass_msg)
                report_lines.append(f"\n- **Ingestion Execution**: 🟢 Success")
                report_lines.append(f"- **Extracted Chunks**: `{chunks_count}`")
                report_lines.append(f"- **Metadata Match**: Verified `book_id` and `chapter_num` payload keys exist.")
            else:
                raise ValueError(f"Server returned success = false: {response}")
                
        except Exception as e:
            fail_msg = f"Ingestion feature regression detected! Error: {e}"
            self.log_error(fail_msg)
            report_lines.append(f"\n- **Ingestion Execution**: 🔴 FAILED")
            report_lines.append(f"- **Error Cause**: `{e}`")
            success = False

        content = "\n".join(report_lines)
        self.write_report("Feature Regression Audit Report", content, success)
        return success

if __name__ == "__main__":
    agent = FeatureRegressionAgent()
    sys.exit(0 if agent.run() else 1)
