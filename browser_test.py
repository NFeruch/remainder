"""Optional local real-renderer smoke test (no connection to ChatGPT).
Run with: python browser_test.py
Requires Playwright and its installed Chromium, or CHROMIUM_PATH.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
with sync_playwright() as p:
    options = {"args": ["--no-sandbox"]}
    if os.environ.get("CHROMIUM_PATH"):
        options["executable_path"] = os.environ["CHROMIUM_PATH"]
    b = p.chromium.launch(**options)
    page = b.new_page(viewport={"width": 1280, "height": 900})
    page.set_content("""<header id="page-header" style="position:fixed;top:8px;right:16px;display:flex;gap:4px"><button style="width:40px;height:36px" aria-label="Share">A</button><button style="width:40px;height:36px">B</button></header><main><div class="thread-scroll-container">
    <div data-turn-key="old"><div data-chatgpt-search-unit-key="old:0:user" data-accepted-prompt-id="old">
    <div data-user-message-bubble="true">hello</div></div></div></div>
    <form><div contenteditable="true" data-composer-markdown aria-label="Ask ChatGPT"></div>
    <button type="button" data-testid="send-button">Send</button></form></main>""")
    page.evaluate("""()=>{const orig=Element.prototype.attachShadow;
      Element.prototype.attachShadow=function(o){const s=orig.call(this,o);
        if(this.hasAttribute('data-cm-extension-panel'))window.cmShadow=s;return s};
      window.fakeLocation={pathname:'/c/test',assign(url){this.assigned=url}};
      const data=new Map();window.fakeSession={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
      window.fakeCrypto={randomUUID:()=> 'browser-test-marker'};
    }""")
    for f in ["core.js","ledger.js","dom.js","tracker.js","handoff.js"]:
        page.add_script_tag(path=str(ROOT / f))
    page.evaluate("""()=>{const kv={};const storage={get:async k=>Array.isArray(k)?Object.fromEntries(k.map(x=>[x,kv[x]])):typeof k==='string'?{[k]:kv[k]}:{...k,...kv},set:async v=>Object.assign(kv,v)};
      const store=CMLedger.makeStore(storage);
      window.chrome={runtime:{id:'test',sendMessage:async m=>({ok:true,snapshot:await store.transact(m.path,m.operation)})},storage:{local:storage,onChanged:{addListener(){},removeListener(){}}}};
    }""")
    page.evaluate("(source)=>new Function('location','sessionStorage','crypto',source)(fakeLocation,fakeSession,fakeCrypto)", (ROOT / "content.js").read_text())
    page.wait_for_function("!cmShadow.querySelector('#reset').disabled && cmShadow.querySelector('#count').innerText.includes('tokens')")
    def rect(sel):
        return page.evaluate("(s)=>{const r=cmShadow.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}",sel)
    def click(sel):
        r=rect(sel)
        page.mouse.click(r["x"]+r["w"]/2,r["y"]+r["h"]/2)
    # Real CSS radius transition: 10% expansion without scaling text or stroke.
    click("#preferences")
    page.wait_for_function("!cmShadow.querySelector('#restore').hidden")
    r=rect("#restore")
    left=page.locator("#page-header button").first.bounding_box()
    assert abs(r["x"]+r["w"]+8-left["x"])<1 and abs(r["h"]-left["height"]*1.15)<1,(r,left)
    page.mouse.move(800,400)
    page.wait_for_timeout(200)
    geometry=lambda:page.evaluate("""()=>{const c=cmShadow.querySelector('#restoreArc'),t=cmShadow.querySelector('#restorePercent');const s=getComputedStyle(c);return [parseFloat(s.r),parseFloat(s.strokeWidth),getComputedStyle(t).fontSize]}""")
    normal=geometry()
    assert abs(normal[0]-16.75)<.005,normal
    page.mouse.move(r["x"]+r["w"]/2,r["y"]+r["h"]/2)
    page.wait_for_timeout(250)
    hovered=geometry()
    assert abs(normal[0]+normal[1]/2-18.15)<.005,normal
    assert abs(hovered[0]+hovered[1]/2-19.8)<.005,(normal,hovered)
    assert abs(normal[0]-normal[1]/2-15.35)<.005,normal
    assert hovered[1:]==normal[1:],(normal,hovered)
    click("#restore")
    page.wait_for_function("cmShadow.querySelector('#restore').hidden")
    for frac,dy in [(0.1,10),(0.9,10),(0.5,-10)]:
        g=rect(".grip");before=rect("section");x=g["x"]+g["w"]*frac;y=g["y"]+dy
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x-35,y-30,steps=5);page.mouse.up()
        after=rect("section");assert abs(after["x"]-before["x"]+35)<2,(g,before,after)
    # Select readout with a real browser selection, then force a ledger update.
    page.evaluate("""()=>{const node=cmShadow.querySelector('#count').firstChild;
      const sel=cmShadow.getSelection();const r=document.createRange();r.selectNodeContents(node);sel.removeAllRanges();sel.addRange(r);
      window.prior=sel.toString();if(!prior)throw Error('Selection did not start');
      const next=document.createElement('div');next.setAttribute('data-message-author-role','user');next.setAttribute('data-message-id','new');next.textContent='hello '.repeat(1000);document.querySelector('.thread-scroll-container').append(next);
    }""")
    page.wait_for_timeout(1000)
    assert page.evaluate("cmShadow.getSelection().toString()===prior")
    assert page.evaluate("cmShadow.querySelector('#count').innerText===prior")
    page.evaluate("cmShadow.getSelection().removeAllRanges()")
    page.wait_for_function("cmShadow.querySelector('#count').innerText!==prior")
    click("#dropdown");assert not page.evaluate("cmShadow.querySelector('#menu').hidden")
    click("#dropdown");assert page.evaluate("cmShadow.querySelector('#menu').hidden")
    click("#dropdown");click("#count");assert page.evaluate("cmShadow.querySelector('#menu').hidden")
    click("#dropdown");click("#summary")
    assert "Write a prompt on my behalf" in page.locator("[contenteditable]").inner_text()
    page.locator("[contenteditable]").fill("")
    page.wait_for_function("!cmShadow.querySelector('#transfer').disabled")
    # Simulate the reported site behavior: no submitted user node and no
    # generation indicator. It emits a rendered assistant reply with a marker.
    page.evaluate("""()=>document.querySelector('[data-testid="send-button"]').onclick=()=>{
      const box=document.querySelector('[contenteditable]'),marker=box.innerText.match(/\\[HANDOFF COMPLETE [^\\]]+\\]/)[0];box.innerText='';
      const response=document.createElement('div');response.setAttribute('data-chatgpt-search-unit-key','new:2:assistant');response.setAttribute('data-chatgpt-search-message-ids','reply');
      const body=document.createElement('div');body.setAttribute('data-response-body','');body.innerText='Verified summary\\n'+marker;response.append(body);
      document.querySelector('.thread-scroll-container').append(response);
    }""")
    click("#dropdown");click("#transfer")
    page.wait_for_function("fakeLocation.assigned==='https://chatgpt.com/'",timeout=15000)
    assert page.evaluate("JSON.parse(fakeSession.getItem(CMHandoff.KEY)).summary==='Verified summary'")
    # Check a short recovery notice fits on the same line.
    page.evaluate("""()=>{const q=s=>cmShadow.querySelector(s);
       q('#notice').hidden=false;q('#noticeText').innerText='Summary not detected.';
       q('#noticeActions').style.display='inline';q('#recovery').hidden=false;q('#dismiss').hidden=false;
    }""")
    assert page.evaluate("""()=>{const q=s=>cmShadow.querySelector(s).getBoundingClientRect();
      return Math.abs(q('#noticeText').top-q('#recovery').top)<3 && Math.abs(q('#recovery').top-q('#dismiss').top)<3;
    }""")
    print("PASS real renderer: progress ring, drag, selection persistence, dropdown, automatic summary, inline recovery")
    b.close()
