"""Actual native browser precise comparison, entirely intercepted synthetic GitHub."""
import argparse
from importlib.util import spec_from_file_location, module_from_spec
import json
import hashlib
import tempfile
from pathlib import Path
import subprocess
from urllib.parse import urlsplit, unquote, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec)
spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork
BASE="a"*40
HEAD="c"*40


def main():
    if not __debug__:
        raise RuntimeError("browser verification requires assertions enabled")
    parser=argparse.ArgumentParser()
    parser.add_argument("--chrome",required=True)
    parser.add_argument("--screenshot-dir",type=Path)
    args=parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,
                            stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip()
        assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls,external,errors,held=[],[],[],[]
        fault=None
        def respond(route,data):
            route.fulfill(status=200,headers={"Access-Control-Allow-Origin":local,
                "Access-Control-Allow-Headers":"accept, x-github-api-version","Access-Control-Allow-Methods":"GET, OPTIONS",
                "Content-Type":"application/json"},body=json.dumps(data))
        def comparison(page):
            total=25 if fault!="counts" or page==1 else 26
            count=20 if page==1 else 5
            entries=[{"sha":HEAD if page==2 and i==count-1 else format((page-1)*20+i+1,"040x"),
                      "commit":{"message":"Synthetic commit "+str((page-1)*20+i+1)}} for i in range(count)]
            if fault=="premature" and page==1:
                entries[0]["sha"]=HEAD
            if fault=="base-listed" and page==2:
                entries[0]["sha"]=BASE
            data={"base_commit":{"sha":BASE},"status":"ahead","ahead_by":total,"behind_by":0,"total_commits":total,"commits":entries}
            if page==1:
                data["files"]=[{"filename":"<img src=x onerror=alert(1)>"+str(i),"status":"modified",
                                "additions":i,"deletions":0,"patch":"Not included in export"} for i in range(31)]
            return data
        def dispatch(route):
            req=route.request
            url=urlsplit(req.url)
            origin=url.scheme+"://"+url.netloc
            if origin==local:
                route.continue_()
                return
            if origin!="https://api.github.com":
                external.append(req.url)
                route.abort()
                return
            if req.method=="OPTIONS":
                respond(route,{})
                return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            path=unquote(url.path)
            calls.append((path,parse_qs(url.query)))
            if path=="/repos/acme/widgets":
                respond(route,repo("acme/widgets"))
            elif path=="/repos/acme/widgets/forks":
                respond(route,[fork("forker/widgets",2)])
            elif path=="/repos/forker/widgets":
                respond(route,fork("forker/widgets",2))
            elif path=="/repos/acme/widgets/branches/release/v2":
                respond(route,{"name":"release/v2","commit":{"sha":BASE}})
            elif path=="/repos/forker/widgets/git/commits/"+HEAD:
                respond(route,{"sha":HEAD})
            elif path=="/repos/acme/widgets/compare/acme:"+BASE+"...forker:"+HEAD:
                params=parse_qs(url.query)
                assert params["per_page"]==["20"]
                page=int(params["page"][0])
                assert page in (1,2)
                if page==2 and fault=="hold":
                    held.append(route)
                else:
                    respond(route,comparison(page))
            else:
                external.append(req.url)
                route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=[
                "--disable-background-networking","--disable-component-update","--disable-default-apps",
                "--no-first-run","--disable-sync"])
            context=browser.new_context(viewport={"width":1280,"height":900},accept_downloads=True)
            context.add_init_script("""(()=>{const native=crypto.subtle.digest.bind(crypto.subtle);crypto.subtle.digest=async(...args)=>{const bytes=await native(...args);if(window.holdHandoffDigest)await new Promise(resolve=>window.releaseHandoffDigest=resolve);return bytes;};})()""")
            context.route("**/*",dispatch)
            page=context.new_page()
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(local+"/#repo=acme%2Fwidgets")
            expect(page.locator("#repository")).to_have_value("acme/widgets")
            assert not calls
            page.get_by_role("button",name="Explore forks").click()
            expect(page.locator("#loaded-count")).to_have_text("1 loaded")
            assert len(calls)==2
            page.locator("#precise-controls summary").click()
            page.get_by_label("Upstream ref type").select_option("branch")
            page.get_by_label("Upstream branch or SHA").fill("release/v2")
            page.get_by_label("Fork ref type").select_option("sha")
            page.get_by_label("Fork branch or SHA").fill(HEAD)
            assert len(calls)==2
            page.get_by_role("button",name="Compare forker/widgets").click()
            expect(page.locator("#compare-result")).to_be_visible()
            expect(page.locator("#base-branch")).to_have_text("release/v2 @ "+BASE)
            expect(page.locator("#head-branch")).to_have_text(HEAD+" @ "+HEAD)
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#file-count")).to_have_text("30 shown / 31 returned")
            expect(page.locator("#compare-files li")).to_have_count(30)
            expect(page.locator("#compare-files img")).to_have_count(0)
            expect(page.locator("#compare-files")).to_contain_text("<img src=x onerror=alert(1)>")
            expect(page.locator("#compare-link")).to_have_attribute("href","https://github.com/acme/widgets/compare/acme%3A"+BASE+"...forker%3A"+HEAD)
            assert [x[0] for x in calls[2:]]==["/repos/acme/widgets","/repos/forker/widgets",
                "/repos/acme/widgets/branches/release/v2","/repos/forker/widgets/git/commits/"+HEAD,
                "/repos/acme/widgets/compare/acme:"+BASE+"...forker:"+HEAD]
            assert len(calls)==7
            page.evaluate("window.holdHandoffDigest=true")
            page.locator("#handoff-prepare").click();page.wait_for_function("typeof window.releaseHandoffDigest === 'function'")
            expect(page.locator("#handoff-manifest")).to_be_disabled()
            page.get_by_role("button",name="Load next commit page").click()
            expect(page.locator("#commits-count")).to_have_text("25 of 25 reported")
            expect(page.locator("#compare-more")).to_be_hidden()
            expect(page.locator("#compare-page-status")).to_have_text("All reported commits returned.")
            assert len(calls)==10
            assert calls[-1][1]=={"per_page":["20"],"page":["2"]}
            page.evaluate("window.holdHandoffDigest=false;window.releaseHandoffDigest();delete window.releaseHandoffDigest")
            expect(page.locator("#handoff-status")).to_contain_text("Prepare an exact local handoff")
            expect(page.locator("#handoff-source")).to_be_disabled()
            with page.expect_download() as downloaded:
                page.get_by_role("button",name="Export JSON").click()
            download=downloaded.value
            original_bytes=Path(download.path()).read_bytes()
            report=json.loads(original_bytes)
            assert download.suggested_filename=="forklens-comparison.json"
            assert report["base"]["sha"]==BASE and report["head"]["sha"]==HEAD
            assert report["commitPreview"]["loaded"]==25 and report["commitPreview"]["completeWithinReportedTotal"]
            assert report["files"]["returned"]==31 and len(report["files"]["preview"])==30
            assert "patch" not in report["files"]["preview"][0]
            with page.expect_download() as downloaded:
                page.get_by_role("button",name="Export Markdown").click()
            markdown=Path(downloaded.value.path()).read_text(encoding="utf8")
            assert downloaded.value.suggested_filename=="forklens-comparison.md"
            assert all(line.startswith("    ") for line in markdown.splitlines()[4:])
            assert len(calls)==10
            page.locator("#handoff-prepare").click();expect(page.locator("#handoff-status")).to_contain_text("Handoff ready")
            with page.expect_download() as hsource:page.locator("#handoff-source").click()
            with page.expect_download() as hmanifest:page.locator("#handoff-manifest").click()
            source=Path(hsource.value.path()).read_bytes();manifest_bytes=Path(hmanifest.value.path()).read_bytes()
            manifest=json.loads(manifest_bytes);digest=hashlib.sha256(source).hexdigest()
            assert source==original_bytes and manifest=={"schema":"forklens.audit-handoff.v1","sourceDigest":digest,
                "base":{"repository":"acme/widgets","id":1,"sha":BASE},"head":{"repository":"forker/widgets","id":2,"sha":HEAD}}
            assert manifest_bytes==(json.dumps(manifest,indent=2)+"\n").encode("utf8")
            assert b"Synthetic commit" not in manifest_bytes and b"<img" not in manifest_bytes
            with tempfile.TemporaryDirectory() as temp:
                selected=Path(temp)/"comparison.json";selected.write_bytes(source)
                argv=["--export",str(selected.resolve()),"--digest",digest,"--base-repo","acme/widgets","--base-id","1","--base-sha",BASE,"--head-repo","forker/widgets","--head-id","2","--head-sha",HEAD]
                audit=subprocess.run(["node","prototypes/audit/cli.mjs",*argv],cwd=ROOT,capture_output=True,check=True,timeout=15)
                audit_json=json.loads(audit.stdout);assert audit_json["authority"]["readiness"]=="HOLD"
                ap=Path(temp)/"audit.json";ap.write_bytes(audit.stdout)
                verified=subprocess.run(["node","prototypes/audit/cli.mjs","--verify-audit",str(ap.resolve()),*argv],cwd=ROOT,capture_output=True,check=True,timeout=15)
                assert json.loads(verified.stdout)["source_binding_verified"] is True
                selected.write_bytes(source+b" ")
                invalid=subprocess.run(["node","prototypes/audit/cli.mjs",*argv],cwd=ROOT,capture_output=True,timeout=15)
                assert invalid.returncode!=0 and not invalid.stdout
            assert len(calls)==10
            page.evaluate("window.holdHandoffDigest=true")
            page.locator("#handoff-prepare").click();expect(page.locator("#handoff-status")).to_contain_text("Preparing")
            page.wait_for_function("typeof window.releaseHandoffDigest === 'function'")
            expect(page.locator("#handoff-source")).to_be_disabled()
            if args.screenshot_dir:
                page.screenshot(path=str(args.screenshot_dir/"precise-desktop.png"),full_page=True)

            # Ahead-only immutable sequence guards on current actual entrypoint.
            fault="premature"
            page.get_by_role("button",name="Compare selected fork").click()
            expect(page.locator("#compare-error")).to_contain_text("Pinned head appears before")
            expect(page.locator("#compare-result")).to_be_hidden()
            assert len(calls)==15
            page.evaluate("window.holdHandoffDigest=false;window.releaseHandoffDigest()")
            expect(page.locator("#handoff-source")).to_be_disabled();expect(page.locator("#handoff-manifest")).to_be_disabled()
            fault="base-listed"
            page.get_by_role("button",name="Compare selected fork").click()
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            page.get_by_role("button",name="Load next commit page").click()
            expect(page.locator("#compare-page-error")).to_contain_text("Pinned base appears")
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#compare-more")).to_be_hidden()
            expect(page.locator("#handoff-prepare")).to_be_disabled()
            assert len(calls)==23

            # Contradictory provider totals block subsequent paging rather than
            # replacing the prior verified first page or permitting repeated calls.
            fault="counts"
            page.get_by_role("button",name="Compare selected fork").click()
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            page.get_by_role("button",name="Load next commit page").click()
            expect(page.locator("#compare-page-error")).to_contain_text("counts changed")
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#compare-more")).to_be_hidden()
            assert len(calls)==31
            fault="hold"
            page.get_by_role("button",name="Compare selected fork").click()
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            page.get_by_role("button",name="Load next commit page").click()
            page.wait_for_timeout(120)
            assert len(held)==1
            page.get_by_label("Fork branch or SHA").fill("b"*40)
            expect(page.locator("#compare-result")).to_be_hidden()
            try:respond(held[0],comparison(2))
            except Exception:pass
            expect(page.locator("#compare-result")).to_be_hidden()
            expect(page.locator("#export-json")).to_be_hidden()
            n=len(calls)
            page.get_by_label("Upstream branch or SHA").fill("bad..name")
            page.get_by_role("button",name="Compare selected fork").click()
            expect(page.locator("#compare-error")).to_contain_text("valid branch")
            assert len(calls)==n
            page.set_viewport_size({"width":390,"height":844})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if args.screenshot_dir:
                page.screenshot(path=str(args.screenshot_dir/"precise-mobile.png"),full_page=True)
            assert not external and not errors,(external,errors)
            print(f"PASS Chrome {browser.version}: typed refs zero GET until selection; 5 precise GET, 3 pinned-page GET; exact refs and 25/25, 30/31 file preview, JSON/Markdown and exact audit handoff downloads no request, actual CLI HOLD roundtrip/tamper refusal and stale digest invalidation, premature HEAD/base-list/count HOLD, stale page invalidation, invalid input zero GET, mobile no overflow. {len(calls)} synthetic GET, zero external page requests.")
            context.close()
            browser.close()
    finally:
        server.terminate()
        try: server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait(timeout=10)


if __name__=="__main__":
    main()
