"""Native Chrome, exact five-asset offline Pages-style bundle; all API fixtures intercepted."""
import argparse
import hashlib
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import tempfile
import threading
from urllib.parse import urlsplit, unquote

from playwright.sync_api import sync_playwright, expect
from importlib.util import spec_from_file_location, module_from_spec
_spec = spec_from_file_location('fixture', Path(__file__).with_name('browser-smoke.py'))
_fixture = module_from_spec(_spec)
_spec.loader.exec_module(_fixture)
repo, fork = _fixture.repo, _fixture.fork

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ("index.html", "styles.css", "src/app.mjs", "src/core.mjs", "src/github.mjs")


def main():
    if not __debug__:
        raise RuntimeError('browser verification requires assertions enabled')
    parser = argparse.ArgumentParser()
    parser.add_argument("--chrome", required=True)
    parser.add_argument("--screenshot-dir", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="forklens-pages-") as directory:
        bundle = Path(directory) / "bundle"
        build = ["node", "scripts/pages-bundle.mjs", "--output", str(bundle)]
        result = subprocess.run(build, cwd=ROOT, check=True, capture_output=True, text=True)
        expected = [hashlib.sha256((ROOT/path).read_bytes()).hexdigest()+"  "+path for path in ASSETS]
        assert result.stdout.splitlines() == expected
        assert sorted(p.relative_to(bundle).as_posix() for p in bundle.rglob("*") if p.is_file()) == sorted(ASSETS)
        assert all((bundle/path).read_bytes()==(ROOT/path).read_bytes() for path in ASSETS)
        before = {path:(bundle/path).read_bytes() for path in ASSETS}
        assert subprocess.run(build, cwd=ROOT, capture_output=True).returncode != 0
        assert before == {path:(bundle/path).read_bytes() for path in ASSETS}

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                path = urlsplit(self.path).path
                rel = "index.html" if path == "/forklens/" else path.removeprefix("/forklens/")
                if not path.startswith("/forklens/") or rel not in ASSETS:
                    self.send_error(404)
                    return
                payload = (bundle / rel).read_bytes()
                self.send_response(200)
                types = {".html":"text/html", ".css":"text/css", ".mjs":"text/javascript"}
                self.send_header("Content-Type", types[Path(rel).suffix]+"; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)

            def log_message(self, *unused):
                pass

        server = ThreadingHTTPServer(("127.0.0.1",0),Handler)
        thread = threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        local = f"http://127.0.0.1:{server.server_port}"
        path = local+"/forklens/"
        calls, unexpected, errors = [], [], []
        held, held_forks, held_compare = [], [], []
        fault = None

        def reply(route, data, status=200, extra=None):
            headers={"Access-Control-Allow-Origin":local,
                     "Access-Control-Allow-Headers":"accept, x-github-api-version",
                     "Access-Control-Allow-Methods":"GET, OPTIONS",
                     "Access-Control-Expose-Headers":"X-RateLimit-Remaining, X-RateLimit-Reset",
                     "X-RateLimit-Remaining":"42","Content-Type":"application/json"}
            headers.update(extra or {})
            route.fulfill(status=status,headers=headers,body=json.dumps(data))

        def dispatch(route):
            req=route.request
            url=urlsplit(req.url)
            origin=url.scheme+"://"+url.netloc
            if origin==local:
                if not (url.path.startswith("/forklens/") and
                        (url.path=="/forklens/" or url.path.removeprefix("/forklens/") in ASSETS)):
                    unexpected.append(req.url)
                    route.abort()
                    return
                route.continue_()
                return
            if origin!="https://api.github.com":
                unexpected.append(req.url)
                route.abort()
                return
            if req.method=="OPTIONS":
                reply(route,{})
                return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            api=unquote(url.path)
            calls.append(api)
            if api=="/repos/acme/widgets":
                if fault in (403,429):
                    reply(route,{},fault,{"X-RateLimit-Remaining":"0","X-RateLimit-Reset":"1893456000"})
                elif fault=="hold":
                    held.append(route)
                else:
                    reply(route,repo("acme/widgets"))
            elif api=="/repos/acme/widgets/forks":
                if not held_forks:
                    held_forks.append(route)
                else:
                    reply(route,[fork("forker/widgets",2)])
            elif api=="/repos/forker/widgets":
                reply(route,fork("forker/widgets",2,default_branch="fork-main"))
            elif api=="/repos/acme/widgets/compare/acme:main...forker:fork-main":
                held_compare.append(route)
            else:
                unexpected.append(req.url)
                route.abort()

        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=[
                    "--disable-background-networking","--disable-component-update","--disable-default-apps",
                    "--no-first-run","--disable-sync"])
                context=browser.new_context(viewport={"width":1280,"height":900},color_scheme="light",
                                            permissions=["clipboard-read","clipboard-write"])
                context.route("**/*",dispatch)
                page=context.new_page()
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.goto(path+"?irrelevant=secret-fixture#repo=acme%2Fwidgets")
                expect(page.get_by_label("GitHub repository")).to_have_value("acme/widgets")
                expect(page.locator("#share-status")).to_contain_text("prefilled")
                expect(page.locator("#workspace")).to_be_hidden()
                expect(page.locator("#search")).to_have_text("Explore forks →")
                assert not calls
                page.get_by_role("button",name="Copy share link").click()
                expect(page.locator("#share-status")).to_have_text("Share link copied.")
                expected_url=path+"#repo=acme%2Fwidgets"
                expect(page.get_by_label("Share link (prefills a repository; does not explore)")).to_have_value(expected_url)
                assert page.evaluate("navigator.clipboard.readText()")==expected_url
                assert not calls
                page.get_by_role("button",name="Try an example").click()
                expect(page.get_by_label("GitHub repository")).to_have_value("octocat/Hello-World")
                expect(page.locator("#share-output")).to_be_hidden()
                assert not calls
                page.goto(path+"#repo=acme%2fwidgets")
                expect(page.locator("#share-status")).to_contain_text("invalid")
                assert not calls
                page.goto(expected_url)
                expect(page.get_by_label("GitHub repository")).to_have_value("acme/widgets")
                assert not calls
                page.get_by_role("button",name="Explore forks").click()
                expect(page.locator("#fork-list")).to_have_attribute("aria-busy","true")
                expect(page.locator("#fork-status")).to_contain_text("Loading fork page…")
                page.wait_for_timeout(100)
                assert len(held_forks)==1
                reply(held_forks[0],[fork("forker/widgets",2)])
                expect(page.locator("#loaded-count")).to_have_text("1 loaded")
                page.get_by_role("button",name="Compare forker/widgets").click()
                expect(page.locator("#compare-panel")).to_have_attribute("aria-busy","true")
                page.wait_for_timeout(100)
                assert len(held_compare)==1
                reply(held_compare[0],{"status":"ahead","ahead_by":1,"behind_by":0,"total_commits":1,
                                      "commits":[{"sha":"a"*40,"commit":{"message":"Synthetic commit"}}]})
                expect(page.locator("#compare-result")).to_be_visible()
                expect(page.locator("#head-branch")).to_have_text("fork-main")
                assert calls==["/repos/acme/widgets","/repos/acme/widgets/forks","/repos/acme/widgets",
                               "/repos/forker/widgets","/repos/acme/widgets/compare/acme:main...forker:fork-main"], calls
                expect(page.locator("#fork-list")).to_have_attribute("aria-busy","false")
                expect(page.locator("#compare-panel")).to_have_attribute("aria-busy","false")
                if args.screenshot_dir:
                    page.screenshot(path=str(args.screenshot_dir/"pages-desktop.png"),full_page=True)

                # Share navigation invalidates delayed prior work without a new request.
                fault="hold"
                page.get_by_role("button",name="Explore forks").click()
                expect(page.locator("#search-status")).to_contain_text("Checking")
                page.wait_for_timeout(100)
                assert len(held)==1
                n=len(calls)
                page.evaluate("location.hash='#repo=other%2Fproject'")
                expect(page.get_by_label("GitHub repository")).to_have_value("other/project")
                expect(page.locator("#workspace")).to_be_hidden()
                try: reply(held[0],repo("acme/widgets"))
                except Exception: pass
                page.wait_for_timeout(100)
                assert len(calls)==n
                expect(page.locator("#workspace")).to_be_hidden()

                for fault in (403,429):
                    page.evaluate("location.hash='#repo=acme%2Fwidgets'")
                    expect(page.get_by_label("GitHub repository")).to_have_value("acme/widgets")
                    n=len(calls)
                    page.get_by_role("button",name="Explore forks").click()
                    expect(page.locator("#search-error")).to_contain_text("rate limit reached")
                    expect(page.locator("#rate-status")).to_contain_text("0 requests remaining")
                    page.wait_for_timeout(100)
                    assert len(calls)==n+1
                fault=None
                page.get_by_role("button",name="Explore forks").click()
                expect(page.locator("#loaded-count")).to_have_text("1 loaded")

                # Actual dark/mobile CSS and keyboard focus; fallback via a
                # controlled unavailable clipboard, not the real OS clipboard.
                mobile=browser.new_context(viewport={"width":390,"height":844},color_scheme="dark")
                mobile.route("**/*",dispatch)
                mobile.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})")
                tab=mobile.new_page()
                tab.on("pageerror",lambda e:errors.append(str(e)))
                n=len(calls)
                tab.goto(expected_url)
                expect(tab.get_by_label("GitHub repository")).to_have_value("acme/widgets")
                tab.get_by_label("GitHub repository").focus()
                tab.keyboard.press("Tab")
                expect(tab.get_by_role("button",name="Explore forks")).to_be_focused()
                assert tab.locator("#search").evaluate("e=>getComputedStyle(e).outlineStyle")=="solid"
                tab.keyboard.press("Tab")
                expect(tab.get_by_role("button",name="Try an example")).to_be_focused()
                tab.keyboard.press("Tab")
                expect(tab.get_by_role("button",name="Copy share link")).to_be_focused()
                tab.keyboard.press("Enter")
                expect(tab.locator("#share-status")).to_contain_text("Clipboard unavailable")
                expect(tab.locator("#share-url")).to_be_focused()
                expect(tab.locator("#share-url")).to_have_value(expected_url)
                assert tab.locator("#share-url").evaluate("e=>e.selectionStart===0&&e.selectionEnd===e.value.length")
                assert tab.evaluate("getComputedStyle(document.body).backgroundColor")=="rgb(16, 25, 22)"
                assert tab.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert len(calls)==n
                if args.screenshot_dir:
                    tab.screenshot(path=str(args.screenshot_dir/"pages-mobile-dark.png"),full_page=True)
                assert not unexpected and not errors,(unexpected,errors)
                print(f"PASS Chrome {browser.version}: 5 exact static assets, local Pages subpath, prefill/example/copy zero GET; initial explore+compare 5 GET; stale navigation, 403/429 manual retry, dark/mobile/focus/clipboard fallback; {len(calls)} intercepted GET, zero external.")
                print("\n".join(expected))
                mobile.close()
                context.close()
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__=="__main__":
    main()
