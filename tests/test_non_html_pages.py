"""Links to scripts and text files are not audited as pages. The browser shows such a file
inside an HTML wrapper it generates (no title, language or landmarks), and auditing that
wrapper reported problems the owner's site does not have. A real HTML page served without a
Content-Type header must still be audited."""
import asyncio
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

import scanner.browser.report as report_mod
import scanner.scan as scan_mod
from scanner.utils.queue import ListQueue

HTML = b"""<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.0 Transitional//EN">
<html lang="en"><head><title>Kerberize</title></head>
<body><main><h1>Kerberize</h1><a href="kerberize">kerberize</a></main></body></html>"""
XHTML = b"""<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en"><head><title>X</title></head>
<body><main><h1>X</h1></main></body></html>"""
SCRIPT = b"#!/bin/bash\n# kerberize a host\necho '<title>not a page</title>'\n"

# path: (Content-Type header or None for no header, body)
FILES = {
    "/page-no-type": (None, HTML),
    "/page.html": ("text/html", HTML),
    "/page.xhtml": ("application/xhtml+xml", XHTML),
    "/script-no-type": (None, SCRIPT),
    "/script.txt": ("text/plain", SCRIPT),
    "/data.json": ("application/json", b'{"a": 1}'),
}


class _Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        content_type, body = FILES.get(self.path, ("text/html", b""))
        self.send_response(200 if self.path in FILES else 404)
        if content_type:
            self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


@pytest.fixture
def server():
    httpd = HTTPServer(("127.0.0.1", 0), _Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_port}"
    httpd.shutdown()
    httpd.server_close()


def test_only_html_documents_are_audited(server, monkeypatch):
    async_api = pytest.importorskip("playwright.async_api")
    monkeypatch.setattr(report_mod, "is_safe_target", lambda url: True)  # the server is on localhost

    async def run():
        async with async_api.async_playwright() as p:
            try:
                browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
            except Exception as e:  # no browser binary installed
                return str(e)
            try:
                return {
                    path: await report_mod.generate_report(browser, website=server + path, tags=["wcag2a", "best-practice"])
                    for path in FILES
                }
            finally:
                await browser.close()

    reports = asyncio.run(run())
    if isinstance(reports, str):
        pytest.skip(f"Chromium unavailable: {reports}")

    for path in ("/page-no-type", "/page.html", "/page.xhtml"):
        assert reports[path].get("error") is None, path
        assert not reports[path].get("not_a_page"), path
        assert "report" in reports[path], path
    violations = {v["id"] for v in reports["/page-no-type"]["report"]["violations"]}
    assert not violations & {"document-title", "html-has-lang", "landmark-one-main"}

    for path in ("/script-no-type", "/script.txt", "/data.json"):
        assert reports[path].get("not_a_page") is True, path
        assert "report" not in reports[path], path
    assert "text/plain" in reports["/script-no-type"]["error"]


# --- crawl ------------------------------------------------------------------------


def _crawl(monkeypatch, pages, start):
    """Crawl ``pages`` ({url: report}); returns (results, urls recorded as failed)."""
    failures = []

    async def fake_report(browser, website, tags, ace_config):
        return {"url": website, **pages[website]}

    async def fake_failure(report, website, app):
        failures.append(report["url"])

    async def fake_store(report, website, app):
        pass

    monkeypatch.setattr(scan_mod, "generate_report", fake_report)
    monkeypatch.setattr(scan_mod, "store_failure_to_db", fake_failure)
    monkeypatch.setattr(scan_mod, "store_report_to_db", fake_store)

    async def run():
        queue = ListQueue()
        await queue.put(start)
        results = []
        worker = asyncio.create_task(scan_mod.process_website(
            name=0, ace_config="", tags=[], browser=None, queue=queue, results=results, sites_done=set(),
            currently_processing=set(), limits={"max_pages": 10, "max_depth": 5, "crawl_delay": 0},
            depths={start: 0}, website_obj=object(), app=object(),
        ))
        await queue.join()
        await queue.put(None)
        await worker
        return results

    return [r.url for r in asyncio.run(run())], failures


NOT_A_PAGE = {"error": "Not a web page (text/plain)", "not_a_page": True}


def test_linked_file_is_skipped_and_the_crawl_continues(monkeypatch):
    root = "https://example.com/"
    results, failures = _crawl(monkeypatch, {
        root: {"links": [root + "kerberize", root + "tools.html"]},
        root + "kerberize": NOT_A_PAGE,
        root + "tools.html": {"links": []},
    }, root)
    # Not in the results, so the cleanup after the crawl drops a page recorded earlier.
    assert sorted(results) == [root, root + "tools.html"]
    assert failures == []


def test_start_page_that_is_not_a_page_is_recorded_as_failed(monkeypatch):
    root = "https://example.com/"
    results, failures = _crawl(monkeypatch, {root: NOT_A_PAGE}, root)
    assert results == [root]
    assert failures == [root]
