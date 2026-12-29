"""Johnny's twenty LynkMap tasks (MAP-01 to MAP-20) done on the real screen, by the same buttons a person presses, with the internet
switched off (MAP, owner 24 December 2026). ts/test/johnny_map.test.ts proves the engine with figures worked by hand; this proves that
each task can be done and is answered on the page. The town, the vehicles and the shops are samples. CI layout job."""
from tests.waits import until
import re
import math, os, re, sys, time, unittest

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, "web", "emulators", "dist", "lynkomni-map-app.html")


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class TwentyTasksOnTheScreen(unittest.TestCase):
    def test_every_task_is_done_and_answered_with_no_internet(self):
        done, errs = [], []

        def ok(task, passed, seen):
            done.append(task)
            with self.subTest(task):
                self.assertTrue(passed, f"{task}: {seen}")
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": 1100, "height": 900})
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(1200)
            ctx.set_offline(True)
            act=lambda a,w=500:(pg.evaluate("a=>{const e=document.querySelector(`#screen [data-act=\"${a}\"]`);if(!e)throw Error('no '+a);e.click()}",a),pg.wait_for_timeout(w))
            st=lambda k,w=900:(pg.evaluate("k=>document.querySelector(`#stateButtons [data-state=\"${k}\"]`).click()",k),pg.wait_for_timeout(w))
            txt=lambda q='.mp-body':pg.evaluate("q=>[...document.querySelectorAll('#screen '+q)].map(e=>e.innerText).join(' | ')",q).replace('\n',' / ')
            op=lambda i:pg.evaluate("i=>{document.querySelector(i).open=true}",i)
            def find(q): pg.fill('#mp-q',q); pg.wait_for_timeout(250); return txt('.mp-res')
            def ask(q): op('#mpAsk'); pg.fill('#mp-ask',q); act('map:asked',900); return txt('.mp-said')
            km=lambda s:float(re.search(r'([\d.,]+) km',s)[1].replace(',',''))
            # Trip cost by hand: 5.1 km at 8 litres for 100 km is 0.408 L; at KES 180 a litre that is KES 73.44.
            st('route'); act('map:mode:car'); op('#mpVehicle'); pg.fill('#mp-veh-price', '180'); act('map:vehicle')
            with self.subTest("trip cost"):
                self.assertIn("0.4 L, about KES 73.44", txt('#mpVehicle .mp-said').replace("\u00a0", " "))
            # 1
            st('explore'); a=txt(); st('guide',2500); g=txt('.mp-turn'); act('map:wrong',400); w=txt('.mp-says'); pg.wait_for_timeout(9000); w2=txt('.mp-says')+txt('.mp-turn'); ok('MAP-01','Map from' in a and g and 'Wrong turn' in w and 'New way found' in w2,(re.search('Map from[^/|]*',a)[0],g,w,w2))
            act('map:stop')
            # 2
            st('place'); op('#mpDoor'); pg.fill('#mp-name',"Grace's house"); pg.fill('#mp-mark','Behind the blue church'); act('map:save'); f=find('blu chruch'); act('map:hit:0',1200); pg.evaluate("[...document.querySelectorAll('#screen [data-act^=\"map:share:\"]')][0].click()"); pg.wait_for_timeout(300); s=txt('.mp-said'); ok('MAP-02',"Grace's house" in f and '#' in s,(f,s))
            # 3
            st('route'); act('map:mode:truck'); op('#mpVehicle'); pg.fill('#mp-veh-h','4.2'); pg.fill('#mp-veh-t','40'); act('map:vehicle'); t=txt(); ok('MAP-03','No height or weight limit is written' in t and pg.input_value('#mp-veh-h')=='4.2',t[-900:-600])
            # 4
            act('map:mode:motorbike'); m=txt('.mp-opt'); act('map:mode:car'); c=txt('.mp-opt'); mm=int(re.search(r'(\d+) min',m)[1]); cc=int(re.search(r'(\d+) min',c)[1]); ok('MAP-04',mm<=cc,(m,c))
            # 7
            op('#mpVehicle'); act('map:electric'); pg.fill('#mp-veh-batt','50'); pg.fill('#mp-veh-range','300'); act('map:vehicle'); e=txt('.mp-said'); k=km(txt('.mp-opt')); want=math.floor(50-k/300*100); pg.fill('#mp-veh-batt','11'); pg.fill('#mp-veh-range','60'); act('map:vehicle'); e2=txt('.mp-said'); ok('MAP-07',f'{want}%' in e and 'not enough' in e2,(k,want,e,e2)); act('map:electric')
            # 5
            st('guide',2500); act('map:flood',1500); n=txt('.mp-says'); pg.wait_for_timeout(2500); ok('MAP-05','flood' in n and 'New way' in n,(n,txt('.mp-says')))
            # 8
            act('map:dark',2500); d=txt('.mp-says'); act('map:dark',1500); ok('MAP-08','No satellites' in d,d)
            # 9
            act('map:false',1600); x=txt('.mp-says'); ok('MAP-09','cannot be right' in x,x); act('map:stop')
            # 6
            st('day',2500); d2=txt(); act('map:w-vans:3',1500); d3=txt(); all9=lambda s:sorted(set(re.findall(r'Stop (\d+)',s))); late=[]
            for a1,b1,t1 in re.findall(r'Promised: ([\d:]+ [AP]M) to ([\d:]+ [AP]M) / ([\d:]+ [AP]M)',d3):
                z=lambda s:(int(s[:2])%12+(12 if 'PM' in s else 0))*60+int(s[3:5])
                if (z(t1)-z(a1))%1440>(z(b1)-z(a1))%1440: late.append((a1,b1,t1))
            ok('MAP-06',len(all9(d3))==9 and not late,(all9(d3),'late',late,re.findall(r'[\d.]+ km, back at [\d:]+ [AP]M',d3)))
            # 10
            st('explore'); got=[]
            for q in ('-1.284100, 36.821900',"1°17′02.76″S 36°49′18.84″E",'6GCRPR8C+9Q'): find(q); act('map:hit:0',900); got.append(re.search(r'Decimal[^/]*/ ([^/]+)',txt())[1].strip() if 'Decimal' in txt() else txt()[:120])
            sixth=re.search(r'(\d+[A-Z] [A-Z]{2} \d+ \d+)',txt()); 
            if sixth: find(sixth[1]); act('map:hit:0',900); got.append(txt()[:160])
            ok('MAP-10',len(got)==4,got)
            # 11, 12
            st('border',2500); bo=txt(); ok('MAP-11','Border' in bo or 'border' in bo,re.findall(r'(?:Now in|You are)[^/]*',bo)+re.findall(r'[^/]*(?:close|border)[^/]*',bo)[:3])
            st('explore'); y=ask('From Apia to Pago Pago'); ok('MAP-12','24' in y or 'day' in y,y)
            # 13
            st('team',1500); act('map:w-many:' if pg.locator('#screen [data-act="map:w-many:"]').count() else 'map:w-many',600); t0=pg.evaluate("performance.now()"); act('map:out',1500); [act('map:out',700) for _ in range(8)]; sn=txt('#mpSeen'); ok('MAP-13',int(re.sub(r'\D','',sn))==100000,sn); act('map:w-many',300); st('track')
            # 14
            act('map:unit:a',900); pg.evaluate("()=>{const r=document.querySelector('#mp-replay');r.value=500;r.dispatchEvent(new Event('input',{bubbles:true}))}"); pg.wait_for_timeout(300); u=txt('#mpUnit'); st('check',1500); ch=txt(); ok('MAP-14','at the door from' in ch and u,(re.search(r'[^/]*at the door[^/]*',ch)[0],u[:120]))
            ok('MAP-15','20 min late' in ch,re.search(r'[^/]*late[^/]*',ch)[0]); ok('MAP-17','60 L' in ch and '12 min' in ch,re.search(r'[^/]*fuel gone[^/]*',ch)[0])
            # 20
            pg.evaluate("[...document.querySelectorAll('#screen [data-act^=\"map:w-yes:\"]')][0].click()"); pg.wait_for_timeout(300); y1=txt(); pg.evaluate("[...document.querySelectorAll('#screen [data-act^=\"map:w-unfix:\"]')][0].click()"); pg.wait_for_timeout(300); st('changes'); y2=txt(); ok('MAP-20','Safi Shop Eastleigh' in y1 and 'Changed' in y2,(y1[-160:],y2[:160]))
            # 16
            st('track'); op('#mpParcel'); pa=txt('#mpParcel'); ok('MAP-16',pa.count('–')==3,pa)
            # 18
            st('guide',600); act('map:stop'); st('route'); act('map:mode:walk'); wk=txt('.mp-steps'); act('map:mode:wheelchair'); wh=txt('.mp-steps')+txt('p[role=status]'); ok('MAP-18',wk and 'steps' not in wh.lower(),(wk[:200],wh[:200]))
            # 19
            st('explore'); op('#mpNear'); act('map:near:clinic'); h=txt('#mpNear'); lines=pg.evaluate("[...document.querySelectorAll('#screen .mp-text')].map(e=>e.innerText.length)"); ok('MAP-19','Open now' in h and all(l<=160 for l in lines),(lines,h[:600]))
            b.close()
        self.assertEqual(errs, [])
        self.assertEqual(len(set(done)), 20)


@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class WhenLocationIsOff(unittest.TestCase):
    """MAP-21 on the real screen: with location off everything but guidance works and nothing is asked; each reason has its own words; the
    real position guides, and a rough one never does. Positions are given to the browser as a phone would."""
    def page(self, b, geo=None, allow=True):
        c = b.new_context(viewport={"width": 1100, "height": 900}, permissions=["geolocation"] if allow and geo else [], geolocation=geo); c.set_offline(True)
        pg = c.new_page(); pg.goto(PAGE.as_uri() if hasattr(PAGE, "as_uri") else "file://" + str(PAGE)); pg.wait_for_selector("#screen .mp-body h2"); pg.wait_for_timeout(600)
        act = lambda a: (pg.evaluate("a=>document.querySelector(`#screen [data-act=\"${a}\"]`).click()", a), pg.wait_for_timeout(500))
        txt = lambda q: " ".join(pg.evaluate("q=>[...document.querySelectorAll(q)].map(e=>e.innerText).join(' ')", q).split())
        return c, pg, act, txt

    def test_the_map_works_without_a_position_and_guides_with_one(self):
        from playwright.sync_api import sync_playwright
        me = lambda pg: pg.evaluate("()=>{const s=document.querySelector('#mp-from');s.value='@me';s.dispatchEvent(new Event('change',{bubbles:true}))}")
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-sandbox"])
            # location switched off on the device: the browser allows it, the device has none
            c, pg, act, txt = self.page(b); pg.evaluate("()=>{navigator.permissions.query=async()=>({state:window.on?'granted':'prompt'});navigator.geolocation.getCurrentPosition=(a,e)=>{window.asked=(window.asked||0)+1;window.on=1;e({code:2})}}")
            pg.fill("#mp-q", "Westlands"); pg.wait_for_timeout(300); act("map:hit:0"); self.assertIn("Westlands", txt(".mp-body h2")); act("map:tab:route"); self.assertIn("Start navigation", txt(".mp-body"))
            act("map:tab:explore"); act("map:tab:explore"); act("map:fly:-1284100,36821900,14.4"); pg.wait_for_timeout(1800); act("map:x-area"); self.assertRegex(txt("#mpSaved"), r"Roads: \d+"); self.assertIsNone(pg.evaluate("window.asked||null")); self.assertEqual(txt(".pm-ask"), "")
            act("map:tab:route"); me(pg); pg.wait_for_timeout(300); self.assertIn("To show what is near you", txt(".pm-ask")); pg.evaluate("document.querySelector('[data-pm=not_now]').click()"); pg.wait_for_timeout(300); self.assertIn("was not given your position", txt(".mp-body .lf-msg"))
            act("map:me"); pg.evaluate("document.querySelector('[data-pm=continue]').click()"); pg.wait_for_timeout(400); self.assertIn("Location is off on this device", txt(".mp-body .lf-msg")); self.assertIn("Start navigation", txt(".mp-body")); c.close()
            # a rough position finds what is near and never guides; the route stays, and a good one starts it
            c, pg, act, txt = self.page(b, {"latitude": -1.299, "longitude": 36.816, "accuracy": 900}); act("map:me"); pg.wait_for_timeout(800); self.assertIn("Good for places near you, not for navigation", txt(".mp-body .lf-msg"))
            act("map:tab:route"); me(pg); pg.wait_for_timeout(800); act("map:nav"); self.assertIn("too rough to guide you", txt(".mp-body .lf-msg")); self.assertFalse(pg.is_visible(".mp-turn"))
            c.set_geolocation({"latitude": -1.299, "longitude": 36.816, "accuracy": 8}); pg.wait_for_timeout(1500); self.assertTrue(pg.is_visible(".mp-turn"))
            left = []
            for la, lo in ((-1.298617, 36.815303), (-1.297643, 36.815077), (-1.297231, 36.816067)): c.set_geolocation({"latitude": la, "longitude": lo, "accuracy": 8}); pg.wait_for_timeout(1300); left.append(txt(".mp-turn"))
            self.assertIn("Haile Selassie Avenue", left[-1]); self.assertGreaterEqual(len(set(left)), 2, left)
            c.set_geolocation({"latitude": -1.2972, "longitude": 36.816, "accuracy": 900}); pg.wait_for_timeout(1300); self.assertIn("Your route stays ready", txt(".mp-body")); self.assertTrue(pg.is_visible(".mp-turn")); c.close()
            c, pg, act, txt = self.page(b); act("map:me"); pg.wait_for_timeout(500); self.assertIn("may not use your location", txt(".mp-body .lf-msg")); c.close(); b.close()

    def test_the_hand_always_wins(self):
        """MAP-22 (owner 24 December 2026): the map can be moved and zoomed at any moment, while guided and while following too. It stays where
        the person puts it while guidance goes on; the whole route, one turn and the way back are one tap away."""
        ink = """()=>{const c=document.querySelector('#screen canvas'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;
          let a=c.width,b=c.height,x=0,y=0;for(let j=0;j<c.height;j+=2)for(let i=0;i<c.width;i+=2){const k=(j*c.width+i)*4;
          if(Math.abs(d[k]-91)<10&&Math.abs(d[k+1]-46)<14&&Math.abs(d[k+2]-214)<16){a=Math.min(a,i);b=Math.min(b,j);x=Math.max(x,i);y=Math.max(y,j)}}
          return [a/c.width,b/c.height,x/c.width,y/c.height]}"""
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": 1100, "height": 900}, has_touch=True)
            pg, errs = ctx.new_page(), []
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(1200)

            def press(sel, wait=1200):
                pg.evaluate("s=>document.querySelector(s).click()", sel)
                pg.wait_for_timeout(wait)
            state, act = (lambda k: press(f'#stateButtons [data-state="{k}"]', 2500)), (lambda a: press(f'#screen [data-act="{a}"]', 1500))
            mark = lambda: [float(x) for x in re.findall(r"-?[\d.]+", pg.evaluate("document.querySelector('#screen .mp-puck').style.transform"))[:2]]
            free = lambda: pg.locator('#screen [data-act="map:follow"]').count() == 1
            left = lambda: pg.inner_text("#mpArr")
            state("guide")
            box = pg.locator("#screen canvas").bounding_box()
            x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.42
            cdp = ctx.new_cdp_session(pg)

            def fingers(kind, *at):
                cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": u, "y": v, "id": i} for i, (u, v) in enumerate(at)]})
            still = mark()
            pg.wait_for_timeout(700)
            self.assertLess(math.dist(still, mark()), 3, "untouched, the map follows the traveller")
            self.assertFalse(free())
            fingers("touchStart", (x - 90, y), (x + 90, y))
            for i in range(1, 15):
                fingers("touchMove", (x - 90 + i * 5, y), (x + 90 - i * 5, y))
                pg.wait_for_timeout(16)
            fingers("touchEnd")
            pg.wait_for_timeout(300)
            self.assertTrue(free(), "two fingers take the map during guidance")
            before, was = left(), mark()
            pg.wait_for_timeout(6000)
            self.assertTrue(free(), "it never goes back by itself")
            self.assertNotEqual(before, left(), "guidance goes on meanwhile")
            self.assertGreater(math.dist(was, mark()), 1, "the traveller moves on the map that stands still")
            act("map:whole")
            self.assertTrue(pg.evaluate("""()=>{const r=document.querySelector('#screen .mp-turn').getBoundingClientRect(),h=document.querySelector('#screen .mp-hand button').getBoundingClientRect();return h.top>=r.bottom}"""), "no button under the turn card")
            card = pg.evaluate("""()=>{const q=s=>document.querySelector('#screen '+s).getBoundingClientRect(),m=q('canvas');return [(q('.mp-turn').bottom-m.top)/m.height,(q('.mp-panel').top-m.top)/m.height]}""")
            seen = pg.evaluate(ink)
            self.assertTrue(seen[0] > 0.01 and seen[2] < 0.99 and seen[1] > card[0] and seen[3] < card[1], f"the whole route shows, start to end: {seen} between {card}")
            ends = pg.evaluate("""()=>{const c=document.querySelector('#screen canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n={start:0,end:0};
              for(let k=0;k<d.length;k+=4){if(d[k]===21&&d[k+1]===128&&d[k+2]===61)n.start++;if(d[k]===217&&d[k+1]===45&&d[k+2]===32)n.end++}return n}""")
            self.assertTrue(ends["start"] > 40 and ends["end"] > 40, f"a green mark where it starts, a red pin where it ends: {ends}")
            act("map:spot:2")
            self.assertTrue(free())
            act("map:follow")
            self.assertFalse(free(), "one tap goes back")
            pg.mouse.move(x, y)
            pg.mouse.wheel(0, 300)
            pg.wait_for_timeout(300)
            self.assertTrue(free(), "a mouse wheel takes it too")
            act("map:follow")
            pg.focus("#screen canvas")
            pg.keyboard.press("ArrowUp")
            self.assertTrue(free(), "and the keys")
            state("unit")
            live = lambda: pg.get_attribute('#screen [data-act="map:live"]', "aria-pressed")
            self.assertEqual(live(), "true")
            pg.mouse.move(x, y)
            pg.mouse.down()
            pg.mouse.move(x - 60, y + 30, steps=6)
            pg.mouse.up()
            pg.wait_for_timeout(500)
            self.assertEqual(live(), "false", "a followed vehicle lets go of the map")
            act("map:whole")
            act("map:live")
            self.assertEqual(live(), "true")
            b.close()
        self.assertEqual(errs, [])

    def test_places_that_ended_and_money_of_another_country(self):
        """A country that ended is found and leads to what it became; a person reports a split and nothing changes yet; an amount shows in the reader's own money only with a rate of today."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1100, "height": 900})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(1200)
            pg.context.set_offline(True)
            act = lambda a, w=500: (pg.evaluate("a=>{const e=document.querySelector(`#screen [data-act=\"${a}\"]`);if(!e)throw Error('no '+a);e.click()}", a), pg.wait_for_timeout(w))
            txt = lambda q: pg.evaluate("q=>[...document.querySelectorAll('#screen '+q)].map(e=>e.innerText).join(' | ')", q).replace("\u00a0", " ")
            home = pg.evaluate("()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value==='RW'));s.value='RW';s.dispatchEvent(new Event('change',{bubbles:true}));return s.value}")
            self.assertEqual(home, "RW")
            pg.wait_for_timeout(600)
            fares = pg.evaluate("()=>document.querySelector('#mpTaxi')?.textContent??''").replace("\u00a0", " ")
            self.assertRegex(fares, r"KES [\d.,]+.*RWF|KES [\d.,]+.*RF", "shared taxi fares show the reader's own money too")
            self.assertEqual(fares.count("Sample rate"), 1, "the rate is said once")

            def find(q):
                pg.fill("#mp-q", q)
                pg.wait_for_timeout(300)
                return txt(".mp-res")
            got = find("Czechoslovakia")
            self.assertIn("Czechoslovakia became Czechia, Slovakia (1 January 1993).", got)
            self.assertEqual(got.count("became"), 2, f"one answer for each country it became: {got}")
            self.assertIn("Budapest", find("Pest"))
            self.assertIn("East Germany joined Germany (3 October 1990).", find("East Germany"))
            self.assertIn("Ruanda-Urundi became Rwanda, Burundi (1 July 1962).", find("ruanda urundi"))
            pg.evaluate("()=>[...document.querySelectorAll('#screen .mp-res button')].find(e=>/^Burundi/.test(e.innerText)).click()")
            pg.wait_for_timeout(1200)
            self.assertIn("Ruanda-Urundi became Rwanda, Burundi", txt(".mp-became"), "the card says what stood here before")
            # money: Nairobi in Rwandan francs. The sample table has 129 KES and 1,450 RWF for one dollar: 1,000 KES x 1450 / 129 = 11,240 RWF.
            find("Nairobi")
            pg.evaluate("()=>[...document.querySelectorAll('#screen .mp-res button')].find(e=>/^Nairobi/.test(e.innerText)).click()")
            pg.wait_for_timeout(1200)
            pg.evaluate("()=>{document.querySelector('#mpCash').open=true}")
            pg.fill("#mp-money", "abc")
            act("map:money")
            self.assertIn("amount above zero", txt("#mpCash .mp-said"))
            pg.fill("#mp-money", "1000")
            act("map:money")
            said = txt("#mpCash .mp-said")
            self.assertRegex(said, r"KES 1,000\.00.*11,240")
            self.assertIn("Sample rate", said)
            # a report changes nothing by itself
            pg.evaluate("()=>{document.querySelector('#mpName').open=true;const s=document.querySelector('#mp-which');s.value=[...s.options].find(o=>o.value[0]!=='K').value;s.dispatchEvent(new Event('change',{bubbles:true}));const w=document.querySelector('#mp-what');w.value='split';w.dispatchEvent(new Event('change',{bubbles:true}))}")
            pg.wait_for_timeout(400)
            self.assertTrue(pg.evaluate("()=>document.querySelector('#mpName').open"), "the form stays open")
            pg.fill("#mp-now", "Only One")
            act("map:rename")
            self.assertIn("comma", txt(".mp-said"))
            pg.fill("#mp-now", "North Place, South Place")
            act("map:rename")
            self.assertIn("A person checks it", txt(".mp-said"))
            self.assertIn("Nairobi", find("Nairobi"))
            b.close()
        self.assertEqual(errs, [])

    def test_lynkcrm_shows_its_customers_on_the_same_map(self):
        """LynkCRM's territories: customers are buttons on LynkMap, a group splits as the map comes nearer, and a choice becomes a territory's list."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1400, "height": 1000})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE.replace("map-app", "owner-web"))
            until(pg, "()=>globalThis.__lynkLate")   # the office pages are the page's later part
            pg.wait_for_timeout(500)
            pg.context.set_offline(True)
            pg.evaluate("()=>document.querySelector('#stateButtons [data-state=\"fcm:map\"]').click()")
            pg.wait_for_timeout(1500)
            marks = lambda: pg.evaluate("()=>[...document.querySelectorAll('#fcmMap button.fm-mark')].filter(e=>e.style.visibility!=='hidden').map(e=>[e.textContent,e.getAttribute('aria-label'),e.getAttribute('aria-pressed')])")
            said = lambda: pg.evaluate("()=>document.querySelector('#screen [aria-live=polite] strong')?.textContent??''")
            far = marks()
            group = next(m for m in far if m[0].startswith("×"))
            self.assertGreater(sum(int(m[0][1:]) if m[0].startswith("×") else 1 for m in far), 9, f"every placed customer is there: {far}")
            self.assertIn("1", said())
            pg.evaluate("n=>[...document.querySelectorAll('#fcmMap button.fm-mark')].find(e=>e.getAttribute('aria-label')===n).click()", group[1])
            pg.wait_for_timeout(500)
            self.assertEqual(pg.evaluate("()=>document.activeElement.getAttribute('aria-label')"), group[1], "the keyboard stays on the mark")
            for _ in range(8):
                pg.click('#fcmMap [data-act="map:in"]')
                pg.wait_for_timeout(400)
                near = marks()
                if not any(m[1] == group[1] for m in near):
                    break
            self.assertTrue(near and not any(m[1] == group[1] for m in near), f"the group came apart: {near}")
            self.assertTrue(all(m[2] == "true" for m in near if any(n in group[1] for n in m[1].split(" · ")[0].split(", "))), f"each of them is chosen: {near}")
            pg.click('#fcmMap [data-act="map:whole"]')
            pg.wait_for_timeout(900)
            pg.evaluate("()=>document.querySelector('[data-act=\"of:fc:view\"]').click()")
            pg.wait_for_timeout(300)
            self.assertTrue(all(m[2] == "true" for m in marks()), "all shown are chosen")
            pg.evaluate("()=>document.querySelector('[data-act=\"of:fc:none\"]').click()")
            pg.wait_for_timeout(300)
            self.assertTrue(all(m[2] == "false" for m in marks()), "none is chosen")
            b.close()
        self.assertEqual(errs, [])

    def test_the_services_stand_on_the_same_map(self):
        """LynkCRM's visits in the order of arrival, LynkTrace's shipments where each was last seen, LynkStock's warehouses and LynkSurvey's results by place; never where a person is."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1400, "height": 1000})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE.replace("map-app", "owner-web"))
            until(pg, "()=>globalThis.__lynkLate")
            pg.wait_for_timeout(500)
            pg.context.set_offline(True)
            for page, slot, act, sample in (("crm_visits", "sdMap", "of:sd:mspot", "of:sd:sample"), ("tc_shipments", "tcMap", "of:tc:mspot", "of:tc:sample"),
                                            ("st_warehouses", "whMap", "of:wh:mspot", "of:wh:sample"), ("fb_results", "fbMap", "of:fb:mspot", "of:fb:sample")):
                with self.subTest(page):
                    pg.evaluate("s=>document.querySelector(`#stateButtons [data-state='${s}']`).click()", page)
                    pg.wait_for_timeout(700)
                    if not pg.query_selector(f"#{slot}"):
                        pg.evaluate("a=>document.querySelector(`[data-act='${a}']`).click()", sample)
                    pg.wait_for_timeout(1500)
                    marks = lambda: pg.evaluate("s=>[...document.querySelectorAll(`#${s} button.fm-mark`)].filter(e=>e.style.visibility!=='hidden').map(e=>[e.textContent,e.getAttribute('aria-label'),e.getAttribute('aria-pressed'),e.dataset.act])", slot)
                    seen = marks()
                    self.assertGreaterEqual(len(seen), 1, page)
                    self.assertTrue(all(m[3].startswith(act + ":") for m in seen), seen)
                    self.assertTrue(pg.evaluate("s=>[...document.querySelectorAll(`#${s} button.fm-mark`)].every(b=>{const r=b.getBoundingClientRect(),f=document.getElementById(s).getBoundingClientRect();return r.width===0||(r.left>=f.left-1&&r.right<=f.right+1&&r.top>=f.top-1&&r.bottom<=f.bottom+1)})", slot), "every mark is inside the map")
                    pg.evaluate("a=>[...document.querySelectorAll('button.fm-mark')].find(e=>e.dataset.act===a).click()", seen[0][3])
                    pg.wait_for_timeout(600)
                    self.assertTrue(any(m[2] in ("true", "mixed") for m in marks()), marks())
                    self.assertTrue(pg.evaluate("()=>document.querySelector('#screen [aria-live=polite] strong')?.textContent"), "the pressed place is named")
            b.close()
        self.assertEqual(errs, [])

    def test_every_service_has_the_full_map(self):
        """The owner's rule "One map everywhere": the five colours, the aids and the tools of LynkMap on a service's own screen; a colour chosen once holds on every map; full screen and back; search; all with no internet."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": 1400, "height": 1000})
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE.replace("map-app", "owner-web"))
            until(pg, "()=>globalThis.__lynkLate")
            pg.wait_for_timeout(500)
            ctx.set_offline(True)

            def go(page, slot, sample):
                pg.evaluate("s=>document.querySelector(`#stateButtons [data-state='${s}']`).click()", page)
                pg.wait_for_timeout(600)
                if not pg.query_selector(f"#{slot}"):
                    pg.evaluate("a=>document.querySelector(`[data-act='${a}']`).click()", sample)
                pg.wait_for_timeout(1500)

            def press(slot, act, wait=500):
                pg.evaluate("([s,a])=>{const e=document.querySelector(`#${s} [data-act='${a}']`)??document.querySelector(`.mp-full [data-act='${a}']`);if(!e)throw Error('no '+a);e.click()}", [slot, act])
                pg.wait_for_timeout(wait)
            middle = lambda slot: pg.evaluate("s=>{const c=document.querySelector(`#${s} canvas`),g=c.getContext('2d'),n={};const d=g.getImageData(0,Math.floor(c.height*.45),c.width,Math.floor(c.height*.3)).data;for(let i=0;i<d.length;i+=4000){const k=[d[i]>>4,d[i+1]>>4,d[i+2]>>4].join();n[k]=(n[k]||0)+1}return Object.entries(n).sort((a,b)=>b[1]-a[1])[0][0]}", slot)
            go("st_warehouses", "whMap", "of:wh:sample")
            tools = pg.evaluate("()=>[...document.querySelectorAll('#whMap .mp-tools [data-act]')].map(e=>e.dataset.act)")
            self.assertEqual(sorted(tools), sorted(f"map:{k}" for k in ("me", "look", "globe", "tilt", "grid", "night", "north", "in", "out", "whole", "full", "more")))
            press("whMap", "map:look")
            styles = pg.evaluate("()=>[...document.querySelectorAll('#whMap [data-act^=\"map:style:\"]')].map(e=>e.dataset.act.slice(10))")
            self.assertEqual(styles, ["standard", "light", "dark", "satellite", "terrain", ""])
            seen = {}
            for k in styles[:5]:
                press("whMap", f"map:style:{k}", 700)
                seen[k] = middle("whMap")
            self.assertEqual(len(set(seen[k] for k in ("standard", "dark", "satellite"))), 3, seen)
            press("whMap", "map:style:dark")
            press("whMap", "map:aid:contrast")
            press("whMap", "map:look")
            # the same colour and aid on another service's map, chosen nowhere again
            go("fb_results", "fbMap", "of:fb:sample")
            press("fbMap", "map:look")
            self.assertEqual(pg.evaluate("()=>[...document.querySelectorAll('#fbMap [aria-pressed=\"true\"]')].map(e=>e.dataset.act).filter(a=>/style|aid/.test(a))"), ["map:style:dark", "map:aid:contrast"])
            press("fbMap", "map:look")
            # full screen covers the device's screen; Escape gives the page back
            press("fbMap", "map:full", 700)
            self.assertTrue(pg.evaluate("()=>{const f=document.querySelector('.mp-full').getBoundingClientRect(),s=document.querySelector('.mp-full').parentElement.getBoundingClientRect();return Math.abs(f.width-s.width)<6&&f.height>s.height*.95}"))
            pg.keyboard.press("Escape")
            pg.wait_for_timeout(500)
            self.assertTrue(pg.evaluate("()=>!document.querySelector('.mp-full')&&!!document.querySelector('#fbMap .mp-pane')"))
            # search finds a town and the map goes there
            pg.fill("#fbMap .mp-q", "Kigali")
            pg.wait_for_timeout(400)
            press("fbMap", "map:hit:0", 2200)
            self.assertRegex(pg.evaluate("()=>document.querySelector('#fbMap .mp-xy').textContent"), r"-1\.9\d+, 30\.0")
            b.close()
        self.assertEqual(errs, [])

    def test_the_settings_all_maps_share(self):
        """Measuring, near me (only after a tap), a heat map without squares of fewer than five, an area kept once for every map, and layers off and on."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": 1400, "height": 1000}, geolocation={"latitude": -1.2921, "longitude": 36.8219}, permissions=["geolocation"])
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE.replace("map-app", "owner-web"))
            until(pg, "()=>globalThis.__lynkLate")
            pg.wait_for_timeout(500)
            ctx.set_offline(True)

            def go(page, slot, sample):
                pg.evaluate("s=>document.querySelector(`#stateButtons [data-state='${s}']`).click()", page)
                pg.wait_for_timeout(600)
                if not pg.query_selector(f"#{slot}"):
                    pg.evaluate("a=>document.querySelector(`[data-act='${a}']`).click()", sample)
                pg.wait_for_timeout(1300)
                pg.locator(f"#{slot}").scroll_into_view_if_needed()

            def press(slot, act, wait=500):
                pg.evaluate("([s,a])=>document.querySelector(`#${s} [data-act='${a}']`).click()", [slot, act])
                pg.wait_for_timeout(wait)
            body = lambda slot: pg.evaluate("s=>document.querySelector(`#${s} .mp-body`).innerText", slot)
            go("st_warehouses", "whMap", "of:wh:sample")
            press("whMap", "map:more")
            self.assertNotIn("City store", body("whMap"), "no distance before the person asked for their position")
            press("whMap", "map:x-near", 1800)
            got = body("whMap")
            self.assertRegex(got, r"City store[\s\S]*Main warehouse", "the nearer one first")
            press("whMap", "map:x-measure")
            box = pg.locator("#whMap canvas").bounding_box()
            for fx, fy in ((.2, .42), (.45, .38), (.5, .5)):
                pg.mouse.click(box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
                pg.wait_for_timeout(450)
            self.assertRegex(body("whMap"), r"\d m\s+[\d,]+ m²")
            press("whMap", "map:x-clear")
            press("whMap", "map:x-area")
            self.assertIn("Roads:", body("whMap"))
            press("whMap", "map:more")
            go("fb_results", "fbMap", "of:fb:sample")
            press("fbMap", "map:more")
            self.assertIn("Roads:", pg.evaluate("()=>document.querySelector('#fbMap .mp-body').textContent"), "an area kept on one map is there on every map")
            press("fbMap", "map:x-heat")
            self.assertIn("fewer than 5", body("fbMap"))
            b.close()
        self.assertEqual(errs, [])

    def test_areas_a_person_draws_and_bookings_near_them(self):
        """LynkCRM: an area drawn by hand is kept and chooses everyone in it. LynkBooking: places close together are one mark that parts, and Near me sorts them."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            ctx = b.new_context(viewport={"width": 1500, "height": 1050}, geolocation={"latitude": -1.2843, "longitude": 36.8215}, permissions=["geolocation"])
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE.replace("map-app", "owner-web"))
            until(pg, "()=>globalThis.__lynkLate")
            pg.wait_for_timeout(500)
            pg.evaluate("()=>document.querySelector('#stateButtons [data-state=\"fcm:map\"]').click()")
            pg.wait_for_timeout(1500)
            pg.locator("#fcmMap").scroll_into_view_if_needed()

            def press(act, wait=500):
                pg.evaluate("a=>document.querySelector(`.mp-full [data-act='${a}']`).click()", act)
                pg.wait_for_timeout(wait)
            pg.evaluate("()=>document.querySelector('#fcmMap [data-act=\"map:full\"]').click()")
            pg.wait_for_timeout(1200)
            press("map:more")
            press("map:x-draw")
            box = pg.locator(".mp-full canvas").bounding_box()
            for fx, fy in ((.3, .19), (.8, .19), (.8, .46), (.3, .46)):
                pg.mouse.click(box["x"] + box["width"] * fx, box["y"] + box["height"] * fy)
                pg.wait_for_timeout(350)
            press("map:x-dsave")
            self.assertIn("Give the area a name first.", pg.inner_text(".mp-full .mp-body"))
            pg.fill("#mp-x-name", "North round")
            press("map:x-dsave")
            said = pg.inner_text(".mp-full .mp-body")
            self.assertRegex(said, r"North round\s+In this area: [1-9]")
            pg.click(".mp-full .mp-line [data-act^='of:fc:cust']")
            pg.wait_for_timeout(700)
            self.assertEqual(pg.get_attribute(".mp-full .mp-line [data-act^='of:fc:cust']", "aria-pressed"), "true")
            self.assertGreater(pg.locator(".mp-full .fm-mark[aria-pressed=true], .mp-full .fm-mark[aria-pressed=mixed]").count(), 0)
            pg.close()
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE.replace("map-app", "booking-page"))
            pg.wait_for_timeout(2500)
            pg.evaluate("()=>document.querySelector('#stateButtons [data-state=map]').click()")
            pg.wait_for_timeout(1500)
            many = pg.locator(".fm-mark.many").count()
            self.assertGreater(many, 0)
            pg.evaluate("()=>document.querySelector('.fm-mark.many').click()")
            pg.wait_for_timeout(1200)
            self.assertLess(pg.locator(".fm-mark.many").count(), many)
            pg.evaluate("()=>document.querySelector('.mp-pane [data-act=\"map:more\"]').click()")
            pg.evaluate("()=>document.querySelector('.mp-pane [data-act=\"map:x-near\"]').click()")
            pg.wait_for_timeout(1500)
            self.assertRegex(pg.inner_text(".mp-pane .mp-body"), r"Star Cinema\s+350 m[\s\S]*Old Town Walk\s+420 m")
            b.close()
        self.assertEqual(errs, [])

    def test_what_a_customer_gets_when_a_delivery_is_late(self):
        """MAP 55: a message at once; a credit only after a second owner or manager; wrong figures are refused with what to type."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("()=>document.querySelector(`#stateButtons [data-state='promise']`).click()")
            pg.wait_for_timeout(800)
            put = lambda k, v: (pg.fill(f"#mp-{k}", v), pg.wait_for_timeout(100))
            add = lambda: (pg.click('[data-act="map:w-rm-add"]'), pg.wait_for_timeout(300), pg.inner_text("#screen"))[-1]
            self.assertIn("Type the minutes, from 5 to 1440.", add())
            put("w-late", "15")
            self.assertRegex(add(), r"15 min late: A message with the new time")
            pg.select_option("#mp-w-gets", "credit")
            pg.wait_for_timeout(300)
            put("w-late", "60"); put("w-amount", "100"); put("w-most", "5000")
            said = add()
            self.assertRegex(said, r"late: .*100.* in credit, at most .*5,000.* a month")
            self.assertIn("Waiting for a second owner or manager", said)
            pg.click('[data-act^="map:w-rm-ok:"]')
            pg.wait_for_timeout(300)
            self.assertNotIn("Waiting for a second owner or manager", pg.inner_text("#screen"))
            pg.click('[data-act="map:w-rm-end:rm1"]')
            pg.wait_for_timeout(300)
            self.assertNotIn("15 min late", pg.inner_text("#screen"))
            b.close()
        self.assertEqual(errs, [])

    def test_nothing_on_the_map_covers_a_button_in_a_language_with_long_words(self):
        """Found on 26 December 2026: in 20 languages the source line and the coordinates lay over My position and Style on a phone."""
        over = """()=>{const R=e=>e.getBoundingClientRect(),out=[];for(const a of document.querySelectorAll('#screen .mp-xy,#screen .mp-credit,#screen .mp-scale'))for(const b of document.querySelectorAll('#screen .mp-tools button')){const x=R(a),y=R(b);if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)out.push(a.className+' over '+b.textContent.trim())}return out}"""
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            for lang in ("ta", "ru", "es", "ug", "xx", "en"):
                pg.evaluate("l=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value===l));s.value=l;s.dispatchEvent(new Event('change',{bubbles:true}))}", lang)
                pg.wait_for_timeout(500)
                self.assertGreater(pg.locator("#screen .mp-tools button").count(), 5)
                self.assertEqual(pg.evaluate(over), [], lang)
            b.close()

    def test_a_danger_ahead_is_said_once_with_its_age(self):
        """MAP 60: potholes reported on the way ahead are told in good time, with when somebody reported them."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("()=>document.querySelector(`#stateButtons [data-state='guide']`).click()")
            pg.wait_for_timeout(1000)
            pg.evaluate("()=>document.querySelector('#mpTry [data-act=\"map:pothole\"]').click()")
            until(pg, "()=>/Potholes in [\\d.,]+ (m|km)\\. Reported 1 min ago\\./.test(document.querySelector('#screen').innerText)", timeout=60000)
            until(pg, "()=>!/Potholes in /.test(document.querySelector('#screen .mp-says').innerText)", timeout=20000)
            b.close()
        self.assertEqual(errs, [])

    def test_the_inside_of_a_building_shows_the_way_to_a_product_and_never_what_is_hidden(self):
        """MAP 51: a shop's own LynkLayout on the map: a misspelt product is found at its shelf, with the steps from the door; hidden rooms stay hidden, and closing it takes it off."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            tap = lambda act: (pg.evaluate("a=>document.querySelector(`#screen [data-act^='map:${a}']`).click()", act), pg.wait_for_timeout(500))
            tap("shops")
            tap("shop:s1")   # the shop with a layout, whatever is open at this hour
            pg.click("#mpInside > summary")
            pg.fill("#mp-in-find", "bred")
            tap("in-find")
            tap("in-to")
            said = pg.inner_text("#mpInside")
            self.assertRegex(said, r"Bread · 1\d m")
            self.assertIn("You have arrived: Bread", said)
            self.assertIn("The map does not know where you stand inside", said)
            self.assertGreater(pg.locator("#mpInside .in-way").count(), 0)
            tap("in-floor:1")
            self.assertNotIn("7", pg.locator("#mpInside .pp-svg").text_content(), "the hidden room")
            self.assertIn("6", pg.locator("#mpInside .pp-svg").text_content())
            pg.evaluate("()=>document.querySelector(`#stateButtons [data-state='inside']`).click()")
            pg.wait_for_timeout(700)
            pg.fill("#mp-in-goods", "Rice: 3\nGhost: Nowhere")
            tap("in-on")
            self.assertIn("Not on the layout: Ghost", pg.inner_text("#screen"))
            pg.set_input_files("[data-map-inside]", {"name": "x.json", "mimeType": "application/json", "buffer": b"{}"})
            pg.wait_for_timeout(400)
            self.assertIn("This file is not a layout.", pg.inner_text("#screen"))
            tap("in-off")
            self.assertIn("Hidden", pg.inner_text("#screen"))
            b.close()
        self.assertEqual(errs, [])

    def test_an_own_colour_and_the_map_on_a_website_of_ones_own(self):
        """The Pro plan: the shop's pins and areas in its own colour, moved where it could not be seen, and the code for its website, only for the sites it names."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            tap = lambda act: (pg.evaluate("a=>document.querySelector(`#screen [data-act^='map:${a}']`).click()", act), pg.wait_for_timeout(500))
            pg.evaluate("()=>document.querySelector(`#stateButtons [data-state='shop']`).click()")
            pg.wait_for_timeout(700)
            pg.fill("#mp-w-colour", "green")
            tap("w-ow-paint")
            self.assertIn("This is not a colour code", pg.inner_text("#screen"))
            pg.fill("#mp-w-colour", "#FFD400")
            tap("w-ow-paint")
            self.assertRegex(pg.inner_text(".ow-now"), r"#FFD400 · We made it a little darker or lighter")
            self.assertEqual(pg.locator("#mp-ow-code").count(), 0, "no code before a site is named")
            pg.fill("#mp-w-site", "localhost")
            tap("w-ow-site")
            self.assertIn("Type the address of a site, such as www.safi.co.ke", pg.inner_text("#screen"))
            pg.fill("#mp-w-site", "https://www.Safi.co.ke/shop")
            tap("w-ow-site")
            code = pg.locator("#mp-ow-code").text_content()
            self.assertEqual(pg.locator("#screen .lo-copybox .lo-copy").count(), 1, "the copy icon inside the field")
            self.assertTrue(code.startswith('<iframe src="https://shop.lynkomni.com/safi.shop/map?view=embed"'), code)
            self.assertNotIn("<script", code)
            b.close()
        self.assertEqual(errs, [])

    def test_busy_times_of_local_life_count_once_a_second_person_agrees(self):
        """MAP 45: school hours, prayer times, matches and paydays told by people who know the place; the extra time is never guessed."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            tap = lambda act: (pg.evaluate("a=>document.querySelector(`#screen [data-act^='map:${a}']`).click()", act), pg.wait_for_timeout(500))
            pg.evaluate("()=>document.querySelector(`#stateButtons [data-state='place']`).click()")
            pg.wait_for_timeout(1000)
            pg.click("#mpBusyNew > summary")
            tap("busy")
            self.assertIn("Type a beginning and an end such as 07:00 and 08:00", pg.inner_text("#screen"))
            day = pg.evaluate("()=>String(Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Nairobi',day:'2-digit'}).format(new Date())))")
            pg.select_option("#mp-bu-kind", "payday")
            pg.wait_for_timeout(300)
            pg.select_option("#mp-bu-mday", day)
            tap("busy")
            self.assertRegex(pg.inner_text("#mpBusyNew"), r"Nairobi: Payday, all day\. Waiting for a second person")
            tap("go:") if pg.locator("#screen [data-act^='map:go:']").count() else tap("go")
            self.assertEqual(pg.locator("#mpBusy").count(), 0, "not agreed yet")
            pg.evaluate("()=>document.querySelector(`#screen [data-act='map:tab:explore']`).click()")
            pg.wait_for_timeout(500)
            tap("busy2")
            pg.evaluate("()=>document.querySelector(`#screen [data-act='map:tab:route']`).click()")
            pg.wait_for_timeout(800)
            said = pg.inner_text("#mpBusy")
            self.assertIn("Nairobi: Payday, all day.", said)
            self.assertIn("How much longer it takes then is not known yet.", said)
            b.close()
        self.assertEqual(errs, [])

    def test_the_best_time_to_leave_and_the_usual_wait(self):
        """MAP 45, 46 and 58: learned from finished trips on the same way and kind of day, never from too few, and said to be a sample on this page."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            at = lambda k: (pg.evaluate("k=>document.querySelector(`#stateButtons [data-state='${k}']`).click()", k), pg.wait_for_timeout(1200))
            at("route")
            pg.click("#mpWhen > summary")
            self.assertIn("Not enough finished trips on this way yet: 0 of 5.", pg.inner_text("#mpWhen"))
            self.assertIn("The rain on this way is not known.", pg.inner_text("#mpWhen"))
            at("when")
            said = pg.inner_text("#mpWhen")
            self.assertRegex(said, r"If you leave now: about \d+ min\.")
            self.assertIn("Sample trips.", said)
            self.assertRegex(said, r"If you leave now: about \d+ min\.? of rain on the way\. Least rain: leave at .+, no rain expected\.")
            self.assertIn("Rain forecast: Sample", said)
            pg.click('#mpWhen [data-act="map:market"]')
            pg.wait_for_timeout(300)
            self.assertIn("0 of 5", pg.inner_text("#mpWhen"), "a market day knows only market days")
            pg.click('#mpWhen [data-act="map:market"]')
            at("nextweek")
            pg.evaluate("()=>{const e=document.querySelector('#mp-day');e.value='';e.dispatchEvent(new Event('change',{bubbles:true}));}")
            pg.wait_for_timeout(400)
            self.assertIn("0 of 5", pg.text_content("#mpWhen"), "a market known for today makes it a market day by itself")
            at("border")
            self.assertRegex(pg.locator(".mp-steps small").first.inner_text(), r"Usual wait here: 53 min\. Vehicles counted: 6\. Sample trips\.")
            b.close()
        self.assertEqual(errs, [])

    def test_live_traffic_and_confirmed_roads(self):
        """MAP: the traffic of every map, in words and widths as well as colours; the way says what traffic adds; a speed is shared only after a yes."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            at = lambda k: (pg.evaluate("k=>document.querySelector(`#stateButtons [data-state='${k}']`).click()", k), pg.wait_for_timeout(1500))
            at("route")
            self.assertEqual(pg.locator(".mp-jam").count(), 0, "off until it is asked for")
            self.assertNotIn("Traffic:", pg.inner_text(".mp-panel"))
            at("traffic")
            self.assertEqual(pg.inner_text(".mp-jam").split("\n"), ["Flowing", "Slow", "Very slow", "Sample"])
            self.assertRegex(pg.inner_text(".mp-panel"), r"Traffic: \+\d+ min")
            pg.click('[data-act="map:sure"]')
            self.assertEqual(pg.get_attribute('[data-act="map:sure"]', "aria-pressed"), "true")
            self.assertGreater(pg.locator(".mp-opt").count(), 0, "every road of the sample map is a confirmed one")
            at("style")
            self.assertIn("5 or more vehicles passed in the last 15 minutes", pg.inner_text(".mp-panel"))
            self.assertEqual(pg.get_attribute('[data-act="map:speed"]', "aria-pressed"), "false")
            pg.click('[data-act="map:speed"]')
            self.assertEqual(pg.get_attribute('[data-act="map:speed"]', "aria-pressed"), "true")
            b.close()
        self.assertEqual(errs, [])

    def test_the_map_on_another_day(self):
        """MAP 43: a road that will be closed and a market day; the way of that day goes round, and starting now is starting now."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            at = lambda k: (pg.evaluate("k=>document.querySelector(`#stateButtons [data-state='${k}']`).click()", k), pg.wait_for_timeout(1200))
            pick = lambda k, v: (pg.evaluate("([k,v])=>{const e=document.querySelector(`#mp-${k}`);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}", [k, v]), pg.wait_for_timeout(500))
            at("nextweek")
            said, long_way = pg.inner_text("#mpDay"), pg.locator(".mp-opt").first.inner_text()
            self.assertRegex(said, r"is closed from .+ to .+\. Ways on those days go round it\.")
            self.assertIn("Market day: Westlands", said)
            pick("day", "5")
            self.assertIn("Nothing planned is known for this day.", pg.inner_text("#mpDay"))
            self.assertNotEqual(long_way, pg.locator(".mp-opt").first.inner_text(), "the road is open again, and the way is the usual one")
            pick("day", "")
            self.assertEqual(pg.locator("#mp-hour").count(), 0)
            at("place")
            pg.click("#mpLocal > summary")
            self.assertIn("Not measured in this country yet.", pg.inner_text("#mpLocal"), "how exact arrival times are is said only once it is measured")
            pg.click("#mpPlan > summary")
            pg.click('[data-act="map:closing"]')
            pg.wait_for_timeout(300)
            self.assertIn("Waiting for a second person.", pg.inner_text("#mpPlan"))
            pg.click('[data-act="map:closing2"]')
            pg.wait_for_timeout(300)
            self.assertIn("Ways on those days go round it.", pg.inner_text(".mp-said"))
            b.close()
        self.assertEqual(errs, [])

    def test_a_photo_of_the_gate(self):
        """A driver finds the door by its photo: a picture that breaks a rule is refused with its reason, a good one shows and can be taken away."""
        import tempfile
        from tools import picture_samples as S
        errs = []
        with sync_playwright() as p, tempfile.TemporaryDirectory() as d:
            good, bad = os.path.join(d, "gate.png"), os.path.join(d, "bad.png")
            for path, im in ((good, S.product(800)), (bad, S.blurred(S.product(800), 12))):
                with open(path, "wb") as f:
                    f.write(S.png_bytes(im))
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("document.querySelector(`#stateButtons [data-state='place']`).click()")
            pg.wait_for_timeout(1000)
            pg.click("#mpDoor > summary")
            pg.fill("#mp-name", "Home")
            pg.fill("#mp-mark", "Blue gate")
            pg.click('[data-act="map:save"]')
            pg.wait_for_timeout(500)
            pg.click("#mpPhoto > summary")
            self.assertIn("Show no people and no number plates.", pg.inner_text("#mpPhoto"))
            pg.set_input_files("#mpGate", bad)
            pg.wait_for_timeout(1500)
            self.assertIn("blurry", pg.inner_text("#mpPhoto").lower())
            self.assertEqual(pg.locator("#mpPhoto img").count(), 0)
            pg.set_input_files("#mpGate", good)
            pg.wait_for_selector("#mpPhoto img")
            self.assertEqual(pg.get_attribute("#mpPhoto .ph-pic", "aria-label"), "The gate: Home")
            self.assertIn("gate.png", pg.inner_text("#mpPhoto .ph-upload"), "the photo is sent, and only the cloud confirms it")
            pg.click('#mpPhoto [data-act^="map:gate-off:"]')
            pg.wait_for_timeout(400)
            self.assertEqual(pg.locator("#mpPhoto img").count(), 0)
            b.close()
        self.assertEqual(errs, [])

    def test_the_whole_cost_of_a_trip_and_each_share(self):
        """MAP 47: fuel and the tolls and parking the person types, shared by four; each share is a quarter, rounded up to the cent."""
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("document.querySelector(`#stateButtons [data-state='route']`).click()")
            pg.wait_for_timeout(900)
            pg.evaluate("document.querySelector(`[data-act='map:mode:car']`).click()")
            pg.wait_for_timeout(500)
            pg.evaluate("document.querySelector('#mpVehicle').open=true")
            for box, text in (("veh-price", "180"), ("veh-other", "250.50"), ("veh-people", "4")):
                pg.fill("#mp-" + box, text)
            pg.evaluate("document.querySelector(`[data-act='map:vehicle']`).click()")
            pg.wait_for_timeout(500)
            said = pg.inner_text("#mpVehicle")

            def cents(before):
                return round(float(re.search(before + r" about KES\s*([\d,.]*\d)", said).group(1).replace(",", "")) * 100)

            whole = cents("All together:")
            self.assertEqual(whole, cents(r"Fuel for this trip: [^,]*,") + 25050)
            self.assertEqual(cents("For each person:"), -(-whole // 4))
            self.assertNotIn("Tolls are not known", said)
            litres = float(re.search(r"Fuel for this trip: ([\d.]+)", said).group(1))
            grams = float(re.search(r"exhaust: about ([\d.,]+) (?:g|kg)", said).group(1).replace(",", "")) * (1 if re.search(r"about [\d.,]+ g\b", said) else 1000)
            self.assertAlmostEqual(grams, litres * 2348, delta=130, msg="petrol: 2,348 g a litre, the litres shown with one decimal")
            b.close()

    def test_a_tracker_that_will_soon_fall_silent(self):
        """MAP 57: 6 percent a day from 24 percent leaves 19 above the last message: about 3 days."""
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 390, "height": 900})
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("document.querySelector(`#stateButtons [data-state='check']`).click()")
            pg.wait_for_timeout(1000)
            said = pg.inner_text(".mp-panel")
            self.assertIn("Truck 7: tracker battery at 24%. Days left: about 3.", said)
            self.assertIn("Check the SIM card.", said)
            self.assertEqual(said.count("Check the SIM card."), 1)
            b.close()

    def test_a_change_tried_on_past_days(self):
        """MAP 56: one van less leaves stops out, one hour more reaches them again; nothing of the real day changes."""
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("document.querySelector(`#stateButtons [data-state='copy']`).click()")
            pg.wait_for_timeout(1500)
            day = pg.inner_text(".mp-steps")

            def left():
                row = pg.locator("#mpCopy tbody tr").first.locator("td")
                return int(row.nth(0).inner_text()), int(row.nth(1).inner_text())

            was, now = left()
            self.assertLess(now, was, "one van more leaves fewer stops out")
            pg.evaluate("document.querySelector(`[data-act='map:w-copy:depot0']`).click()")
            pg.wait_for_timeout(1200)
            km = pg.locator("#mpCopy tbody tr").nth(1).locator("td")
            self.assertNotEqual(km.nth(0).inner_text(), km.nth(1).inner_text())
            self.assertEqual(day, pg.inner_text(".mp-steps"), "the real day stays as it was")
            self.assertEqual(errs, [])
            b.close()

    def test_shops_on_the_map(self):
        """MAP 21: businesses that put themselves on the map, found by what they offer, with hours and stars said honestly."""
        errs = []
        with sync_playwright() as p:
            b = p.chromium.launch()
            pg = b.new_page(viewport={"width": 1300, "height": 1050})
            pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
            pg.goto("file://" + PAGE)
            pg.wait_for_timeout(2000)
            pg.evaluate("document.querySelector(`#stateButtons [data-state='shops']`).click()")
            pg.wait_for_timeout(1200)
            self.assertEqual(pg.locator("#mpShops .mp-opt").count(), 4)
            said = pg.inner_text("#mpShops")
            self.assertIn("Fewer than 5 reviews", said)
            self.assertRegex(said, r"4\.5 of 5, from 38 reviews")
            pg.fill("#mp-shop", "bred")
            pg.click('[data-act="map:shops"]')
            pg.wait_for_timeout(300)
            self.assertEqual(pg.locator("#mpShops .mp-opt").count(), 2, "a misspelt word finds the two that sell bread")
            pg.fill("#mp-shop", "piano")
            pg.click('[data-act="map:shops"]')
            pg.wait_for_timeout(300)
            self.assertIn("Nothing found near here.", pg.inner_text("#mpShops"))
            pg.evaluate("document.querySelector('#mpAsk').open=true")
            pg.fill("#mp-ask", "Where can I buy bread now?")
            pg.click('[data-act="map:asked"]')
            pg.wait_for_timeout(400)
            self.assertEqual(pg.locator("#mpAsk .mp-said p").count(), 2, "LynkAssist names the two that sell bread, with their hours")
            b.close()
        self.assertEqual(errs, [])


# Every option of the leader that LynkMap has on screen (owner, 29 December 2026; claude/lynkomni-options-map.md), pressed one by one.
@unittest.skipIf(sync_playwright is None, "needs the browser (CI layout job)")
class EveryOptionOnTheScreen(unittest.TestCase):
    def setUp(self):
        self.play = sync_playwright().start()
        self.addCleanup(self.play.stop)
        b = self.play.chromium.launch()
        self.addCleanup(b.close)
        self.errs = []
        ctx = b.new_context(viewport={"width": int(os.environ.get("MAP_W", 1100)), "height": 900})
        self.pg = ctx.new_page()
        self.pg.on("pageerror", lambda e: self.errs.append(str(e)[:300]))
        self.pg.goto("file://" + PAGE)
        self.pg.wait_for_timeout(1200)
        ctx.set_offline(True)

    def tearDown(self):
        self.assertEqual(self.errs, [])

    def act(self, a, wait=500):
        self.pg.evaluate("a=>{const e=document.querySelector(`#screen [data-act=\"${a}\"]`);if(!e)throw Error('no '+a);e.click()}", a)
        self.pg.wait_for_timeout(wait)

    def state(self, k, wait=900):
        self.pg.evaluate("k=>document.querySelector(`#stateButtons [data-state=\"${k}\"]`).click()", k)
        self.pg.wait_for_timeout(wait)

    def text(self, q=".mp-body"):
        return self.pg.evaluate("q=>[...document.querySelectorAll('#screen '+q)].map(e=>e.innerText).join(' | ')", q).replace("\n", " / ").replace("\u00a0", " ").replace("\u202f", " ")

    def stop(self, name):
        self.pg.evaluate("n=>{const s=document.querySelector('#screen #mp-stop');s.value=n;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}", name)
        self.pg.wait_for_timeout(500)

    def wait_text(self, needle, q=".mp-body", ms=45_000):
        for _ in range(ms // 250):
            if needle in self.text(q):
                return self.text(q)
            self.pg.wait_for_timeout(250)
        self.fail(f"{needle!r} never came: {self.text(q)[:600]}")

    def shot(self, name):
        if os.environ.get("MAP_SHOTS"):
            self.pg.screenshot(path=os.path.join(os.environ["MAP_SHOTS"], name + ".png"))

    def km(self):
        return float(re.search(r"([\d.]+) km", self.text(".mp-opt"))[1])

    def test_stops_their_order_and_the_way_through_them(self):
        self.state("route")
        plain = self.km()
        names = self.pg.evaluate("()=>[...document.querySelector('#screen #mp-stop').options].map(o=>o.value).filter(v=>v&&v!=='*')")
        inner = [n for n in names if n not in ("Kigali", "Kampala", "Douala")]
        self.assertEqual(len(inner), 2, names)
        self.stop(inner[0])
        self.stop("*")
        self.pg.fill("#mp-q", "-1.2790, 36.8080")
        self.pg.wait_for_timeout(300)
        self.act("map:hit:0", 900)
        self.stop(inner[1])
        self.assertIn(f"1. {inner[0]}", self.text("#mpStops"))
        long = self.km()
        self.assertGreater(long, plain)
        self.assertIn(f"Stop 1. {inner[0]}", self.text(".mp-steps"))
        self.act("map:stop-best", 900)
        self.assertRegex(self.text("#mpStops .mp-said"), r"Best order\. It saves|already the best order")
        self.assertLessEqual(self.km(), long)
        self.act("map:stop-best", 900)
        self.assertIn("already the best order", self.text("#mpStops .mp-said"))
        self.shot("stops")
        first = self.text("#mpStops .mp-line")
        self.act("map:stop-up:1")
        self.assertNotEqual(self.text("#mpStops .mp-line"), first)
        self.act("map:stop-off:2")
        self.act("map:stop-off:1")
        self.assertNotIn("2. ", self.text("#mpStops .mp-line"))
        ends = self.pg.evaluate("()=>['from','to'].map(k=>document.querySelector('#screen #mp-'+k).value)")
        self.act("map:swap")
        self.assertEqual(self.pg.evaluate("()=>['from','to'].map(k=>document.querySelector('#screen #mp-'+k).value)"), ends[::-1])
        self.act("map:ferry")
        self.assertIn("km", self.text(".mp-opt"))
        self.assertEqual(self.pg.evaluate("()=>document.querySelector('#screen [data-act=\"map:ferry\"]').getAttribute('aria-pressed')"), "true")
        # Guided to the stop first, then on to the end.
        here = re.search(r"1\. (.+?) /? ?(Remove|$)", self.text("#mpStops .mp-line"))[1].strip(" /")
        self.act("map:nav", 900)
        self.assertIn(f"Next: {here}. Stops left: 1", self.text())
        self.act("map:faster")
        self.wait_text("Continue", ms=90_000)
        self.assertIn(here, self.text("h2"))
        self.shot("at-stop")
        self.act("map:onward", 900)
        self.assertNotIn("Stops left", self.text())
        self.assertIn("km left", self.text())

    def test_along_the_way_before_and_while_driving(self):
        self.state("route")
        before = self.km()
        self.pg.evaluate("()=>{document.querySelector('#screen #mpAlong').open=true}")
        self.act("map:along:shop", 900)
        self.assertRegex(self.text("#mpAlong .mp-line"), r"(\d+ min longer|No extra time)")
        self.shot("along")
        self.act("map:along-add:0", 900)
        self.assertIn("1. ", self.text("#mpStops .mp-line"))
        self.assertGreaterEqual(self.km(), before)
        self.act("map:stop-off:0")
        self.act("map:nav", 900)
        self.act("map:along:fuel", 900)
        seen = self.text("#mpAlong")
        self.assertRegex(seen, r"longer|No extra time|Nothing found")
        self.act("map:along:shop", 900)
        self.act("map:along-add:0", 900)
        self.assertIn("Stops left: 1", self.text())

    def test_a_report_from_behind_the_wheel_and_is_it_still_there(self):
        self.state("guide", 1500)
        self.act("map:tell")
        self.assertIn("Roadworks", self.text("#mpTell"))
        self.shot("tell")
        self.act("map:tell-object", 400)
        self.assertRegex(self.text(".mp-says"), r"Object on the road.*Thank you")
        self.act("map:pothole")
        self.act("map:faster", 200)
        self.wait_text("still there?", ms=60_000)
        self.shot("still")
        self.act("map:still:0", 300)
        self.assertNotIn("still there?", self.text())
        self.act("map:up", 900)
        self.act("map:less", 300)
        for k in ("up", "less"):
            self.assertEqual(self.pg.evaluate("k=>document.querySelector(`#screen [data-act=\"map:${k}\"]`).getAttribute('aria-pressed')", k), "true")
        self.shot("north-up")

    def test_the_parked_car(self):
        self.state("guide", 900)
        self.act("map:faster", 200)
        self.wait_text("I parked here", ms=90_000)
        self.pg.evaluate("()=>{document.querySelector('#screen #mpPark').open=true}")
        self.pg.fill("#mp-parked", "Level 2, by the lift")
        self.act("map:car")
        self.assertIn("Saved", self.text(".mp-said"))
        self.act("map:stop")
        self.act("map:tab:explore", 900)
        self.assertRegex(self.text("#mpCar"), r"Your vehicle.*Level 2, by the lift.*Parked")
        self.shot("parked")
        self.act("map:car-back", 900)
        self.assertEqual(self.pg.evaluate("()=>document.querySelector('#screen [data-act=\"map:mode:walk\"]').getAttribute('aria-pressed')"), "true")
        self.act("map:tab:explore", 600)
        self.act("map:car-off")
        self.assertEqual(self.text("#mpCar"), "")

    def own(self, name, mark="Blue gate"):
        self.state("place")
        self.pg.evaluate("()=>{document.querySelector('#screen #mpDoor').open=true}")
        self.pg.fill("#mp-name", name)
        self.pg.fill("#mp-mark", mark)
        self.act("map:save")

    def open_part(self, sel):
        self.pg.evaluate("q=>{document.querySelector('#screen '+q).open=true}", sel)

    def test_home_work_and_lists_in_full(self):
        self.state("explore")
        self.act("map:role-go:home")
        self.assertIn("Save a place first", self.text(".mp-said"))
        self.own("Grace")
        place = self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:role-home:\"]').dataset.act.split(':')[2]")
        self.act(f"map:role-home:{place}")
        self.act("map:tab:explore", 700)
        self.assertRegex(self.text("#mpRoles"), r"Home")
        self.open_part("#mpLists")
        self.pg.fill("#mp-list", "Weekend")
        self.act("map:x-list")
        self.act(f"map:mine:{place}", 700)
        self.act(f"map:x-in:0:{place}")
        self.act("map:tab:explore", 700)
        self.open_part("#mpLists")
        self.act("map:x-ledit:0")
        self.pg.fill("#mp-lname", "Sunday")
        self.pg.fill(f"#mp-note-{place}", "Bring bread")
        self.act("map:x-lsign:0:★")
        self.shot("list")
        self.act("map:x-lsave:0")
        self.assertRegex(self.text("#mpLists"), r"★ Sunday.*Bring bread")
        with self.pg.expect_download() as d:
            self.act("map:x-lout:0")
        self.assertIn("Grace", open(d.value.path(), encoding="utf-8").read())
        self.act("map:x-lhide:0")
        self.act("map:role-go:home", 900)
        self.assertEqual(self.pg.evaluate("()=>document.querySelector('#screen #mp-to').value"), "Grace")

    def test_places_from_a_file_and_an_area_with_a_name(self):
        self.state("explore")
        self.open_part("#mpBring")
        self.pg.set_input_files("#mp-own-file", {"name": "p.csv", "mimeType": "text/csv", "buffer": b"name,latitude,longitude\nAunt,-1.2850,36.8230\nNowhere,200,0\n"})
        self.pg.wait_for_timeout(600)
        self.assertIn("Ready: 1. Need fixing: 1", self.text("#mpBring"))
        self.act("map:x-bring")
        self.assertIn("Places added: 1", self.text("#mpBring"))
        self.state("place", 1500)
        self.act("map:tab:explore", 900)
        self.open_part("#mpSaved")
        self.act("map:x-area", 900)
        if "Remove" in self.text("#mpSaved"):
            self.act("map:x-aname:0")
            self.pg.fill("#mp-x-area", "Office")
            self.act("map:x-anamed:0")
            self.assertIn("Office", self.text("#mpSaved"))
            self.act("map:x-anew:0", 900)
            self.assertIn("Saved", self.text("#mpSaved"))

    def test_any_place_shared_reached_and_passed_by(self):
        self.state("place")
        self.act("map:send-place")
        self.assertIn("app.lynkomni.com/map#", self.text())
        self.assertIn("sees only this point", self.text())
        self.act("map:far:20", 900)
        self.assertRegex(self.text("#mpReach"), r"Inside the line: Car, within 20 min")
        self.shot("reach")
        ways = self.pg.evaluate("()=>!!document.querySelector('#screen [data-act=\"map:by-here\"]')")
        if not ways:
            self.state("route")
            self.pg.fill("#mp-q", "-1.2790, 36.8080")
            self.pg.wait_for_timeout(300)
            self.act("map:hit:0", 900)
        self.act("map:by-here", 900)
        self.assertIn("Go by ", self.text(".mp-steps"))
        self.act("map:nav", 600)
        self.act("map:faster", 200)
        self.wait_text("km left", ms=5_000)
        link = self.pg.evaluate("()=>location.href.split('#')[0]") + "#-1.2850,36.8230"
        p2 = self.pg.context.new_page()
        self.pg.context.set_offline(False)
        p2.goto(link)
        p2.wait_for_timeout(1500)
        self.assertIn("-1.28500", p2.evaluate("()=>document.querySelector('#screen .mp-body').innerText"))

    def test_leaving_on_time_sending_the_way_and_a_wrong_direction(self):
        self.state("route")
        self.open_part("#mpBy")
        self.pg.fill("#mp-by", "16:30")
        self.act("map:by")
        go = self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:remind:\"]').dataset.act")
        self.act(go)
        self.assertRegex(self.text("#mpBy"), r"Reminder at .*It works only while LynkMap")
        self.act("map:unremind")
        soon = f"map:remind:{int(time.time()) + 1}"      # the same button, for a moment that comes at once
        self.pg.evaluate("([a, b])=>{document.querySelector(`#screen [data-act=\"${a}\"]`).dataset.act=b}", [go, soon])
        self.act(soon, 3_000)
        self.assertRegex(self.text(".mp-says"), r"Time to leave for ")
        self.open_part("#mpSend")
        with self.pg.expect_download() as d:
            self.act("map:send-file")
        lines = open(d.value.path(), encoding="utf-8").read().split("\n")
        self.assertRegex(lines[0], r"Upper Hill")
        self.assertRegex(lines[2], r"^1\. ")
        self.assertRegex(lines[-1], r"You have arrived")
        self.open_part("#mpWrong")
        self.act("map:wrong-way")
        self.assertIn("A person checks it", self.text("#mpWrong"))
        self.shot("send")

    def test_the_trip_is_shared_until_the_end_and_a_quicker_way_is_offered(self):
        self.state("guide", 1200)
        self.act("map:share-trip")
        self.assertIn("Choose who can see this first.", self.text(".mp-says"))
        self.act("map:x-seer:Amina", 300)
        self.act("map:share-trip")
        self.assertIn("Shared until you arrive", self.text(".mp-says"))
        self.act("map:queue")
        self.wait_text("There is a quicker way", ms=45_000)
        self.shot("quicker")
        left = self.text("#mpArr")
        self.act("map:faster-yes", 900)
        self.assertNotIn("There is a quicker way", self.text())
        self.assertNotEqual(self.text("#mpArr"), left)
        self.act("map:share-trip")
        self.assertIn("Nobody sees where you are", self.text(".mp-says"))

    def shop(self):
        self.state("shops")
        self.act("map:shop:s1", 900)

    def test_the_card_of_a_shop(self):
        self.state("shops")
        self.act("map:ca-filter:parking")
        self.assertNotIn("Safi", self.text("#mpShops"))
        self.act("map:ca-filter:parking")
        self.act("map:shop:s1", 900)
        self.assertRegex(self.text("#mpCard"), r"Message.*Order now")
        self.assertTrue(self.pg.evaluate("()=>!!document.querySelector('#screen #mpCard .ph-pic img')"), "the picture of the shop is shown")
        self.shot("card")
        self.act("map:ca-open:order:s1")
        self.assertIn("This opens LynkMarket", self.text("#mpCard"))
        for part, has in (("#mpHours", "Monday"), ("#mpItems", "65"), ("#mpHas", "Step-free"), ("#mpReviews", "Write a review")):
            self.open_part(part)
            self.assertIn(has, self.text(part))
        self.pg.fill("#mp-ca-text", "Fresh bread")
        sys.path.insert(0, ROOT)
        from tools import picture_samples as PS
        self.pg.set_input_files("#mpRevPic", {"name": "bread.png", "mimeType": "image/png", "buffer": PS.png_bytes(PS.scene(1200, 1200))})
        self.pg.wait_for_timeout(2500)
        self.act("map:ca-review:s1")
        self.assertRegex(self.text("#mpReviews"), r"after a check.*Fresh bread")
        self.assertTrue(self.pg.evaluate("()=>!!document.querySelector('#screen #mpReviews .mp-line .ph-pic img')"), self.text("#mpReviews"))
        self.shot("review")
        self.open_part("#mpAsks")
        self.pg.fill("#mp-ca-ask", "Is there parking?")
        self.act("map:ca-ask:s1")
        self.assertRegex(self.text("#mpAsks"), r"answers you in LynkChat.*Is there parking\?.*Sent")
        self.open_part("#mpFix")
        self.act("map:ca-fix")
        self.assertIn("Write what is right first", self.text("#mpFix"))
        self.pg.fill("#mp-ca-right", "Open from 7")
        self.act("map:ca-fix")
        self.assertIn("A person checks it", self.text("#mpFix"))
        self.act("map:tab:explore", 700)
        self.act("map:tab:explore", 700)
        self.open_part("#mpFixes")
        self.assertRegex(self.text("#mpFixes"), r"opening hours are wrong.*Open from 7.*Sent")

    def test_a_missing_place_a_plan_a_taxi_and_charging(self):
        self.state("place")
        self.open_part("#mpFix")
        self.assertIn("A place is missing here", self.pg.evaluate("()=>document.querySelector('#screen #mpFix').textContent"))
        self.state("explore")
        self.open_part("#mpAsk")
        self.pg.fill("#mp-ask", "From Upper Hill to Westlands with a pharmacy and fuel on the way")
        self.act("map:asked", 1500)
        self.assertRegex(self.text(".mp-said"), r"Plan: Upper Hill → .*Pharmacy.*→ Westlands|Plan: Upper Hill → .*Fuel.*→ Westlands")
        self.shot("plan")
        self.act("map:plan-use", 1200)
        self.assertRegex(self.text("#mpStops .mp-line"), r"1\. .*2\. ")
        self.act("map:stop-off:1")
        self.act("map:stop-off:0")
        self.act("map:by-taxi")
        self.assertIn("This opens LynkBooking", self.text())
        self.open_part("#mpVehicle")
        self.act("map:electric")
        self.pg.fill("#mp-veh-batt", "12")
        self.pg.fill("#mp-veh-range", "100")
        self.act("map:vehicle", 900)
        self.assertRegex(self.text("#mpVehicle"), r"Charge at .*: about |battery")
        self.pg.evaluate("()=>{const s=document.querySelector('#mp-veh-plug');s.value='NACS';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}")
        self.act("map:vehicle", 900)
        self.assertIn("No charging point here has the plug NACS.", self.text("#mpVehicle"))

    def test_a_list_made_together(self):
        self.own("Grace")
        place = self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:role-home:\"]').dataset.act.split(':')[2]")
        self.act("map:tab:explore", 700)
        self.open_part("#mpLists")
        self.pg.fill("#mp-list", "Weekend")
        self.act("map:x-list")
        self.act(f"map:mine:{place}", 700)
        self.act(f"map:x-in:0:{place}")
        self.act("map:tab:explore", 700)
        self.open_part("#mpLists")
        self.act("map:x-lshare:0")
        self.assertRegex(self.text("#mpLists"), r"♥ 1.*Anyone with the link sees this list until")
        self.act(f"map:x-lvote:0:{place}")
        self.assertIn("♥ 2", self.text("#mpLists"))
        self.act("map:x-ladd:0")
        self.assertRegex(self.text("#mpLists"), r"Eastleigh.*Paul")
        self.shot("together")
        self.act("map:x-lshare:0")
        self.assertNotIn("♥", self.text("#mpLists"))

    def test_public_transport_and_what_official_stations_say(self):
        self.state("route")
        self.act("map:mode:bus", 900)
        seen = self.text("#mpTransit")
        self.assertRegex(seen, r"(Fastest|Nothing more leaves)")
        self.assertIn("Timetable: Sample", seen)
        self.pg.fill("#mp-by", "16:30")
        self.act("map:by", 1200)
        self.assertRegex(self.text("#mpTransit"), r"towards .*Get off at")
        self.shot("transit")
        self.act("map:tt-full:seats")
        self.assertIn("helps others", self.text("#mpTransit"))
        self.act("map:tt-step", 900)
        self.act("map:tt-ticket")
        self.assertIn("This opens LynkBooking", self.text())
        self.state("place")
        self.assertRegex(self.text("#mpAir"), r"Air quality: Fair")
        self.shot("air")
        self.pg.fill("#mp-q", "Eastleigh")
        self.pg.wait_for_timeout(300)
        self.act("map:hit:0", 900)
        self.assertRegex(self.text("#mpAir"), r"Official warning: Fire")

    def test_a_business_goes_to_its_storefront_to_change_its_card(self):
        self.state("shop")
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:w-front:\"]').dataset.act"))
        self.assertRegex(self.text(), r"This opens Storefront with ")

    def test_reading_reviews_and_what_waits_at_the_end(self):
        self.state("shops")
        self.act("map:shops-good", 700)
        self.assertNotIn("Fewer than 5 reviews", self.text("#mpShops"))
        self.act("map:shops-good", 700)
        self.act("map:shop:s1", 700)
        self.open_part("#mpReviews")
        got = self.text("#mpReviews")
        self.assertRegex(got, r"Ama[\s\S]*Friendly people[\s\S]*The business answered: We are sorry")
        self.assertNotIn("I found everything", got)
        self.assertRegex(got, r"Good, but the queue is long on Saturday[\s\S]*Translated from Swahili")
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:rv-own:\"]').dataset.act"), 400)
        self.assertIn("Pazuri, lakini foleni", self.text("#mpReviews"))
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:rv-own:\"]').dataset.act"), 400)
        self.act("map:rv-more", 500)
        self.assertIn("I found everything", self.text("#mpReviews"))
        self.pg.evaluate("()=>{const s=document.querySelector('#screen #mp-rv-sort');s.value='low';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}")
        self.act("map:rv-find", 500)
        self.assertRegex(self.text("#mpReviews"), r"It was closed when I came[\s\S]*Good, but")
        self.pg.fill("#mp-rv-word", "queue")
        self.act("map:rv-find", 500)
        self.assertNotIn("Friendly people", self.text("#mpReviews"))
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:rv-ask:LOREV\"]').dataset.act"), 500)
        self.shot("reviews")
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:rv-send:\"]').dataset.act"), 500)
        self.assertRegex(self.text("#mpReviews"), r"nobody is told who reported it[\s\S]*No review has this word|nobody is told who reported it")
        self.assertNotIn("the queue is long", self.text("#mpReviews"))

    def test_a_list_planned_over_days_and_my_sign_on_the_way(self):
        ids = []
        for name, at in (("One", "-1.2850, 36.8200"), ("Two", "-1.2700, 36.8110"), ("Three", "-1.2900, 36.8300")):
            self.pg.fill("#mp-q", at)
            self.pg.wait_for_timeout(500)
            self.act("map:hit:0", 900)
            self.open_part("#mpDoor")
            self.pg.fill("#mp-name", name)
            self.pg.fill("#mp-mark", "Blue gate")
            self.act("map:save")
            ids.append(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:role-home:\"]').dataset.act.split(':')[2]"))
        self.act("map:tab:explore", 700)
        self.open_part("#mpLists")
        self.pg.fill("#mp-list", "Trip")
        self.act("map:x-list")
        for i in ids:
            self.act("map:tab:explore", 500)
            self.act(f"map:mine:{i}", 600)
            self.act(f"map:x-in:0:{i}")
        self.act("map:tab:explore", 700)
        self.open_part("#mpLists")
        self.open_part("#mpDays0")
        self.act("map:x-days:0", 700)
        got = self.text("#mpDays0")
        self.assertRegex(got, r"Day 1: [\s\S]*09:00[\s\S]*Day 2: ")
        self.shot("days")
        self.act("map:x-dayway:0", 1500)
        self.assertTrue(self.pg.evaluate("()=>!!document.querySelector('#screen [data-act=\"map:nav\"]')"), self.text()[:400])
        self.act("map:nav", 900)
        self.open_part("#mpSign")
        self.act("map:sign:car", 400)
        self.assertEqual(self.pg.evaluate("()=>document.querySelector('#screen [data-act=\"map:sign:car\"]').getAttribute('aria-pressed')"), "true")
        self.assertTrue(self.pg.evaluate("()=>document.querySelector('#screen .mp-puck path').getAttribute('d').startsWith('M18 8')"))
        self.shot("sign")

    def test_signs_at_the_turns_a_breakdown_and_what_is_open_then(self):
        self.state("route")
        self.assertRegex(self.text(), r"Turn right: Haile Selassie Avenue, by Nuru")
        self.state("guide", 1200)
        self.act("map:broke", 500)
        self.assertRegex(self.text("#mpBroke"), r"Stop where you are safe[\s\S]*Repair · Sample")
        self.shot("broke")
        self.act("map:tell-object", 500)
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:broke-go:\"]').dataset.act"), 900)
        self.assertFalse(self.pg.evaluate("()=>!!document.querySelector('#mpBroke')"))
        self.assertIn("Repair · Sample", self.text())
        self.state("sharedlist")
        self.act("map:op-keep", 500)
        self.act("map:op-close", 500)
        self.open_part("#mpLists")
        i = self.pg.evaluate("()=>[...document.querySelectorAll('#screen [data-act^=\"map:x-lopen:\"]')].pop().dataset.act")
        self.act(i, 400)
        n = i.split(":")[-1]
        self.assertRegex(self.text(f"#mpThen{n}"), r"Westlands[\s\S]*(Open then|Closed then|Hours unknown)")
        self.pg.evaluate("()=>{const e=document.querySelector('#mp-x-lhour');e.value='3';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}")
        self.pg.wait_for_timeout(400)
        self.assertEqual(self.pg.evaluate("()=>document.querySelector('#mp-x-lhour').value"), "3")
        self.shot("then")

    def test_the_price_of_a_litre_on_the_way(self):
        self.state("route")
        self.open_part("#mpAlong")
        self.act("map:along:fuel", 900)
        got = self.text("#mpAlong")
        self.assertRegex(got, r"for one litre \(Petrol\)[\s\S]*Told by 4 people, the newest 2 h")
        price = lambda: [float(x) for x in re.findall(r"KES\s?([\d.]+) for one litre", self.text("#mpAlong"))]
        self.act("map:fp-cheap", 500)
        self.assertEqual(price(), sorted(price()))
        self.assertGreater(len(price()), 1)
        self.shot("fuel")
        first = self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:fp-open:a\"]').dataset.act")
        self.act(first, 300)
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:fp-send:\"]').dataset.act"), 300)
        self.assertIn("Type the price of one litre.", self.text("#mpAlong"))
        self.pg.fill("#mp-fuel-told", "161")
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:fp-send:\"]').dataset.act"), 600)
        self.assertRegex(self.text("#mpAlong"), r"Thank you[\s\S]*|Told by 5 people")
        self.act(self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:fp-use:\"]').dataset.act"), 900)
        self.assertRegex(self.text("#mpVehicle"), r"Fuel for this trip: .* about KES")

    def test_who_shares_with_me_my_choices_and_a_place_on_my_phone(self):
        self.state("explore")
        self.open_part("#mpPeople")
        self.act("map:x-people", 900)
        self.assertRegex(self.text("#mpPeople"), r"Amina[\s\S]*Last seen 1 min ago[\s\S]*Paul[\s\S]*4 min")
        self.shot("people")
        self.act("map:x-peoff:2", 400)
        self.assertIn("Put back", self.text("#mpPeople"))
        self.act("map:x-peat:1", 700)
        self.state("route")
        self.act("map:mode:motorbike", 700)
        self.act("map:ferry", 400)
        pressed = lambda a: self.pg.evaluate("a=>document.querySelector(`#screen [data-act='${a}']`).getAttribute('aria-pressed')", a)
        self.assertEqual(pressed("map:usual"), "false")
        self.act("map:usual", 400)
        self.assertEqual(pressed("map:usual"), "true")
        self.pg.reload()
        self.pg.wait_for_timeout(2500)
        self.state("route")
        self.assertEqual((pressed("map:mode:motorbike"), pressed("map:ferry"), pressed("map:usual")), ("true", "true", "true"))
        self.act("map:usual", 400)
        self.state("place")
        self.act("map:send-place", 500)
        self.open_part("#mpPhone")
        self.assertTrue(self.pg.evaluate("()=>!!document.querySelector('#mpPhone svg')"))
        self.shot("phone")

    def test_opening_what_somebody_shared(self):
        self.state("sharedlist")
        self.assertRegex(self.text("#mpOpened"), r"A list shared with you[\s\S]*Amina: Best in the evening[\s\S]*♥ 2")
        self.act("map:op-vote:1", 500)
        self.assertIn("♥ 3", self.text("#mpOpened"))
        self.act("map:op-write:2", 400)
        self.pg.fill("#mp-op-note", "Call me: 0712 345 678")
        self.act("map:op-say:2", 400)
        self.assertIn("Leave out phone numbers", self.text("#mpOpened"))
        self.pg.fill("#mp-op-note", "Good coffee")
        self.act("map:op-say:2", 500)
        self.assertIn("You: Good coffee", self.text("#mpOpened"))
        self.shot("opened")
        self.pg.fill("#mp-q", "-1.2790, 36.8080")
        self.pg.wait_for_timeout(500)
        self.act("map:hit:0", 900)
        self.pg.fill("#mp-op-name", "Quiet garden")
        self.act("map:op-add", 700)
        self.assertRegex(self.text("#mpOpened"), r"Quiet garden")
        self.act("map:op-keep", 500)
        self.assertIn("Kept. You find it in Explore.", self.text("#mpOpened"))
        self.act("map:op-close", 500)
        self.assertIn("Weekend" if "Weekend" in self.text("#mpLists") else "Quiet garden", self.text())
        self.state("sharedplace")
        self.assertIn("A place shared with you", self.text("#mpOpened"))
        self.state("person")
        self.assertRegex(self.text("#mpOpened"), r"Amina shares their position with you[\s\S]*Last seen 1 min ago")
        self.act("map:op-go", 1200)
        self.assertTrue(self.pg.evaluate("()=>!!document.querySelector('#screen [data-act=\"map:nav\"]')"))
        self.state("ended")
        self.assertIn("This link has ended", self.text("#mpOpened"))

    def test_a_business_writes_its_own_card(self):
        self.state("shop")
        pid = self.pg.evaluate("()=>document.querySelector('#screen [data-act^=\"map:w-bc-edit:\"]').dataset.act")
        self.act(pid, 700)
        self.pg.fill("#mp-bz-offers", "")
        self.act("map:w-bc-save")
        self.assertIn("Write what people find here first.", self.text())
        self.pg.fill("#mp-bz-offers", "Lamps, Batteries")
        for k, v in (("a0", "00:00"), ("b0", "00:00")):
            self.pg.fill(f"#mp-bz-{k}-all", v)
        self.act("map:w-bc-day:0")
        self.act("map:w-bc-has:toilet")
        self.act("map:w-bc-phone")
        self.shot("biz")
        self.act("map:w-bc-save", 700)
        self.assertIn("Saved. Tap the place on the map", self.text())
        self.act("map:tab:explore", 700)
        self.open_part("#mpShops")
        self.pg.fill("#mp-shop", "lamps")
        self.act("map:shops", 700)
        self.assertRegex(self.text("#mpShops"), r"Safi Shop[\s\S]*Lamps, Batteries[\s\S]*Open now")

if __name__ == "__main__":
    unittest.main()
