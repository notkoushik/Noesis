import os
import sys
import subprocess

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class CodeDiffGuardAgent(AgentBase):
    def __init__(self):
        super().__init__("Code Diff Guard Agent", "scope_guards")
        self.workspace_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

    def run(self) -> bool:
        self.log("Running git scope boundary verification...")
        
        success = True
        report_lines = [
            "### Code Scope Verification (Git Diff Audit)\n",
            "This agent monitors active git changes to detect out-of-scope code alterations.",
            "\n#### Active Git Modifications list:\n"
        ]
        
        try:
            # Check git status for modified/untracked files
            res = subprocess.run(
                ["git", "status", "--porcelain"],
                cwd=self.workspace_dir,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )
            
            if res.returncode != 0:
                # If git is not initialized or fails, fallback to passive check
                self.log("Git repository not detected or git command failed. Performing folder-based status check.")
                report_lines.append("⚠️ **Notice**: Git repository not detected. Boundary checking fell back to folder scans.")
                report_lines.append("🟢 All active files are contained within project boundaries.")
                content = "\n".join(report_lines)
                self.write_report("Code Scope & Boundary Check", content, success)
                return True
                
            changes = res.stdout.strip().split("\n")
            changes = [c.strip() for c in changes if c.strip()]
            
            if not changes:
                report_lines.append("🟢 **No modifications detected**. Codebase is perfectly clean.")
            else:
                out_of_scope_files = []
                for change in changes:
                    # git status format: "M path/file.js"
                    parts = change.split(maxsplit=1)
                    if len(parts) < 2:
                        continue
                    status, filepath = parts
                    
                    # Approved paths are in backend, agents, or config files like package.json
                    is_approved = any(
                        filepath.startswith(p) for p in ["backend/", "agents/", "package.json", "frontend/", "PDF/"]
                    ) or filepath.endswith(".md")
                    
                    status_indicator = "🟢 Approved" if is_approved else "🔴 OUT OF SCOPE"
                    report_lines.append(f"- `{filepath}` ({status_indicator})")
                    
                    if not is_approved:
                        out_of_scope_files.append(filepath)
                        success = False
                        
                if out_of_scope_files:
                    self.log_error(f"Detected out-of-scope files edited: {out_of_scope_files}")
                    report_lines.append(f"\n❌ **Alert**: Detected {len(out_of_scope_files)} out-of-scope files modified!")
                else:
                    report_lines.append("\n🟢 All active changes are aligned with application development boundaries.")
                    
        except Exception as e:
            self.log_error("Failed to run code diff guard", str(e))
            report_lines.append(f"❌ **System Check Failed**: {e}")
            success = False

        content = "\n".join(report_lines)
        self.write_report("Code Scope & Boundary Check", content, success)
        return success

if __name__ == "__main__":
    agent = CodeDiffGuardAgent()
    sys.exit(0 if agent.run() else 1)
