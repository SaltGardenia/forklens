"""Native synthetic identity reconciliation; no live API."""
import argparse, json, subprocess
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
from urllib.parse import urlsplit, unquote, parse_qs
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec);spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork

def main():
    if not __debug__:raise RuntimeError("verification requires assertions")
    args_parser=argparse.ArgumentParser();args_parser.add_argument("--chrome",required=True);args=args_parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip();assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls=[];held=[];unexpected=[];errors=[];mode="exact";hold_compare=False
        target=fork("target/widgets",9999)
        compared={"status":"ahead","ahead_by":1,"behind_by":0,"total_commits":1,
            "commits":[{"sha":"a"*40,"commit":{"message":"Previous verified observation"}}]}
        def respond(route,data,status=200):
            route.fulfill(status=status,headers={"Access-Control-Allow-Origin":local,
             "Access-Control-Allow-Headers":"accept, x-github-api-version","Access-Control-Allow-Methods":"GET, OPTIONS",
             "Access-Control-Expose-Headers":"X-RateLimit-Remaining","X-RateLimit-Remaining":"42","Content-Type":"application/json"},
             body=json.dumps(data))
        def dispatch(route):
            req=route.request;url=urlsplit(req.url);origin=url.scheme+"://"+url.netloc
            if origin==local:route.continue_();return
            if origin!="https://api.github.com":unexpected.append(req.url);route.abort();return
            if req.method=="OPTIONS":respond(route,{});return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            path=unquote(url.path);page_no=int(parse_qs(url.query).get("page",["0"])[0]);calls.append((path,page_no))
            if path=="/repos/acme/widgets":
                r=repo("acme/widgets");r["forks_count"]=101;respond(route,r)
            elif path=="/repos/target/widgets":respond(route,target)
            elif path=="/repos/acme/widgets/compare/acme:main...target:main":
                if hold_compare:held.append(route)
                else:respond(route,compared)
            elif path=="/repos/acme/widgets/forks" and page_no==1:
                respond(route,[fork("owner"+str(i)+"/widgets",i+10) for i in range(100)])
            elif path=="/repos/acme/widgets/forks" and page_no==2:
                rows={"exact":[target],"replacement":[fork("target/widgets",9998)],"rename":[fork("renamed/widgets",9999)]}
                respond(route,rows[mode])
            else:unexpected.append(req.url);route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=["--disable-background-networking",
             "--disable-component-update","--disable-default-apps","--no-first-run","--disable-sync"])
            ctx=browser.new_context(viewport={"width":1280,"height":900});ctx.route("**/*",dispatch)
            page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)));page.goto(local)
            def lookup():
                n=len(calls);page.locator("#repository").fill("acme/widgets");page.locator("#search").click()
                expect(page.locator("#network-search")).to_be_visible();expect(page.locator("#network-search")).to_be_enabled()
                expect(page.locator("#loaded-count")).to_have_text("100 loaded")
                assert calls[n:]==[("/repos/acme/widgets",0),("/repos/acme/widgets/forks",1)]
                page.locator("#filter").fill("target");page.locator("#owner-lookup").click()
                expect(page.locator("#loaded-count")).to_have_text("100 loaded + 1 owner lookup")
                expect(page.get_by_role("button",name="Compare target/widgets")).to_be_enabled()
            def compare():
                page.get_by_role("button",name="Compare target/widgets").click()
                expect(page.locator("#compare-result")).to_be_visible()
                expect(page.locator("#export-json")).to_be_visible()
                expect(page.locator("#observed-status")).to_contain_text("1 of 101")
            lookup();compare();page.locator("#network-search").click()
            expect(page.locator("#loaded-count")).to_have_text("101 loaded")
            expect(page.locator("#export-json")).to_be_visible()
            expect(page.get_by_role("button",name="Compare target/widgets")).to_have_attribute("aria-pressed","true")
            expect(page.locator("#observed-status")).to_contain_text("1 of 101")
            expect(page.locator("#fork-error")).to_be_hidden()
            mode="replacement";lookup();compare();n=len(calls);page.locator("#network-search").click()
            expect(page.locator("#network-status")).to_contain_text("identity changed")
            expect(page.locator("#page-status")).to_contain_text("coverage is partial")
            expect(page.locator("#loaded-count")).to_have_text("100 loaded + 1 owner lookup")
            expect(page.locator("#compare-result")).to_be_hidden();expect(page.locator("#export-json")).to_be_hidden()
            expect(page.locator("#observed-status")).to_contain_text("0 of 101")
            expect(page.get_by_role("button",name="Compare target/widgets")).to_be_disabled()
            expect(page.locator("#owner-lookup")).to_be_disabled();expect(page.locator("#network-search")).to_be_disabled()
            assert calls[n:]==[("/repos/acme/widgets/forks",2)]
            mode="rename";lookup();hold_compare=True
            page.get_by_role("button",name="Compare target/widgets").click()
            for _ in range(60):
                if held:break
                page.wait_for_timeout(50)
            assert held
            page.locator("#load-more").click()
            expect(page.locator("#page-status")).to_contain_text("coverage is partial")
            expect(page.locator("#compare-result")).to_be_hidden()
            expect(page.locator("#observed-status")).to_contain_text("0 of 101")
            try:respond(held[0],compared)
            except Exception:pass
            expect(page.locator("#compare-result")).to_be_hidden()
            expect(page.locator("#export-json")).to_be_hidden()
            expect(page.locator("#compare-again")).to_be_disabled()
            expect(page.get_by_role("button",name="Compare target/widgets")).to_be_disabled()
            assert not unexpected and not errors,(unexpected,errors)
            mode="exact";hold_compare=False;lookup();compare()
            browser.close()
        print(json.dumps({"passed":True,"synthetic_gets":len(calls),"exact_pair_preserve":True,
            "same_name_changed_id_hold":True,"same_id_changed_name_inflight_hold":True,
            "reset_recovery":True,"unexpected":len(unexpected),"page_errors":len(errors)}))
    finally:
        server.terminate();server.wait(timeout=10)

if __name__=="__main__":main()
