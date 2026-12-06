# Runs the e2e suites (all, or the ones named) and records PASS/FAIL counts in tests/last-run.json,
# which tests/check-consistency.mjs compares with the numbers quoted in README.md and BUILD.md.
# Usage: python3 tests/e2e/run_all.py [suite ...]     e.g. python3 tests/e2e/run_all.py voice_flow pest_flow
import json, os, re, subprocess, sys
SUITES = ['voice_flow', 'inbound_flow', 'ease_of_use', 'pmkisan_flow', 'privacy_flow', 'confidence_flow', 'pest_flow', 'static_host']
names = sys.argv[1:] or SUITES
path = os.path.join('tests', 'last-run.json')
data = json.load(open(path)) if os.path.exists(path) else {}
data.setdefault('e2e', {})
bad = False
for n in names:
    proc = subprocess.run([sys.executable, f'tests/e2e/{n}.py'], capture_output=True, text=True)
    out = proc.stdout
    p = len(re.findall(r'^PASS|: PASS', out, re.M)); f = len(re.findall(r'^FAIL|: FAIL', out, re.M))
    # A suite that crashes part-way prints no FAIL line for the checks it never reached: count the crash as a failure.
    if 'Traceback' in proc.stderr or 'Traceback' in out:
        f += 1
        print(f'{n}: CRASHED after {p} checks\n' + (proc.stderr or out).strip().splitlines()[-1][:200])
    data['e2e'][n] = {'pass': p, 'fail': f}
    print(f'{n}: {p} pass, {f} fail')
    bad = bad or f > 0 or p == 0
json.dump(data, open(path, 'w'), indent=2)
sys.exit(1 if bad else 0)
