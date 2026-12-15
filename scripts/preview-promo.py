"""Serve only the promotional site, with the production join-link rewrite."""

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlsplit


class PromoHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        self.rewrite_join_link()
        super().do_GET()

    def do_HEAD(self):
        self.rewrite_join_link()
        super().do_HEAD()

    def rewrite_join_link(self):
        if re.fullmatch(r"/join/[^/]+/?", urlsplit(self.path).path):
            self.path = "/join/index.html"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--lan", action="store_true", help="allow devices on your Wi-Fi to connect")
    parser.add_argument("--port", type=int, default=4174)
    args = parser.parse_args()
    promo = Path(__file__).resolve().parents[1] / "promo"

    def handler(*request):
        return PromoHandler(*request, directory=promo)

    address = "0.0.0.0" if args.lan else "127.0.0.1"
    with ThreadingHTTPServer((address, args.port), handler) as server:
        print(f"Promo preview on http://127.0.0.1:{server.server_port}/", flush=True)
        if args.lan:
            print(f"On your iPhone, use your Mac's Wi-Fi IP and port {server.server_port}.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
