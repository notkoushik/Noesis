import os
import sys
import time

# Ensure common packages can be imported
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common.agent_base import AgentBase
from common.llm_helper import query_model

class LatencyBenchmarkAgent(AgentBase):
    def __init__(self):
        super().__init__("Latency Benchmark Agent", "model_testers")

    def run(self) -> bool:
        self.log("Starting latency benchmarking runs...")
        
        scenarios = [
            {"name": "Short Prompt", "prompt": "State the definition of standard deviation in exactly 1 sentence.", "max_tokens": 128},
            {"name": "Medium Prompt", "prompt": "Explain the difference between permutations and combinations with a brief example.", "max_tokens": 256},
            {"name": "Long Prompt", "prompt": "Write a short essay explaining how Bayes' Theorem is used in spam filtering. Discuss likelihood, prior odds, and posterior probability.", "max_tokens": 512}
        ]
        
        success = True
        summary_lines = ["### Benchmark Metrics Table\n", "| Scenario | Prompt Length (chars) | Response Length (chars) | Latency (seconds) | Status |", "| :--- | :---: | :---: | :---: | :---: |"]
        
        for s in scenarios:
            self.log(f"Profiling '{s['name']}'...")
            start_time = time.time()
            try:
                response = query_model(s["prompt"], max_tokens=s["max_tokens"])
                duration = time.time() - start_time
                
                self.log(f"Finished '{s['name']}' in {duration:.3f}s")
                summary_lines.append(f"| {s['name']} | {len(s['prompt'])} | {len(response)} | {duration:.3f}s | 🟢 Success |")
            except Exception as e:
                self.log_error(f"Failed to profile '{s['name']}'", str(e))
                duration = time.time() - start_time
                summary_lines.append(f"| {s['name']} | {len(s['prompt'])} | 0 | {duration:.3f}s | 🔴 Failed: {e} |")
                success = False

        content = "\n".join(summary_lines)
        self.write_report("Local Model Latency & Speed Benchmark", content, success)
        return success

if __name__ == "__main__":
    agent = LatencyBenchmarkAgent()
    sys.exit(0 if agent.run() else 1)
