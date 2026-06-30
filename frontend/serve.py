#!/usr/bin/env python3
"""
Serveur local TechCorp AI Chat
- Sert les fichiers statiques du frontend
- Proxy /api/ollama/* vers Ollama (http://localhost:11434) pour éviter les problèmes CORS
"""

import http.server
import os
import socketserver
import urllib.error
import urllib.request

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
PORT = int(os.environ.get("PORT", "8080"))
FRONTEND_DIR = os.path.dirname(os.path.abspath(__file__))


class TechCorpHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND_DIR, **kwargs)

    def do_OPTIONS(self):
        if self.path.startswith("/api/ollama"):
            self.send_response(200)
            self._cors_headers()
            self.end_headers()
        else:
            super().do_OPTIONS()

    def do_GET(self):
        if self.path.startswith("/api/ollama"):
            self._proxy("GET")
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/ollama"):
            self._proxy("POST")
        else:
            self.send_error(405, "Method Not Allowed")

    def _proxy(self, method: str):
        target_path = self.path.replace("/api/ollama", "", 1) or "/"
        target_url = f"{OLLAMA_URL.rstrip('/')}{target_path}"

        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length) if content_length else None

        req = urllib.request.Request(target_url, data=body, method=method)
        if self.headers.get("Content-Type"):
            req.add_header("Content-Type", self.headers.get("Content-Type"))

        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                self.send_response(resp.status)
                skip = {"transfer-encoding", "connection", "content-encoding"}
                for key, val in resp.headers.items():
                    if key.lower() not in skip:
                        self.send_header(key, val)
                self._cors_headers()
                self.end_headers()

                while True:
                    chunk = resp.read(4096)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    self.wfile.flush()

        except urllib.error.HTTPError as e:
            self.send_response(e.code)
            self._cors_headers()
            self.end_headers()
            self.wfile.write(e.read())

        except urllib.error.URLError as e:
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self._cors_headers()
            self.end_headers()
            msg = f'{{"error": "Ollama inaccessible ({e.reason}). Lancez Ollama puis réessayez."}}'
            self.wfile.write(msg.encode())

    def _cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def log_message(self, format, *args):
        print(f"[{self.log_date_time_string()}] {args[0]}")


def main():
    os.chdir(FRONTEND_DIR)
    with socketserver.ThreadingTCPServer(("", PORT), TechCorpHandler) as httpd:
        print("=" * 50)
        print("  TechCorp AI Chat Interface Web")
        print("=" * 50)
        print(f"  Interface : http://localhost:{PORT}")
        print(f"  Proxy API : http://localhost:{PORT}/api/ollama")
        print(f"  Ollama    : {OLLAMA_URL}")
        print("=" * 50)
        print("  Ctrl+C pour arrêter")
        print()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nArrêt du serveur.")


if __name__ == "__main__":
    main()
