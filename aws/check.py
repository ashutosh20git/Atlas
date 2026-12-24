# Shared by GitHub Actions and the production release script.
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASELINE = 'eebb5fc09994ef19085983fc2b27d18926cc5435'

# Everything the Lambda function needs. A new module in aws/ is added here.
MODULES = ['index.py', 'core.py', 'media.py','trust.py']
ASSETS = ['index.html', 'app.js', 'app.css', 'atlas.svg', 'atlas-preview.png']

def package():
    """The zip file that a release uploads."""
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w', zipfile.ZIP_DEFLATED) as z:
        for name in MODULES:
            z.write(ROOT / 'aws' / name, name)
        for name in ASSETS:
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
    with tempfile.TemporaryDirectory() as folder:
        previous = Path(folder) / 'previous.py'
        previous.write_bytes(subprocess.check_output(['git', 'show', BASELINE + ':aws/index.py'], cwd=ROOT))
        run(sys.executable, '-u', 'aws/test_media.py')
        run(sys.executable, '-u', 'aws/test_api.py', str(previous))

if __name__ == '__main__':
    check()
