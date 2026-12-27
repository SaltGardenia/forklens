"""Deterministic native large-network synthetic stress; no real GitHub API."""
import argparse, json, time, subprocess
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from importlib.util import spec_from_file_location,module_from_spec
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec);spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork

def main():
    if not __debug__:raise RuntimeError("assertions required")
    parser=argparse.ArgumentParser();parser.add_argument("--chrome",required=True)
    parser.add_argument("--pages",type=int,default=500)
    parser.add_argument("--deadline",type=int,default=240)
    parser.add_argument("--output",type=Path,required=True);opts=parser.parse_args()
    assert (opts.pages==500 or (11<=opts.pages<=491 and (opts.pages-1)%10==0)) and 1<=opts.deadline<=300 and not opts.output.exists()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,
        stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip();assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls=[];unexpected=[];errors=[];batches=[]
        def respond(route,data):
            route.fulfill(status=200,headers={"Access-Control-Allow-Origin":local,
                "Access-Control-Allow-Headers":"accept,x-github-api-version","Access-Control-Allow-Methods":"GET, OPTIONS",
                "Access-Control-Expose-Headers":"X-RateLimit-Remaining","X-RateLimit-Remaining":"42",
                "Content-Type":"application/json"},body=json.dumps(data))
        def dispatch(route):
            req=route.request;url=urlsplit(req.url);origin=url.scheme+"://"+url.netloc
            if origin==local:route.continue_();return
            if origin!="https://api.github.com":unexpected.append(req.url);route.abort();return
            if req.method=="OPTIONS":respond(route,{});return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            if url.path=="/repos/acme/widgets":
                calls.append(0);r=repo("acme/widgets");r["forks_count"]=opts.pages*100;respond(route,r);return
            assert url.path=="/repos/acme/widgets/forks"
            page=int(parse_qs(url.query)["page"][0]);assert page==len(calls)
            calls.append(page)
            assert page<=opts.pages
            rows=[fork("owner"+str((page-1)*100+i).zfill(6)+"/widgets",(page-1)*100+i+10,
                 stargazers_count=(page+i)%137,pushed_at="2026-01-01T00:00:00Z",
                 description="fixture cluster "+str(i%11)) for i in range(100)]
            respond(route,rows)
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=opts.chrome,headless=True,args=["--disable-background-networking",
                "--disable-component-update","--disable-default-apps","--no-first-run","--disable-sync"])
            ctx=browser.new_context(viewport={"width":430,"height":900});ctx.route("**/*",dispatch);pg=ctx.new_page()
            pg.on("pageerror",lambda e:errors.append(str(e)));pg.goto(local+"/#repo=acme%2Fwidgets")
            assert not calls
            cdp=ctx.new_cdp_session(pg);cdp.send("Performance.enable")
            def metrics():
                return {x["name"]:x["value"] for x in cdp.send("Performance.getMetrics")["metrics"]
                        if x["name"] in ["JSHeapUsedSize","JSHeapTotalSize","Nodes","TaskDuration","ScriptDuration"]}
            start=time.perf_counter();deadline=start+opts.deadline
            def remaining_ms():
                remaining=round((deadline-time.perf_counter())*1000)
                if remaining<=0:raise TimeoutError("global native stress deadline exceeded")
                return min(remaining,120000)
            pg.locator("#search").click(timeout=remaining_ms())
            expect(pg.locator("#loaded-count")).to_have_text("100 loaded");expect(pg.locator("#network-search")).to_be_enabled()
            initial=metrics();loaded=1
            while loaded<opts.pages:
                # The actual app has a ten-page per-click batch; the final
                # fixture only runs at full cap or exact whole ten batches.
                budget=min(10,opts.pages-loaded)
                t=time.perf_counter();pg.locator("#network-search").click(timeout=remaining_ms());loaded+=budget
                expect(pg.locator("#loaded-count")).to_have_text(f"{loaded*100:,} loaded",timeout=remaining_ms())
                if loaded<500:expect(pg.locator("#network-search")).to_be_enabled(timeout=remaining_ms())
                else:expect(pg.locator("#network-search")).to_be_disabled(timeout=remaining_ms())
                expect(pg.locator("#fork-list > li")).to_have_count(200,timeout=remaining_ms())
                batches.append({"page":loaded,"ms":round((time.perf_counter()-t)*1000,2),**metrics()})
            full=metrics();n=len(calls)
            t=time.perf_counter();pg.locator("#filter").fill("owner"+str(opts.pages*100-1).zfill(6),timeout=remaining_ms())
            expect(pg.locator("#fork-list > li")).to_have_count(1)
            expect(pg.locator("#result-status")).to_contain_text("1 of 1")
            search_ms=round((time.perf_counter()-t)*1000,2)
            t=time.perf_counter();pg.locator("#filter").fill("",timeout=remaining_ms());expect(pg.locator("#fork-list > li")).to_have_count(200,timeout=remaining_ms())
            reset_ms=round((time.perf_counter()-t)*1000,2)
            t=time.perf_counter();pg.locator("#result-next").click(timeout=remaining_ms());expect(pg.locator("#result-status")).to_contain_text("201")
            next_ms=round((time.perf_counter()-t)*1000,2)
            assert len(calls)==n==opts.pages+1 and calls==list(range(opts.pages+1)) and not unexpected and not errors
            assert pg.locator("#fork-list > li").count()==200
            result={"browser":browser.version,"pages":opts.pages,"retained":opts.pages*100,"get_count":len(calls),
              "deadline_seconds":opts.deadline,"elapsed_seconds":round(time.perf_counter()-start,3),"initial":initial,"full":full,"batches":batches,
              "late_filter_ms":search_ms,"clear_filter_ms":reset_ms,"local_next_ms":next_ms,"rendered":200,
              "unexpected":len(unexpected),"page_errors":len(errors)}
            opts.output.write_bytes((json.dumps(result,indent=2)+"\n").encode("utf8"))
            print(json.dumps({k:v for k,v in result.items() if k!="batches"}))
            browser.close()
    finally:server.terminate();server.wait(timeout=10)

if __name__=="__main__":main()
