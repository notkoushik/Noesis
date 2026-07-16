import os
import sys
import socket
import urllib.request
import json
from dotenv import load_dotenv

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class SystemBottleneckAgent(AgentBase):
    def __init__(self):
        super().__init__("System Bottleneck Agent", "testing_features")
        self.backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        load_dotenv(os.path.join(self.backend_dir, "backend", ".env"))

    def check_port_listening(self, host: str, port: int) -> bool:
        """Attempts to open a socket connection to verify if a port is listening."""
        try:
            with socket.create_connection((host, port), timeout=1.5):
                return True
        except OSError:
            return False

    def run(self) -> bool:
        self.log("Running diagnostics to audit if the system is operating in an exceptional state...")
        
        system_status = {}
        issues = []
        
        # 1. Check Postgres DB Port (5432)
        db_url = os.environ.get("DATABASE_URL", "")
        # Parse port from DATABASE_URL
        db_port = 5432
        if "localhost:" in db_url or "127.0.0.1:" in db_url:
            try:
                db_port = int(db_url.split("@")[1].split("/")[0].split(":")[1])
            except Exception:
                pass
                
        db_alive = self.check_port_listening("localhost", db_port)
        system_status["PostgreSQL Database (Port 5432)"] = db_alive
        if not db_alive:
            issues.append(f"- **PostgreSQL DB Offline**: Prisma cannot connect. Please verify that your local PostgreSQL service is started and listening on port {db_port}.")

        # 2. Check Local/Network Ollama
        local_llm_url = os.environ.get("LOCAL_LLM_URL", "http://localhost:11434/api/generate")
        llm_host = "localhost"
        llm_port = 11434
        try:
            cleaned_url = local_llm_url.split("://")[-1]
            host_port = cleaned_url.split("/")[0]
            if ":" in host_port:
                llm_host, port_str = host_port.split(":")
                llm_port = int(port_str)
            else:
                llm_host = host_port
                llm_port = 80 if local_llm_url.startswith("http://") else 443
        except Exception:
            pass
            
        ollama_alive = self.check_port_listening(llm_host, llm_port)
        system_status[f"Ollama LLM ({llm_host}:{llm_port})"] = ollama_alive
        if not ollama_alive:
            issues.append(f"- **Ollama LLM Offline**: Local/Network LLM at {llm_host}:{llm_port} is offline. Local inferences will fail, forcing fallback to cloud APIs.")

        # Check if running in Unified Python mode (Port 8000 is offline, but Port 5000 is online and running FastAPI)
        is_unified = False
        backend_alive = self.check_port_listening("localhost", 5000)
        
        if backend_alive:
            try:
                import urllib.request
                import json
                response = urllib.request.urlopen("http://localhost:5000/", timeout=2)
                data = json.loads(response.read().decode())
                if "FastAPI" in data.get("message", "") or "FastAPI" in data.get("description", "") or "FastAPI" in str(data):
                    is_unified = True
            except Exception:
                pass

        if is_unified:
            system_status["Unified Python Backend (Port 5000)"] = True
            system_status["FastAPI AI Coprocessor (Port 8000)"] = True
            system_status["Express Node Backend (Port 5000)"] = True
        else:
            # 3. Check FastAPI Coprocessor (Port 8000)
            coprocessor_alive = self.check_port_listening("localhost", 8000)
            system_status["FastAPI AI Coprocessor (Port 8000)"] = coprocessor_alive
            if not coprocessor_alive:
                issues.append("- **Coprocessor Offline**: Ingestion and RAG search queries will fail. Launch the coprocessor by running `python scripts/main.py` inside the backend virtual environment.")

            # 4. Check Node Express Backend (Port 5000)
            system_status["Express Node Backend (Port 5000)"] = backend_alive
            if not backend_alive:
                issues.append("- **Node Backend Offline**: The core application server is not running. Launch it by running `npm run dev` in the `backend/` directory.")

        # 5. Check React Vite Frontend (Port 5173)
        frontend_alive = self.check_port_listening("localhost", 5173)
        system_status["React Vite Frontend (Port 5173)"] = frontend_alive
        if not frontend_alive:
            issues.append("- **Vite Frontend Offline**: The user interface is not accessible. Run `npm run dev` in the `frontend/` directory.")

        # 6. Check cloud API Keys configurations
        gemini_key = os.environ.get("GEMINI_API_KEY", "")
        has_gemini = len(gemini_key) > 5
        system_status["Gemini API Keys Configured"] = has_gemini
        if not has_gemini:
            issues.append("- **Gemini API Key Missing**: The cloud fallback API cannot be invoked in case local Ollama goes down. Add your key to `backend/.env` under `GEMINI_API_KEY`.")

        # Determine overall success
        success = len(issues) == 0

        # Construct Report
        report_lines = [
            "### System Diagnostics & Bottleneck Audit\n",
            "This agent validates that all services, databases, ports, and API credentials are fully operational.",
            "\n#### System Component Status Checklist:\n"
        ]
        
        for component, status in system_status.items():
            status_banner = "🟢 Active / Connected" if status else "🔴 Offline / Inactive"
            report_lines.append(f"- **{component}**: {status_banner}")
            
        if success:
            report_lines.append("\n🎉 **Status Checklist Completed**: The application is in an **exceptional, fully operational state**!")
        else:
            report_lines.append("\n### ⚠️ Identified System Bottlenecks & Causes:")
            report_lines.append("\nThe following issues prevent the application from working optimally:\n")
            report_lines.extend(issues)
            
        content = "\n".join(report_lines)
        self.write_report("System Diagnostics & Bottleneck Analysis", content, success)
        return success

if __name__ == "__main__":
    agent = SystemBottleneckAgent()
    sys.exit(0 if agent.run() else 1)
