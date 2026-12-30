#!/usr/bin/env python3
"""Press every button of an emulator, in every sample state, and name the ones that do nothing, break or show a code word.

    python3 tools/press_every_button.py support-own 0      (even states)      … 1  (odd states)

It wants the built page (node web/build.mjs) and Playwright. """
import json,os,re,sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
page,half=sys.argv[1],int(sys.argv[2]); out={}; texts={}
SEL="#screen button:not([disabled]), #screen a[data-act], #screen summary, #screen [data-act]:not(button):not(input):not(select)"
SNAP="()=>{const s=document.querySelector('#screen');return s.innerHTML+'|'+[...s.querySelectorAll('input,textarea,select')].map(e=>e.value+e.checked).join('|')+'|'+document.querySelectorAll('dialog[open],[role=dialog]').length+'|'+document.body.className+document.body.childElementCount+'|'+(document.activeElement?document.activeElement.id+document.activeElement.className+document.activeElement.tagName:'')}"
KEY="(e)=>(e.dataset.act||'')+'~'+(e.getAttribute('aria-label')||e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,60)+'~'+(e.getAttribute('aria-pressed')||e.getAttribute('aria-current')||'')+'~'+(e.tagName)"
with sync_playwright() as p:
    b=p.chromium.launch(); err=[]; m=re.search(r'const STAGES[^=]*= (\[[\s\S]*?\])',open(f'{ROOT}/web/emulators/{page}/app.ts').read()); STG=json.loads(m.group(1))
    def fresh():
        pg=b.new_page(viewport={'width':1280,'height':1000}); pg.on('pageerror',lambda e:err.append(str(e)[:200])); pg.on('dialog',lambda d:d.dismiss())
        pg.add_init_script("window.__p=0;window.print=()=>{window.__p++};const o=URL.createObjectURL;URL.createObjectURL=function(x){window.__p++;return o.call(URL,x)};const ck=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){window.__p++;if(this.type!=='file')ck.call(this)};const wo=window.open;window.open=function(){window.__p++;return null}")
        pg.goto(f'file://{ROOT}/web/emulators/dist/lynkomni-{page}.html'); pg.wait_for_timeout(1800); return pg
    pg=fresh(); n=pg.evaluate("()=>document.querySelectorAll('#stateButtons button').length"); done=set()
    names=pg.evaluate("()=>[...document.querySelectorAll('#stateButtons button')].map(b=>b.textContent.trim())")
    PINS={'lead_sets_up':'1357','emails_set_aside':'1357','team_board':'1357','practice_to_read':'1357','change_tried':'1357','new_problem_lead':'1357','in_danger':'8024'}
    names2=names
    def stage(i):
        global names, pg
        if page=='support-desk' and STG[i]=='signed_in': pg.close(); pg=fresh()      # signing in again keeps one's own work, so start anew
        pg.evaluate("(i)=>document.querySelectorAll('#stateButtons button')[i].click()",i); pg.wait_for_timeout(60)
        if page=='support-desk' and STG[i] not in('lock_screen','duress'):
            for d in PINS.get(STG[i],'2468'):
                if not pg.evaluate("(d)=>{const k=[...document.querySelectorAll('#screen button')].find(b=>b.textContent.trim()===d&&b.offsetParent);if(!k)return false;k.click();return true}",d): break
                pg.wait_for_timeout(30)
            pg.wait_for_timeout(100)
    for i in range(half,n,2):
        stage(i); texts[names[i]]=pg.evaluate("()=>document.querySelector('#screen').innerText")
        keys=pg.evaluate(f"(q)=>[...document.querySelectorAll(q)].filter(e=>e.offsetParent!==null).map({KEY})",SEL)
        for j,k in enumerate(keys):
            kk=re.sub(r'LO[A-Z]+-[\d-]+|\d+','#',k)
            if kk in done: continue
            done.add(kk); stage(i); err.clear()
            before=pg.evaluate(SNAP); pb=pg.evaluate("window.__p")
            ok=pg.evaluate(f"([q,j])=>{{const e=[...document.querySelectorAll(q)].filter(e=>e.offsetParent!==null)[j]; if(!e) return false; e.focus&&e.focus(); return true}}",[SEL,j])
            if not ok: out.setdefault(names[i],[]).append(['GONE',k]); continue
            before=pg.evaluate(SNAP)
            pg.evaluate(f"([q,j])=>{{[...document.querySelectorAll(q)].filter(e=>e.offsetParent!==null)[j].click()}}",[SEL,j]); pg.wait_for_timeout(90)
            try: after=pg.evaluate(SNAP); pa=pg.evaluate("window.__p")
            except Exception as x: out.setdefault(names[i],[]).append(['LEFT',k,str(x)[:80]]); pg=fresh(); continue
            if err: out.setdefault(names[i],[]).append(['ERR',k,err[0]]); pg.close(); pg=fresh()
            elif after==before and pa==pb and '~true~' not in k and '~page~' not in k: out.setdefault(names[i],[]).append(['NOTHING',k])
            if '#' in after and re.search(r'>(oh[a-z]|olv|olb|ow[a-z]|sup|slv)_[a-z_]+<',after): out.setdefault(names[i],[]).append(['RAWWORD',k,re.search(r'>((oh[a-z]|olv|olb|ow[a-z]|sup|slv)_[a-z_]+)<',after).group(1)])
json.dump([out,texts,len(done)],open(f'{os.environ.get('OUT','/tmp')}/press-{page}-{half}.json','w')); print(page,half,len(done),{k:len(v) for k,v in out.items()})
