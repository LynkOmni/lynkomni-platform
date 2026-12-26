// The typed search of LynkBooking understands its own example (a hotel for 2 tomorrow) and the first word of all 16 services in every
// interface language. Prints what fails; exits 1 when anything does. Run after "tsc -p ts" (tests/test_booking_page.py).
const ROOT = new URL('..', import.meta.url).pathname;
import fs from 'fs';
const {bfRead} = await import(ROOT + 'ts/dist/src/bookfind.js'), {BOOKFIND} = await import(ROOT + 'ts/dist/src/bookfind.generated.js');
const D=ROOT + 'web/bookcust/i18n/'; let n=0;
for(const f of fs.readdirSync(D)){const l=f.slice(0,-5),t=JSON.parse(fs.readFileSync(D+f)).texts,sp=k=>t[k].split(/[,،、，፣]/).map(x=>x.trim()).filter(Boolean);
 const names=Object.fromEntries(BOOKFIND.services.map(s=>[s.id,[...sp('bc_w_'+s.id),t['bc_s_'+s.id]]]));
 const o={names,lang:l==='sr-Latn'?'sr-Latn':l,today:'2026-12-25',currency:'USD',decimals:2,nights:sp('bc_w_nights'),tomorrow:[t.bc_w_tomorrow]};
 const r=bfRead(t.bc_eg,o); const bad=[r.svc!=='hotel'&&'svc='+r.svc,r.guests!==2&&'g='+r.guests,r.date!=='2026-12-26'&&'d='+r.date].filter(Boolean);
 const w=BOOKFIND.services.filter(s=>bfRead(sp('bc_w_'+s.id)[0],o).svc!==s.id).map(s=>s.id+':'+sp('bc_w_'+s.id)[0]+'→'+bfRead(sp('bc_w_'+s.id)[0],o).svc);
 if(bad.length||w.length) {n++;console.log(l,t.bc_eg,bad.join(' '),w.join('; '))}} process.exit(n ? 1 : 0);
