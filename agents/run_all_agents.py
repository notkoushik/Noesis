import os
import sys
import subprocess

def run_all_agents():
    agent_dir = os.path.dirname(os.path.abspath(__file__))
    
    # List of agent scripts to run
    agent_scripts = [
        {"name": "Latency Benchmark Agent", "path": "model_testers/latency_benchmark_agent.py"},
        {"name": "Semantic Accuracy Agent", "path": "model_testers/semantic_accuracy_agent.py"},
        {"name": "E2E Integration Agent", "path": "flow_validators/e2e_integration_agent.py"},
        {"name": "Database Integrity Agent", "path": "flow_validators/database_integrity_agent.py"},
        {"name": "Scope Guardrail Agent", "path": "scope_guards/scope_guardrail_agent.py"},
        {"name": "Code Diff Guard Agent", "path": "scope_guards/code_diff_guard_agent.py"},
        {"name": "Feature Regression Agent", "path": "testing_features/feature_regression_agent.py"},
        {"name": "System Bottleneck Agent", "path": "testing_features/system_bottleneck_agent.py"},
        {"name": "Tutor Approval Agent", "path": "testing_features/tutor_approval_agent.py"},
        {"name": "Homework Assessment Agent", "path": "testing_features/homework_assessment_agent.py"}
    ]

    print("=" * 80)
    print("              NOESIS AUTONOMOUS QA AGENT NETWORK RUNNER")
    print("=" * 80)
    print(f"Discovered {len(agent_scripts)} testing and guardrail agents.\n")

    passed_agents = []
    failed_agents = []

    for agent in agent_scripts:
        full_path = os.path.join(agent_dir, agent["path"])
        if not os.path.exists(full_path):
            print(f"[SKIP] Skipping {agent['name']} (Script not found at {agent['path']})")
            continue

        print(f"[RUN] Running: {agent['name']}...")
        
        try:
            res = subprocess.run(
                [sys.executable, full_path],
                cwd=agent_dir,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8"
            )
            
            if res.returncode == 0:
                print(f"   [PASS] SUCCESS: {agent['name']} completed all audits successfully.\n")
                passed_agents.append(agent)
            else:
                print(f"   [FAIL] FAILED: {agent['name']} failed verification checks.\n")
                print(f"      Console output:\n{res.stderr.strip() or res.stdout.strip()}\n")
                failed_agents.append(agent)
        except Exception as e:
            print(f"   [ERROR] Crashed while executing {agent['name']}: {e}\n")
            failed_agents.append(agent)

    print("=" * 80)
    print("                          QA EXECUTION SUMMARY")
    print("=" * 80)
    print(f"Total Agents Checked: {len(agent_scripts)}")
    print(f"Passed: {len(passed_agents)}")
    print(f"Failed: {len(failed_agents)}")
    print("-" * 80)

    for p in passed_agents:
        print(f"  [PASS] {p['name']}")
    for f in failed_agents:
        print(f"  [FAIL] {f['name']}")

    print("=" * 80)
    
    # Reports instructions
    reports_path = os.path.join(agent_dir, "reports")
    print(f"\nIndividual markdown reports saved to: {reports_path}")
    
    if failed_agents:
        print("\nSOME AGENTS RETURNED FAILURE STATUS. PLEASE INSPECT LOGS ABOVE.")
        sys.exit(1)
    else:
        print("\nALL AGENTS REPORT OK. SYSTEM OPERATIONAL STATUS: EXCEPTIONAL.")
        sys.exit(0)

if __name__ == "__main__":
    # Force UTF-8 stdout wrapper on Windows if possible
    if sys.platform.startswith('win'):
        import codecs
        sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')
        sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'strict')
    run_all_agents()
