// Drives the built console in a simulated browser (jsdom) against fixtures.js and records every screen and API request.
// Not run directly: `npm run test:render` (tests/render/run.js) bundles the app and calls this once per scenario.
//   scenarios: A owner, E admin, D responder, C viewer (each clicks through every page, dialog, form, and button), B sign-in + forced password change
process.env.TZ='UTC';
const fs=require('fs'); const {JSDOM}=require('jsdom'); const fixtures=require('./fixtures');
const [,, bundle, scenario, outFile]=process.argv;
const dom=new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>',{url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window;
for(const k of Object.getOwnPropertyNames(w)){ if(!(k in globalThis)) { try{ Object.defineProperty(globalThis,k,{value:w[k],configurable:true,writable:true}) }catch{} } }
for(const k of ['window','document','navigator','localStorage','sessionStorage','location','history']) Object.defineProperty(globalThis,k,{value:w[k]??w.document?.[k],configurable:true,writable:true});
globalThis.window=w; globalThis.self=w; globalThis.IS_REACT_ACT_ENVIRONMENT=true;
for(const k of ['FormData','Event','CustomEvent','KeyboardEvent','MouseEvent','File','FileReader']) if(w[k]) Object.defineProperty(globalThis,k,{value:w[k],configurable:true,writable:true});
w.URL.createObjectURL=()=>'blob:fake'; w.URL.revokeObjectURL=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){}; w.open=()=>null;
const RealDate=Date, FIXED=RealDate.parse(fixtures.NOW);
class FakeDate extends RealDate{constructor(...a){ if(a.length===0) super(FIXED); else super(...a)} static now(){return FIXED}}
globalThis.Date=FakeDate; w.Date=FakeDate;
let seed=1; Math.random=()=>{seed=(seed*16807)%2147483647; return seed/2147483647};
const realSetTimeout=globalThis.setTimeout.bind(globalThis);
// virtual clock: timers run only when the scenario advances time, so results cannot depend on how fast the code runs
let vnow=0, tseq=0; const vtimers=new Map();
const vSetTimeout=(fn,ms=0,...a)=>{ if(ms>=500) return 0; /* toasts never auto-dismiss */ const id=++tseq; vtimers.set(id,{at:vnow+Math.max(0,+ms||0),fn,a}); return id };
const vClearTimeout=id=>{vtimers.delete(id)};
globalThis.setTimeout=vSetTimeout; w.setTimeout=vSetTimeout; globalThis.clearTimeout=vClearTimeout; w.clearTimeout=vClearTimeout;
globalThis.setInterval=()=>0; w.setInterval=()=>0; globalThis.clearInterval=()=>{}; w.clearInterval=()=>{};
Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async()=>{}},configurable:true});
w.confirm=()=>true; w.alert=()=>{}; w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
globalThis.confirm=w.confirm;
const calls=[]; const errors=[];
const origError=console.error; console.error=(...a)=>{errors.push(a.map(String).join(' ').slice(0,300))};
globalThis.fetch=async(url,init={})=>{
  const method=(init.method||'GET').toUpperCase(); const path=String(url).replace(/^\/backend/,'');
  let body; try{ body=init.body?JSON.parse(init.body):undefined }catch{}
  calls.push(method+' '+path+(body&&method!=='GET'?' '+JSON.stringify(Object.keys(body).sort()):''));
  const [status,payload]=fixtures.respond(method,path,body);
  return new Response(payload==null?null:JSON.stringify(payload),{status,headers:{'content-type':'application/json'}});
};
const React=require('react'); const {act}=React; const {createRoot}=require('react-dom/client');
const mod=require(require('path').resolve(bundle)); const Home=mod.default;
const snaps={}; const order=[];
const snap=name=>{ if(snaps[name]!==undefined) name=name+' ~'+order.length; snaps[name]=document.body.innerHTML; order.push(name) }; // every step keeps its own snapshot
const realYield=()=>new Promise(r=>realSetTimeout(r,0));
const advance=async ms=>{ const target=vnow+ms; let fired=0; for(;fired++<200;){ let pick=null; for(const [id,t] of vtimers) if(t.at<=target&&(!pick||t.at<pick.t.at||(t.at===pick.t.at&&id<pick.id))) pick={id,t}; if(!pick) break; vnow=pick.t.at; vtimers.delete(pick.id); await act(async()=>{pick.t.fn(...pick.t.a); await realYield()}); } vnow=target };
const settle=async(n=6)=>{for(let i=0;i<n;i++){ await act(async()=>{await realYield()}); await advance(60); }};
const click=async el=>{await act(async()=>{el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}))});await settle(3)};
const setValue=async(el,val)=>{const proto=el.tagName==='SELECT'?w.HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?w.HTMLTextAreaElement.prototype:w.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,val);await act(async()=>{el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))});};
const submit=async form=>{await act(async()=>{form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}))});await settle(4)};
const btnByText=(t)=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);
const closeOverlays=async()=>{
  for(let i=0;i<6;i++){
    const veil=document.querySelector('.veil, .context-backdrop'); if(!veil) return;
    await act(async()=>{veil.dispatchEvent(new w.MouseEvent('mousedown',{bubbles:true}));veil.dispatchEvent(new w.MouseEvent('click',{bubbles:true}))}); await settle(2);
    if(!document.querySelector('.veil, .context-backdrop')) return;
    const b=['Cancel','Close','Done','Discard'].map(btnByText).find(Boolean); if(b) await click(b); else return;
  }
};

const dialogButtons=()=>[...document.querySelectorAll('.veil button, .context-menu button')].filter(b=>!b.disabled&&b.type!=='submit'&&!/Sign out/.test(b.textContent));
// fill every field in the open dialog, submit its forms, then (reopening each time) press each of its buttons once
async function workDialog(key,reopen){
  if(!document.querySelector('.veil, .context-menu')) return;
  const fields=[...document.querySelectorAll('.veil input, .veil textarea, .veil select')].filter(f=>!f.readOnly&&!f.disabled&&!['checkbox','radio','hidden','submit','button'].includes(f.type));
  for(const f of fields){ const v=f.tagName==='SELECT'?(f.options[f.options.length>1?1:0]||{}).value:f.type==='number'?'5':f.type==='datetime-local'?'2026-02-01T09:00':f.type==='email'?'a@b.co':f.type==='password'?'horse-battery-staple-9':f.type==='url'?'https://example.test/x':'x1'; if(v!==undefined) await setValue(f,v); }
  if(fields.length){ snap(`${key} | filled`); }
  for(const form of [...document.querySelectorAll('.veil form')]){ await submit(form); snap(`${key} | submitted`); if(!document.querySelector('.veil')) break; }
  const n=dialogButtons().length;
  for(let k=0;k<n&&k<12;k++){
    await closeOverlays(); await reopen(); if(!document.querySelector('.veil, .context-menu')) break;
    const b=dialogButtons()[k]; if(!b) break; const text=b.textContent.trim().slice(0,28)||b.getAttribute('aria-label')||'';
    await click(b); await settle(4); snap(`${key} | dialog button ${k} ${text}`);
  }
  await closeOverlays();
}
(async()=>{
  const root=createRoot(document.getElementById('root'));
  if(scenario==='B'){ fixtures.state.loggedIn=false; fixtures.state.mustChange=true; }
  fixtures.state.role={A:'owner',C:'viewer',D:'responder',E:'admin'}[scenario]||'owner';
  await act(async()=>{root.render(React.createElement(Home))});
  snap('00-initial'); await settle(12); snap('01-after-load');
  if(scenario==='B'){
    for(const label of ['Tenant first-time setup','Tenant recovery','Sign in']){ const t=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label); if(t){await click(t); snap('B-tab-'+label)} }
    const form=document.querySelector('form'); const inputs=[...document.querySelectorAll('form input')];
    for(const i of inputs){ if(i.type==='password') await setValue(i,'K7M2-QX9R-4TVB'); else if(i.type==='email'||/mail/i.test(i.name||'')) await setValue(i,'owner@relayops.local'); }
    await submit(document.querySelector('form')); await settle(8); snap('B-after-sign-in');
    const pw=[...document.querySelectorAll('form input[type=password]')];
    if(pw.length===3){ await setValue(pw[0],'K7M2-QX9R-4TVB'); await setValue(pw[1],'horse-battery-staple-9'); await setValue(pw[2],'horse-battery-staple-9'); snap('B-password-filled'); await submit(document.querySelector('form')); await settle(12); snap('B-after-password-change'); }
  } else {
    const labels=[...document.querySelectorAll('.navitem')].map(n=>n.textContent.trim());
    order.push('# nav: '+labels.join(' | '));
    const pageLabels=labels.filter(l=>!/Sign out/.test(l));
    const goto=async l=>{const n=[...document.querySelectorAll('.navitem')].find(x=>x.textContent.trim()===l); if(n){await click(n);await settle(8)}};
    for(const label of pageLabels){
      await goto(label); snap('A:'+label);
      const count=[...document.querySelectorAll('main button')].filter(b=>!b.disabled).length;
      for(let i=0;i<count;i++){
        await goto(label);
        const btns=[...document.querySelectorAll('main button')].filter(b=>!b.disabled);
        const b=btns[i]; if(!b) break; const text=b.textContent.trim().slice(0,30)||b.getAttribute('aria-label')||b.title.slice(0,20);
        if(/Sign out|Delete|Remove|Disable|Revoke/.test(text)) continue;
        await click(b); await settle(5); snap(`A:${label}#${i} ${text}`);
        await workDialog(`A:${label}#${i}`,async()=>{await goto(label); const bs=[...document.querySelectorAll('main button')].filter(x=>!x.disabled); if(bs[i]){await click(bs[i]); await settle(4)}});
        await closeOverlays();
      }
    }

    // relay details: select each relay, right-click it, then click every control in the detail panel
    const deskLabel=labels.find(l=>/Relay desk/.test(l));
    const rowsNow=()=>[...document.querySelectorAll('.incident[role=button]')];
    const rowCount=(await goto(deskLabel), rowsNow().length);
    for(let r=0;r<rowCount;r++){
      const select=async()=>{await goto(deskLabel); const row=rowsNow()[r]; if(row){await click(row); await settle(6)}};
      await select(); snap(`R${r}:selected`);
      await goto(deskLabel); { const row=rowsNow()[r]; if(row){ await act(async()=>{row.dispatchEvent(new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:60,clientY:60}))}); await settle(3); snap(`R${r}:context-menu`); await closeOverlays(); } }
      await select();
      const count=[...document.querySelectorAll('main button')].filter(b=>!b.disabled).length;
      for(let j=0;j<count;j++){
        await select();
        const b=[...document.querySelectorAll('main button')].filter(x=>!x.disabled)[j]; if(!b) break;
        const text=b.textContent.trim().slice(0,30)||b.getAttribute('aria-label')||b.title.slice(0,20);
        if(/Sign out|Delete|Remove|Disable|Revoke/.test(text)) continue;
        await click(b); await settle(5); snap(`R${r}#${j} ${text}`);
        await workDialog(`R${r}#${j}`,async()=>{await select(); const bs=[...document.querySelectorAll('main button')].filter(x=>!x.disabled); if(bs[j]){await click(bs[j]); await settle(4)}});
        await closeOverlays();
      }
    }
  }
  const out={order,snaps,calls,errors:[...new Set(errors)]}; fs.writeFileSync(outFile,JSON.stringify(out));
  console.log(`${scenario}: ${order.length} snapshots, ${calls.length} requests, ${out.errors.length} distinct console errors`);
  process.exit(0);
})().catch(e=>{console.error=origError;console.error('HARNESS FAILED',String(e&&e.stack||e).split('\n').slice(0,6).join('\n'));console.error('last steps:',order.slice(-3));console.error('last requests:',calls.slice(-4));process.exit(1)});
