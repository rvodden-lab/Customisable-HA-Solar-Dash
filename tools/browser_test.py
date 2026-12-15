"""Run an isolated local HTTP fixture in Chromium, without reaching Home Assistant."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import html
import os
import re
import shutil
import subprocess
import tempfile
import threading

root = Path(__file__).resolve().parent.parent
browser = os.environ.get("CHROME_BIN") or shutil.which("chromium") or shutil.which("chromium-browser") or shutil.which("google-chrome")
if not browser:
    raise SystemExit("Chromium not available; browser tests were not run.")


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
output = root / "dist"
output.mkdir(exist_ok=True)
try:
    for label, dimensions, query in [
        ("source-desktop", "1440,1000", ""),
        ("source-mobile", "390,844", ""),
        ("bundle-desktop", "1440,1000", "?bundle"),
        ("bundle-mobile", "390,844", "?bundle"),
    ]:
        with tempfile.TemporaryDirectory(prefix="browser-", dir=output) as profile:
            result = subprocess.run([
                browser, "--headless", "--no-sandbox", "--disable-gpu",
                "--disable-background-networking", "--no-proxy-server",
                f"--user-data-dir={profile}", f"--window-size={dimensions}",
                "--hide-scrollbars", "--force-device-scale-factor=1",
                "--virtual-time-budget=10000", "--dump-dom",
                f"--screenshot={output / ('preview-' + label + '.png')}",
                f"http://127.0.0.1:{server.server_port}/test/restored-browser.html{query}",
            ], capture_output=True, text=True, timeout=45)
        matches = re.search(r'<pre id="results">(.*?)</pre>', result.stdout, re.DOTALL)
        report = html.unescape(matches.group(1)) if matches else "No browser test result"
        print(f"{label}: {report}", flush=True)
        if result.returncode or not report.startswith("BROWSER_TEST_PASS"):
            print(result.stderr[-2000:])
            raise SystemExit(1)
finally:
    server.shutdown()
    server.server_close()
