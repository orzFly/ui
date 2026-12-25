"""Serves the deployed site on 127.0.0.1, as `python3 -m http.server` does, and answers `Range`.

A browser jumps within a video or a sound only when the server sends a part of the file; the
standard library's sends all of it, whatever was asked, and the player goes back to the start.

Usage: serve-site.py PORT DIRECTORY (port 0 takes any free one; the line printed names it).

scripts/deploy-site.sh copies this beside the site and orzui-site.service runs the copy, so what the
service runs is what was last deployed, whatever is checked out. It is Python because the system has
one: node is in the devshell alone.
"""

import os
import re
import sys
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO

ONE_RANGE = re.compile(r"bytes=([0-9]{0,18})-([0-9]{0,18})", re.IGNORECASE)


def span_of(header, size):
    """The first byte asked for and the one after the last, of a file of `size`.

    None for a header a server may ignore, and answers with the whole file: several ranges, or one
    that does not read. A first byte at or past `size` is a range the file does not have.
    """
    match = ONE_RANGE.fullmatch(header.strip())
    if not match or match[0].endswith("=-"):
        return None
    first, last = match.groups()
    if not first:
        return max(size - int(last), 0), size
    if last and int(last) < int(first):
        return None
    return int(first), min(int(last) + 1, size) if last else size


class SiteHandler(SimpleHTTPRequestHandler):
    def send_response(self, code, message=None):
        super().send_response(code, message)
        if code == HTTPStatus.OK:
            self.send_header("Accept-Ranges", "bytes")

    def send_head(self):
        return self.send_part() or super().send_head()

    def send_part(self):
        """The answer to a range of a file, or None, with nothing sent, for any other request."""
        asked = self.headers.get("Range")
        # A conditional request is the standard library's to answer, with a 304 or the whole file.
        if (
            self.command != "GET"
            or asked is None
            or "If-Modified-Since" in self.headers
            or "If-None-Match" in self.headers
        ):
            return None
        path = self.translate_path(self.path)
        if path.endswith("/"):
            path = os.path.join(path, "index.html")
        try:
            file = open(path, "rb")
        except OSError:
            return None
        stat = os.fstat(file.fileno())
        modified = self.date_time_string(stat.st_mtime)
        span = span_of(asked, stat.st_size)
        # `If-Range` names the file the rest was read from: a deploy since then changed it.
        if span is None or self.headers.get("If-Range", modified) != modified:
            file.close()
            return None
        first, end = span
        if first >= stat.st_size:
            file.close()
            self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
            self.send_header("Content-Range", f"bytes */{stat.st_size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return BytesIO()
        self.send_response(HTTPStatus.PARTIAL_CONTENT)
        self.send_header("Content-type", self.guess_type(path))
        self.send_header("Content-Length", str(end - first))
        self.send_header("Content-Range", f"bytes {first}-{end - 1}/{stat.st_size}")
        self.send_header("Last-Modified", modified)
        self.end_headers()
        file.seek(first)
        return Part(file, end - first)

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            # A player that jumps drops the answer it was reading: no fault for the journal.
            pass


class Part:
    """The next `left` bytes of a file, for `shutil.copyfileobj`."""

    def __init__(self, file, left):
        self.file = file
        self.left = left

    def read(self, size):
        data = self.file.read(min(size, self.left))
        self.left -= len(data)
        return data

    def close(self):
        self.file.close()


def main():
    port, directory = sys.argv[1:]
    handler = partial(SiteHandler, directory=directory)
    with ThreadingHTTPServer(("127.0.0.1", int(port)), handler) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
