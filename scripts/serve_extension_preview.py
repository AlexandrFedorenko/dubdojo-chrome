"""Serve only the extension's test assets on an ephemeral loopback port."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(__file__).resolve().parents[1]

class PreviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        requested = unquote(urlsplit(self.path).path).lstrip("/")
        path = (root / requested).resolve()
        if path == root / "preview":
            self.path = "/preview/index.html"
        elif path not in {root / "core.js", root / "translation.js"} and not any(
            path.is_relative_to(root / directory) and path.is_file()
            for directory in ("preview", "styles", "assets")
        ):
            self.send_error(404)
            return None
        return super().send_head()

server = ThreadingHTTPServer(('127.0.0.1',0), lambda *args: PreviewHandler(*args,directory=str(root)))
print(f'http://127.0.0.1:{server.server_port}/preview/',flush=True)
try:
    server.serve_forever()
finally:
    server.server_close()
