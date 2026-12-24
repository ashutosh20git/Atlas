# Shared by GitHub Actions and the production release script.
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
# Releases whose data must keep working: the oldest one with data, and the one before this.
BASELINE = 'eebb5fc09994ef19085983fc2b27d18926cc5435'
LAST = 'b401c9baba66916f9034f81c5e498c854eec6447'

# Everything the Lambda function needs. A new module in aws/ is added here.
MODULES = ['index.py', 'core.py', 'media.py', 'trust.py', 'social.py', 'knowledge.py', 'appeals.py', 'evidence.py', 'studio.py', 'contract.py', 'keys.py', 'api_v1.py', 'mcp_server.py', 'openapi.json']
ASSETS = ['index.html', 'app.js', 'app.css', 'atlas.svg', 'atlas-preview.png']

def package():
    """The zip file that a release uploads."""
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w', zipfile.ZIP_DEFLATED) as z:
        for name in MODULES:
            z.write(ROOT / 'aws' / name, name)
        for name in ASSETS + sorted(x.name for x in (ROOT / '.next' / 'atlas').glob('part-*.js')):
            z.write(ROOT / '.next' / 'atlas' / name, name)
    return data.getvalue()

def check():
    env = {**os.environ, 'PYTHONUTF8': '1'}
    deps = ROOT / '.next' / 'pack-deps'
    if deps.is_dir():
        env['PYTHONPATH'] = str(deps)
    def run(*args):
        subprocess.run(args, cwd=ROOT, env=env, check=True)
    run('node', 'node_modules/typescript/bin/tsc', '--noEmit')
    run('node', 'aws/build.mjs')
    browser_deps = ROOT / '.next' / 'atlas-browser' / 'node_modules'
    if browser_deps.is_dir():
        env['NODE_PATH'] = str(browser_deps)
    run('node', 'aws/browser-check.cjs')
    run('node', 'aws/test_access.cjs')
    with tempfile.TemporaryDirectory() as folder:
        def release(commit, name):
            file = Path(folder) / name
            file.write_bytes(subprocess.check_output(['git', 'show', commit + ':aws/index.py'], cwd=ROOT))
            return str(file)
        run(sys.executable, '-u', 'aws/test_media.py')
        run(sys.executable, '-u', 'aws/test_knowledge.py')
        run(sys.executable, '-u', 'aws/test_trust.py')
        run(sys.executable, '-u', 'aws/test_v1.py')
        run(sys.executable, '-u', 'aws/test_api.py', release(BASELINE, 'previous.py'))
        run(sys.executable, '-u', 'aws/test_api.py', release(LAST, 'last.py'), 'a_release_can_be_undone')

if __name__ == '__main__':
    check()
