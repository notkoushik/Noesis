import os
import sys
import subprocess
import json

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase

class DatabaseIntegrityAgent(AgentBase):
    def __init__(self):
        super().__init__("Database Integrity Agent", "flow_validators")
        self.backend_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "backend")

    def run_prisma_check(self, js_code: str) -> dict:
        """Executes JavaScript code inside backend directory to query Prisma database."""
        cmd = ["node", "-e", f"""
        const {{ PrismaClient }} = require('@prisma/client');
        const prisma = new PrismaClient();
        async function run() {{
            try {{
                {js_code}
            }} catch(err) {{
                console.error(err.message);
                process.exit(1);
            }} finally {{
                await prisma.$disconnect();
            }}
        }}
        run();
        """]
        
        res = subprocess.run(
            cmd,
            cwd=self.backend_dir,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )
        
        if res.returncode != 0:
            raise RuntimeError(f"Prisma Audit failed: {res.stderr.strip()}")
        return json.loads(res.stdout.strip())

    def run(self) -> bool:
        self.log("Auditing database relations and orphan metrics...")
        
        audit_js = """
        const books = await prisma.book.count();
        const chapters = await prisma.chapter.count();
        const concepts = await prisma.concept.count();
        
        // Find orphaned concepts (concepts whose book no longer exists)
        const allConcepts = await prisma.concept.findMany({ include: { book: true } });
        const orphanedConcepts = allConcepts.filter(c => !c.book).length;
        
        // Find orphaned edges (prerequisites that link to non-existent concepts)
        const allEdges = await prisma.edge.findMany();
        const allConceptIds = new Set(allConcepts.map(c => c.id));
        const orphanedEdges = allEdges.filter(e => !allConceptIds.has(e.sourceId) || !allConceptIds.has(e.targetId)).length;
        
        console.log(JSON.stringify({
            books,
            chapters,
            concepts,
            orphanedConcepts,
            orphanedEdges
        }));
        """
        
        success = True
        report_lines = ["### Relational Database Audit Results\n"]
        
        try:
            metrics = self.run_prisma_check(audit_js)
            self.log(f"Books: {metrics['books']}, Chapters: {metrics['chapters']}, Concepts: {metrics['concepts']}")
            
            report_lines.append(f"| Metric | Count | Status |")
            report_lines.append(f"| :--- | :---: | :---: |")
            report_lines.append(f"| Total Books | {metrics['books']} | 🟢 OK |")
            report_lines.append(f"| Total Chapters | {metrics['chapters']} | 🟢 OK |")
            report_lines.append(f"| Total Concepts | {metrics['concepts']} | 🟢 OK |")
            
            # Orphan Checks
            if metrics["orphanedConcepts"] == 0:
                report_lines.append(f"| Orphaned Concepts | 0 | 🟢 OK |")
            else:
                report_lines.append(f"| Orphaned Concepts | {metrics['orphanedConcepts']} | ⚠️ Warning (Orphaned concepts exist) |")
                success = False
                
            if metrics["orphanedEdges"] == 0:
                report_lines.append(f"| Orphaned Concept Links | 0 | 🟢 OK |")
            else:
                report_lines.append(f"| Orphaned Concept Links | {metrics['orphanedEdges']} | 🔴 Fail (Orphaned prerequisite links exist) |")
                success = False
                
        except Exception as e:
            self.log_error("Relational database check crashed", str(e))
            report_lines.append(f"❌ **Prisma Database Check Crashed**: {e}")
            success = False

        content = "\n".join(report_lines)
        self.write_report("Relational Database & Integrity Audit", content, success)
        return success

if __name__ == "__main__":
    agent = DatabaseIntegrityAgent()
    sys.exit(0 if agent.run() else 1)
