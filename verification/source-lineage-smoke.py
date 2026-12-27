"""Native synthetic fresh source lineage gate for all comparison paths."""
import argparse,json,subprocess
from pathlib import Path
from urllib.parse import urlsplit,unquote,parse_qs
from importlib.util import spec_from_file_location,module_from_spec
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec);spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork
BASE="a"*40;HEAD="c"*40
def info(id,name):return {"id":id,"full_name":name}
def main():
    if not __debug__:raise RuntimeError("assertions required")
    parser=argparse.ArgumentParser();parser.add_argument("--chrome",required=True);args=parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip();assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls=[];errors=[];unexpected=[];source="matching"
        def respond(route,data):
            route.fulfill(status=200,headers={"Access-Control-Allow-Origin":local,
                "Access-Control-Allow-Headers":"accept,x-github-api-version","Access-Control-Allow-Methods":"GET, OPTIONS",
                "Access-Control-Expose-Headers":"X-RateLimit-Remaining","X-RateLimit-Remaining":"42",
                "Content-Type":"application/json"},body=json.dumps(data))
        def detail():
            value=fork("renamed/different",2,source={"absent":None,"wrong":info(9,"other/root"),
                "partial":info(None,"acme/widgets")}.get(source,info(1,"acme/widgets")))
            if source=="parent-change":value["parent"]=info(8,"nested-parent/widgets")
            if source=="id-change":value["id"]=9
            if source=="name-change":value=fork("newname/different",2,source=info(1,"acme/widgets"))
            if source=="nonfork":value["fork"]=False
            if source=="missing-parent":value["parent"]=None
            return value
        def dispatch(route):
            req=route.request;url=urlsplit(req.url);origin=url.scheme+"://"+url.netloc
            if origin==local:route.continue_();return
            if origin!="https://api.github.com":unexpected.append(req.url);route.abort();return
            if req.method=="OPTIONS":respond(route,{});return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            path=unquote(url.path);calls.append(path)
            if path=="/repos/acme/widgets":
                r=repo("acme/widgets");r["forks_count"]=0;respond(route,r)
            elif path=="/repos/acme/widgets/forks":respond(route,[])
            elif path=="/repos/renamed/different":respond(route,detail())
            elif path=="/repos/acme/widgets/branches/main":respond(route,{"name":"main","commit":{"sha":BASE}})
            elif path=="/repos/renamed/different/git/commits/"+HEAD:respond(route,{"sha":HEAD})
            elif path=="/repos/acme/widgets/compare/acme:main...renamed:main":
                respond(route,{"status":"ahead","total_commits":1,"ahead_by":1,"behind_by":0,
                    "commits":[{"sha":HEAD,"commit":{"message":"fixture"}}]})
            elif path=="/repos/acme/widgets/compare/acme:"+BASE+"...renamed:"+HEAD:
                assert parse_qs(url.query)["page"]==["1"]
                respond(route,{"status":"ahead","total_commits":25,"ahead_by":25,"behind_by":0,"base_commit":{"sha":BASE},
                    "commits":[{"sha":format(i+1,"040x"),"commit":{"message":"fixture"}} for i in range(20)]})
            else:unexpected.append(req.url);route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=["--disable-background-networking",
             "--disable-component-update","--disable-default-apps","--no-first-run","--disable-sync"])
            ctx=browser.new_context(viewport={"width":1280,"height":900});ctx.route("**/*",dispatch)
            page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)));page.goto(local)
            def lookup():
                n=len(calls);page.locator("#repository").fill("acme/widgets");page.locator("#search").click()
                expect(page.locator("#owner-lookup")).to_be_visible();expect(page.locator("#owner-lookup")).to_be_enabled()
                page.locator("#filter").fill("renamed/different");page.locator("#owner-lookup").click()
                expect(page.locator("#owner-status")).to_contain_text("Verified direct fork")
                expect(page.get_by_role("button",name="Compare renamed/different")).to_be_enabled()
                assert calls[n:]==["/repos/acme/widgets","/repos/acme/widgets/forks","/repos/renamed/different"]
            def hold():
                expect(page.locator("#network-status")).to_contain_text("identity changed")
                expect(page.locator("#page-status")).to_contain_text("coverage is partial")
                expect(page.locator("#compare-result")).to_be_hidden();expect(page.locator("#export-json")).to_be_hidden()
                expect(page.locator("#compare-link")).not_to_have_attribute("href",__import__('re').compile(".+"))
                expect(page.locator("#observed-status")).to_contain_text("0 of 1")
                expect(page.get_by_role("button",name="Compare renamed/different")).to_be_disabled()
            def choose_precise():
                page.locator("#precise-controls summary").click()
                page.get_by_label("Upstream ref type").select_option("branch")
                page.get_by_label("Upstream branch or SHA").fill("main")
                page.get_by_label("Fork ref type").select_option("sha")
                page.get_by_label("Fork branch or SHA").fill(HEAD)
            lookup();source="absent";n=len(calls);page.get_by_role("button",name="Compare renamed/different").click()
            expect(page.locator("#compare-result")).to_be_visible();expect(page.locator("#export-json")).to_be_visible()
            assert len(calls)-n==3
            source="wrong";n=len(calls);page.get_by_role("button",name="Compare renamed/different").click();hold()
            assert calls[n:]==["/repos/acme/widgets","/repos/renamed/different"]
            source="matching";lookup();choose_precise();source="wrong"
            n=len(calls);page.get_by_role("button",name="Compare renamed/different").click();hold()
            assert calls[n:]==["/repos/acme/widgets","/repos/renamed/different"]
            source="matching";lookup();choose_precise()
            n=len(calls);page.get_by_role("button",name="Compare renamed/different").click()
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#export-json")).to_be_visible();assert len(calls)-n==5
            source="wrong";n=len(calls);page.locator("#compare-more").click();hold()
            assert calls[n:]==["/repos/acme/widgets","/repos/renamed/different"]
            # Every demonstrated identity loss invalidates a previously
            # verified pinned export, not merely the incoming page.
            for fault in ("parent-change","id-change","name-change","nonfork"):
                source="matching";lookup();choose_precise()
                page.get_by_role("button",name="Compare renamed/different").click()
                expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
                expect(page.locator("#export-json")).to_be_visible()
                source=fault;n=len(calls);page.locator("#compare-more").click();hold()
                assert calls[n:]==["/repos/acme/widgets","/repos/renamed/different"]
            # Missing parent evidence is unavailable, not known conflicting.
            # The historical first page remains, clearly blocked for further pages.
            source="matching";lookup();choose_precise();page.get_by_role("button",name="Compare renamed/different").click()
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#compare-more")).to_be_visible();expect(page.locator("#compare-more")).to_be_enabled()
            source="missing-parent";n=len(calls);page.locator("#compare-more").click()
            expect(page.locator("#compare-page-status")).to_contain_text("pagination blocked")
            expect(page.locator("#export-json")).to_be_visible();expect(page.locator("#compare-more")).to_be_hidden()
            with page.expect_download() as download:
                page.locator("#export-json").click()
            historical=json.loads(Path(download.value.path()).read_text(encoding="utf8"))
            assert historical["commitPreview"]["paginationBlocked"] is True
            assert historical["commitPreview"]["loaded"]==20
            assert calls[n:]==["/repos/acme/widgets","/repos/renamed/different"]
            assert not unexpected and not errors,(unexpected,errors)
            browser.close()
        print(json.dumps({"passed":True,"synthetic_gets":len(calls),"absent_source_positive":True,
          "default_conflict":True,"precise_conflict":True,"next_conflict_invalidates_export":True,"definitive_identity_parent_hold":True,"missing_parent_historical_block":True,
          "unexpected":len(unexpected),"page_errors":len(errors)}))
    finally:server.terminate();server.wait(timeout=10)
if __name__=="__main__":main()
