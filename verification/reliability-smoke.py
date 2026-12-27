"""Native reliability/limit/cancel synthetic acceptance; never live GitHub."""
import argparse,json,subprocess,time
from pathlib import Path
from urllib.parse import urlsplit,unquote,parse_qs
from importlib.util import spec_from_file_location,module_from_spec
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec);spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork
BASE="a"*40;HEAD="c"*40
def main():
    if not __debug__:raise RuntimeError("assertions required")
    parser=argparse.ArgumentParser();parser.add_argument("--chrome",required=True);args=parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip();assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls=[];held=[];unexpected=[];errors=[];mode="explore-zero"
        def respond(route,data,headers=None,status=200):
            h={"Access-Control-Allow-Origin":local,"Access-Control-Allow-Headers":"accept,x-github-api-version",
               "Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Expose-Headers":"X-RateLimit-Remaining,X-RateLimit-Reset,Retry-After,Link",
               "Content-Type":"application/json"}
            h.update({"X-RateLimit-Remaining":"42"} if headers is None else headers)
            route.fulfill(status=status,headers=h,body=json.dumps(data))
        def dispatch(route):
            req=route.request;url=urlsplit(req.url);origin=url.scheme+"://"+url.netloc
            if origin==local:route.continue_();return
            if origin!="https://api.github.com":unexpected.append(req.url);route.abort();return
            if req.method=="OPTIONS":respond(route,{});return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            path=unquote(url.path);params=parse_qs(url.query);calls.append((path,params.get("page",["-"])[0]))
            if path=="/repos/acme/widgets":
                r=repo("acme/widgets")
                if mode in ("explore-zero","chain-zero"):respond(route,r,{"X-RateLimit-Remaining":"0"})
                else:respond(route,r)
            elif path=="/repos/acme/widgets/forks":
                if mode=="batch-zero":
                    page=int(params["page"][0]);rows=[fork(f"user{i}/widgets",1000+i) for i in range((page-1)*100,page*100)]
                    respond(route,rows,{"X-RateLimit-Remaining":"0" if page==2 else "7","Link":'<https://example.invalid>; rel="next"'})
                else:respond(route,[fork("forker/widgets",2)],{})
            elif path=="/repos/forker/widgets":
                if mode=="retry-after":respond(route,{},{"Retry-After":"3"},429)
                else:respond(route,fork("forker/widgets",2),{})
            elif path=="/repos/acme/widgets/branches/main":respond(route,{"name":"main","commit":{"sha":BASE}})
            elif path=="/repos/forker/widgets/git/commits/"+HEAD:respond(route,{"sha":HEAD})
            elif path=="/repos/acme/widgets/compare/acme:main...forker:main":
                if mode in ("held","timeout"):held.append(route);return
                if mode=="offline":route.abort();return
                respond(route,{"status":"ahead","ahead_by":1,"behind_by":0,"total_commits":1,
                    "commits":[{"sha":HEAD,"commit":{"message":"fixture"}}]},{})
            elif path=="/repos/acme/widgets/compare/acme:"+BASE+"...forker:"+HEAD:
                page=int(params["page"][0]);count=20 if page==1 else 5
                if page==2 and mode=="page-held":held.append(route);return
                respond(route,{"status":"ahead","ahead_by":25,"behind_by":0,"total_commits":25,"base_commit":{"sha":BASE},
                  "commits":[{"sha":HEAD if page==2 and i==4 else format((page-1)*20+i+1,"040x"),
                  "commit":{"message":"fixture"}} for i in range(count)]})
            else:unexpected.append(req.url);route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=["--disable-background-networking",
                "--disable-component-update","--disable-default-apps","--no-first-run","--disable-sync"])
            ctx=browser.new_context(viewport={"width":390,"height":844});ctx.route("**/*",dispatch)
            pg=ctx.new_page();pg.on("pageerror",lambda e:errors.append(str(e)));pg.goto(local+"/#repo=acme%2Fwidgets")
            assert not calls
            rate=pg.locator("#rate-status");compare=pg.get_by_role("button",name="Compare forker/widgets");cancel=pg.locator("#compare-cancel")
            pg.locator("#search").click()
            expect(pg.locator("#network-status")).to_contain_text("First page not loaded")
            expect(rate).to_contain_text("Zero reported; reset unknown")
            assert calls==[("/repos/acme/widgets","-")]
            mode="ok";pg.locator("#load-more").click();expect(pg.locator("#loaded-count")).to_have_text("1 loaded")
            expect(rate).to_contain_text("Remaining unknown")
            pg.locator("#filter").fill("forker")
            mode="retry-after";n=len(calls);pg.locator("#owner-lookup").click()
            expect(pg.locator("#owner-status")).to_contain_text("rate limit")
            expect(rate).to_contain_text("retry after");expect(rate).to_contain_text("Known limit active")
            assert len(calls)==n+1
            mode="ok";pg.locator("#owner-lookup").click();expect(pg.locator("#owner-status")).to_contain_text("Known GitHub API rate limit")
            assert len(calls)==n+1
            pg.wait_for_timeout(3300);assert len(calls)==n+1
            pg.locator("#owner-lookup").click();expect(pg.locator("#owner-status")).to_contain_text("Verified direct fork")
            expect(rate).to_contain_text("Remaining unknown");assert len(calls)==n+2
            mode="chain-zero";n=len(calls);compare.click();expect(pg.locator("#compare-error")).to_contain_text("rate limit")
            assert calls[n:]==[("/repos/acme/widgets","-")]
            mode="held";n=len(calls);compare.click();expect(cancel).to_be_visible()
            for _ in range(100):
                if held:break
                pg.wait_for_timeout(30)
            assert held
            cancel.focus();pg.keyboard.press("Enter");expect(pg.locator("#compare-status")).to_contain_text("Comparison canceled")
            expect(cancel).to_be_hidden();expect(compare).to_be_focused();expect(pg.locator("#compare-result")).to_be_hidden()
            assert len(calls)-n==3
            try:respond(held[0],{})
            except Exception:pass
            expect(pg.locator("#compare-result")).to_be_hidden()
            mode="offline";n=len(calls);compare.click();expect(pg.locator("#compare-error")).to_contain_text("Unable to reach GitHub")
            assert len(calls)-n==3;expect(cancel).to_be_hidden()
            mode="timeout";n=len(calls);compare.click()
            expect(pg.locator("#compare-error")).to_contain_text("timed out",timeout=20000)
            expect(cancel).to_be_hidden();assert len(calls)-n==3
            mode="ok";compare.click();expect(pg.locator("#compare-result")).to_be_visible()
            pg.locator("#precise-controls summary").click();pg.get_by_label("Upstream ref type").select_option("branch")
            pg.get_by_label("Upstream branch or SHA").fill("main");pg.get_by_label("Fork ref type").select_option("sha")
            pg.get_by_label("Fork branch or SHA").fill(HEAD);compare.click()
            expect(pg.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(pg.locator("#compare-more")).to_be_enabled()
            mode="page-held";n=len(calls);pg.locator("#compare-more").click()
            for _ in range(100):
                if len(held)>=3:break
                pg.wait_for_timeout(30)
            assert len(held)>=3
            expect(pg.locator("#export-json")).to_be_disabled();cancel.click()
            expect(pg.locator("#compare-page-status")).to_contain_text("canceled")
            expect(pg.locator("#export-json")).to_be_enabled()
            expect(pg.locator("#commits-count")).to_have_text("20 of 25 reported")
            assert len(calls)-n==3
            mode="ok";pg.locator("#compare-more").click();expect(pg.locator("#commits-count")).to_have_text("25 of 25 reported")
            assert len(calls)-n==6
            mode="batch-zero";pg.locator("#search").click();expect(pg.locator("#loaded-count")).to_have_text("100 loaded")
            n=len(calls);pg.locator("#network-search").click()
            expect(pg.locator("#loaded-count")).to_have_text("200 loaded")
            expect(pg.locator("#network-status")).to_contain_text("rate budget exhausted")
            assert len(calls)==n+1,calls[n:]
            pg.locator("#load-more").click();expect(pg.locator("#loaded-count")).to_have_text("300 loaded")
            assert len(calls)==n+2,calls[n:]
            assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            assert not unexpected and not errors,(unexpected,errors)
            browser.close()
        print(json.dumps({"passed":True,"synthetic_gets":len(calls),"explore_zero":True,"unknown_display":True,
            "known_retry_wait":True,"chain_zero":True,"cancel_focus":True,"offline":True,"timeout":True,
            "pinned_cancel_retry":True,"batch_raw_zero":True,"mobile":True,"unexpected":len(unexpected),"page_errors":len(errors)}))
    finally:server.terminate();server.wait(timeout=10)
if __name__=="__main__":main()
