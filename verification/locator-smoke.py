"""Native exact locator synthetic controls; no live provider requests."""
import argparse,json,subprocess
from pathlib import Path
from urllib.parse import urlsplit,unquote
from importlib.util import spec_from_file_location,module_from_spec
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec);spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork
def info(id,name):return {"id":id,"full_name":name}
def main():
    if not __debug__:raise RuntimeError("assertions required")
    parser=argparse.ArgumentParser();parser.add_argument("--chrome",required=True);args=parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip();assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls=[];errors=[];unexpected=[];mode="direct"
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
            path=unquote(url.path);calls.append(path)
            if path=="/repos/acme/widgets":
                r=repo("acme/widgets");r["forks_count"]=0;respond(route,r)
            elif path=="/repos/selected/widgets":
                r=fork("selected/widgets",5,source=info(1,"acme/widgets"));r["forks_count"]=0;respond(route,r)
            elif path in ["/repos/acme/widgets/forks","/repos/selected/widgets/forks"]:respond(route,[])
            elif path=="/repos/renamed/different":
                parent=info(1,"acme/widgets") if mode=="direct" else info(9,"intermediate/widgets")
                respond(route,fork("renamed/different",2,parent=parent,source=info(1,"acme/widgets")))
            elif path=="/repos/nested/different":
                respond(route,fork("nested/different",3,parent=info(9,"intermediate/widgets"),source=info(1,"acme/widgets")))
            elif path=="/repos/conflict/widgets":
                respond(route,fork("conflict/widgets",4,parent=info(1,"acme/widgets"),source=info(8,"other/root")))
            elif path=="/repos/unknown/widgets":
                respond(route,fork("unknown/widgets",7,parent=info(9,"intermediate/widgets"),source=None))
            else:unexpected.append(req.url);route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=["--disable-background-networking",
                "--disable-component-update","--disable-default-apps","--no-first-run","--disable-sync"])
            ctx=browser.new_context(viewport={"width":390,"height":844});ctx.route("**/*",dispatch)
            page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)));page.goto(local)
            filt=page.locator("#filter");button=page.locator("#owner-lookup");status=page.locator("#owner-status");link=page.locator("#locator-link")
            def explore(name):
                n=len(calls);page.locator("#repository").fill(name);page.locator("#search").click()
                expect(button).to_be_visible();expect(button).to_be_enabled()
                expect(page.locator("#repo-link")).to_have_text(name)
                assert calls[n:]==["/repos/"+name,"/repos/"+name+"/forks"],calls[n:]
            def lookup(value,expected,path):
                n=len(calls);filt.fill(value);assert len(calls)==n
                button.focus();page.keyboard.press("Enter")
                expect(status).to_contain_text(expected)
                assert calls[n:]==[path],calls[n:]
            explore("acme/widgets")
            lookup("https://github.com/renamed/different","Verified direct fork","/repos/renamed/different")
            expect(filt).to_have_value("renamed/different")
            expect(page.get_by_role("button",name="Compare renamed/different")).to_be_enabled()
            expect(link).to_have_attribute("href","https://github.com/renamed/different")
            expect(page.locator("#loaded-count")).to_have_text("0 loaded + 1 owner lookup")
            lookup("nested/different","nested candidate","/repos/nested/different")
            expect(link).to_have_attribute("href","https://github.com/nested/different")
            expect(page.get_by_role("button",name="Compare nested/different")).to_have_count(0)
            expect(page.locator("#loaded-count")).to_have_text("0 loaded + 1 owner lookup")
            lookup("unknown","Source identity unavailable","/repos/unknown/widgets");expect(link).to_be_hidden()
            n=len(calls);filt.fill("https://evil.invalid/owner/repo");button.click()
            expect(status).to_contain_text("exact GitHub username");assert len(calls)==n
            # Same exact previously verified pair now reports non-direct lineage.
            mode="nested";filt.fill("renamed/different");button.click()
            expect(page.locator("#network-status")).to_contain_text("identity changed")
            expect(page.get_by_role("button",name="Compare renamed/different")).to_be_disabled()
            expect(link).to_be_hidden()
            explore("selected/widgets")
            lookup("nested/different","Reported same root","/repos/nested/different")
            expect(page.get_by_role("button",name="Compare nested/different")).to_have_count(0)
            explore("acme/widgets")
            n=len(calls);filt.fill("conflict");button.click()
            expect(page.locator("#network-status")).to_contain_text("identity changed")
            expect(button).to_be_disabled();assert calls[n:]==["/repos/conflict/widgets"]
            assert not unexpected and not errors,(unexpected,errors)
            browser.close()
        print(json.dumps({"passed":True,"synthetic_gets":len(calls),"renamed_direct":True,"nested_candidate":True,
            "same_root_non_descendant":True,"unknown_source":True,"source_conflict_hold":True,
            "changed_lineage_hold":True,"keyboard":True,"unexpected":len(unexpected),"page_errors":len(errors)}))
    finally:server.terminate();server.wait(timeout=10)
if __name__=="__main__":main()
