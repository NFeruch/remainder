'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('./core.js'),L=require('./ledger.js'),T=require('./tracker.js'),D=require('./dom.js'),H=require('./handoff.js');
const A='/c/00000000-0000-4000-8000-000000000001',B='/c/00000000-0000-4000-8000-000000000002';
const id=p=>p.split('/').at(-1);
const record=(n,role='user',tokens=400)=>({keys:[role+':'+n],tokens,role});
const clone=v=>structuredClone(v);
function storage(initial={}){
  let data=clone(initial),fail=false;
  return {async get(keys){return clone(Object.fromEntries(keys.filter(k=>k in data).map(k=>[k,data[k]])));},async set(values){if(fail)throw Error('QUOTA_BYTES');Object.assign(data,clone(values));},get data(){return data;},set fail(v){fail=v;}};
}
const flush=()=>new Promise(r=>setImmediate(r));
async function settled(){for(let i=0;i<8;i++)await flush();}
test('token estimate, threshold, supported route, compact retrieval and marker validation',()=>{
  assert.equal(C.estimate(''),0);assert.ok(C.estimate('hello world')>0);assert.equal(C.chatPath(A+'/'),A);assert.equal(C.eligible('/g/project/c/abc'),false);
  assert.equal(C.settings({threshold:0}).threshold,5000);assert.equal(C.settings({threshold:'invalid'}).threshold,20000);
  assert.match(C.guidance(30000,30000).text,/recommended/);assert.match(C.retrieval('Example','https://chatgpt.com'+A),/latest context/);
  assert.equal(C.parse('summary\n[done]','[done]'),'summary');assert.equal(C.parse('summary [done]','[done]'),null);assert.equal(C.parse('[done]','[done]'),null);assert.equal(C.parse('unfinished','[done]'),null);
});
test('modern user and assistant identities do not collide; old unit IDs resolve to UUID aliases',()=>{
  const u=C.identities('user','turn','turn','turn:0:user',null,'turn');
  const a=C.identities('assistant',null,'response response','turn:2:assistant',null,'turn');
  assert.equal(u[0],'user:turn');assert.equal(a[0],'assistant:response');assert.ok(a.includes('assistant:turn:2:assistant'));
  const merged=L.merge([{keys:['assistant:turn:2:assistant'],tokens:100,role:'assistant'}],[{keys:a,tokens:120,role:'assistant'},{keys:u,tokens:18,role:'user'}]);
  assert.deepEqual(L.counts(merged),{tokens:138,users:1});assert.equal(merged.records.length,2);
});
test('durable count is monotonic under partial remounts and streaming duplicates',()=>{
  const a=record('u','user',200),b=record('a','assistant',500);
  const first=L.merge([],[a,b]);const smaller=L.merge(first.records,[record('a','assistant',50),a]);
  assert.equal(smaller.changed,false);assert.deepEqual(L.counts(smaller),{tokens:700,users:1});
  const longer=L.merge(smaller.records,[record('a','assistant',700)]);assert.deepEqual(L.counts(longer),{tokens:900,users:1});
});
test('v1.0.15 legacy records and hide preference migrate without resetting them',async()=>{
  const s=storage({[L.legacyKey(A)]:{schema:2,entries:[['user:u',{role:'user',tokens:800}],['assistant:v',{role:'assistant',tokens:1000}]],hidden:true}});
  const store=L.makeStore(s),first=await store.transact(A);
  assert.deepEqual(L.counts(first),{tokens:1800,users:1});assert.equal(first.hidden,true);assert.equal(s.data[L.keyFor(A)].schema,3);
  assert.deepEqual(await L.makeStore(s).transact(A),first);
});
test('real reported pattern: observe 30 messages, scroll to 58, reload with only 30 mounted',async()=>{
  const s=storage(),store=L.makeStore(s),request=(p,o)=>store.transact(p,o);
  const all=Array.from({length:58},(_,i)=>[record('u'+i,'user',180),record('a'+i,'assistant',270)]).flat();
  let tracker=T.createTracker({request});tracker.open(A);await settled();tracker.observe(all.slice(56),id(A));await settled();
  assert.deepEqual([tracker.view().users,tracker.view().tokens],[30,13500]);
  tracker.observe(all.slice(0,60),id(A));await settled();assert.deepEqual([tracker.view().users,tracker.view().tokens],[58,26100]);
  tracker=T.createTracker({request});tracker.open(A);tracker.observe(all.slice(56),id(A));await settled();assert.deepEqual([tracker.view().users,tracker.view().tokens],[58,26100]);
  // A separate freshly started service worker reads the same persisted records.
  const restarted=L.makeStore(s);assert.deepEqual(L.counts(await restarted.transact(A)),{tokens:26100,users:58});
});
test('two tabs merging disjoint windows cannot erase each other or hidden preference',async()=>{
  const s=storage(),store=L.makeStore(s),request=(p,o)=>store.transact(p,o);
  const one=T.createTracker({request}),two=T.createTracker({request});
  one.open(A);two.open(A);await settled();
  one.observe([record('one')],id(A));two.observe([record('two')],id(A));one.hide(true);await settled();
  let state=await store.transact(A);assert.deepEqual(L.counts(state),{tokens:800,users:2});assert.equal(state.hidden,true);
  two.observe([record('three')],id(A));await settled();state=await store.transact(A);assert.equal(state.hidden,true);assert.equal(L.counts(state).users,3);
  two.external(A,state);assert.equal(two.view().hidden,true);two.hide(false);await settled();assert.equal((await store.transact(A)).hidden,false);
});
test('hide persists independently across refresh and separate chats',async()=>{
  const s=storage(),store=L.makeStore(s),request=(p,o)=>store.transact(p,o);
  let t=T.createTracker({request});t.open(A);await settled();t.observe([record('a')],id(A));t.hide(true);await settled();
  t=T.createTracker({request});t.open(A);await settled();assert.equal(t.view().hidden,true);assert.equal(t.view().users,1);
  t.open(B,['user:a']);await settled();assert.equal(t.view().hidden,false);assert.equal(t.view().users,0);t.observe([record('a')],id(B));await settled();assert.equal(t.view().users,1);
  t.open(A,['user:a']);await settled();assert.equal(t.view().hidden,true);
});
test('slow storage load cannot overwrite a newer conversation',async()=>{
  const s=storage(),store=L.makeStore(s);await store.transact(A,{records:[record('old')]});await store.transact(B,{records:[record('new'),record('new2')]});
  let releaseA;const gate=new Promise(r=>releaseA=r);
  const t=T.createTracker({request:async(p,o)=>{if(p===A)await gate;return store.transact(p,o);}});
  t.open(A);t.open(B,['user:old']);await settled();assert.equal(t.view().users,2);releaseA();await settled();assert.equal(t.view().users,2);
});
test('route guard refuses stale DOM and handles reused nodes with confirmed transcript identity',()=>{
  const gate=T.makeGate(B,['user:old'],0);assert.deepEqual(gate.filter([record('old')],id(A),100),[]);
  assert.deepEqual(gate.filter([record('old')],null,200),[]);assert.deepEqual(gate.filter([record('old')],null,1000),[]);
  assert.deepEqual(gate.filter([record('old'),record('new')],null,1100),[]);assert.deepEqual(gate.filter([record('old'),record('new')],null,1600),[record('new')]);
  assert.deepEqual(gate.filter([record('old'),record('new')],id(B),1601),[record('old'),record('new')]);
});
test('quota/write failure retains observations, reports failure, retries, never acknowledges unsaved totals',async()=>{
  let now=0;const s=storage(),store=L.makeStore(s),t=T.createTracker({request:(p,o)=>store.transact(p,o),clock:()=>now});
  t.open(A);await settled();s.fail=true;t.observe([record('new')],id(A));await settled();assert.equal(t.view().users,0);assert.match(t.view().error,/QUOTA/);assert.equal(t.view().healthy,false);
  s.fail=false;now=1300;t.retry();await settled();assert.equal(t.view().users,1);assert.equal(t.view().healthy,true);
});
test('failed initial read is not treated as an empty ledger',async()=>{
  let now=0,fail=true;const s=storage(),store=L.makeStore(s);await store.transact(A,{records:[record('existing')]});
  const t=T.createTracker({clock:()=>now,request:(p,o)=>fail?Promise.reject(Error('read failed')):store.transact(p,o)});
  t.open(A);await settled();assert.equal(t.view().loaded,false);t.observe([record('new')],id(A));await settled();
  fail=false;now=1500;t.retry();await settled();assert.equal(t.view().users,2);
});
test('worker message protocol performs serialized storage transactions and rejects unauthorized requests',async()=>{
  const s=storage();let listener;const context=vm.createContext({chrome:{storage:{local:s},runtime:{id:'extension-id',onMessage:{addListener(fn){listener=fn;}}}}});
  context.importScripts=(...files)=>files.forEach(f=>vm.runInContext(fs.readFileSync(f,'utf8'),context,{filename:f}));vm.runInContext(fs.readFileSync('background.js','utf8'),context);
  const call=(path,operation,sender={id:'extension-id',url:'https://chatgpt.com'+path})=>new Promise(resolve=>listener({type:'cm-ledger',path,operation},sender,resolve));
  const results=await Promise.all([call(A,{records:[record('one')]}),call(A,{records:[record('two')]})]);
  assert.ok(results.every(x=>x.ok));assert.equal(L.counts(s.data[L.keyFor(A)]).users,2);
  assert.equal((await call(A,{}, {id:'extension-id',url:'https://example.com/'})).ok,false);
});
function fakeEnv({path=A,mode='retrieve',missing=false,initialDraft='',asyncNavigation=false,sendReady=true,onSleep,session}={}){
  let time=0,route=path,draft=initialDraft,generating=false,messages=[],counter=0,clicks=0,sends=0,inserts=0,attachment=false;
  const data=new Map();session=session||{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const env={path:()=>route,session,now:()=>time,sleep:async ms=>{time+=ms;onSleep?.(env,time);},uuid:()=>String(++counter),title:()=>'Example',
    messages:()=>messages,draft:()=>draft,attachments:()=>attachment,empty:()=>!draft&&!attachment,generating:()=>generating,fresh:()=>route==='/'&&!messages.length,
    insert:v=>{assert.equal(draft,'');inserts++;draft=v;},sendButton:()=>sendReady?{click(){sends++;const prompt=draft;draft='';messages.push({role:'user',keys:['user:summary'],text:prompt});const marker=prompt.match(/\[HANDOFF COMPLETE [^\]]+\]/)?.[0];messages.push({role:'assistant',keys:['assistant:result'],text:'Summary of work\n'+marker});}}:null,
    newChatControl:()=>missing?null:{click(){clicks++;if(!asyncNavigation){route='/';messages=[];}}},
    changeRoute:p=>{route=p;messages=[];},changeDraft:v=>draft=v,setGenerating:v=>generating=v,setAttachment:v=>attachment=v,counts:()=>({clicks,sends,inserts})};
  return env;
}
test('retrieval handoff uses native control and pastes exactly once, never sends',async()=>{
  const env=fakeEnv(),h=H.createHandoff(env);assert.equal(await h.run('retrieve'),true);assert.equal(env.path(),'/');assert.match(env.draft(),/Continue our previous chat/);assert.deepEqual(env.counts(),{clicks:1,sends:0,inserts:1});assert.equal(h.view().status,'');assert.equal(env.session.getItem(H.KEY),null);
  env.changeDraft('');assert.equal(await h.resume(),false);assert.equal(h.view().recovery,null);
});
test('standalone paste summary prompt never sends or navigates; immediate user deletion is fine',()=>{
  const env=fakeEnv(),h=H.createHandoff(env);assert.equal(h.pastePrompt(),true);assert.match(env.draft(),/Write a prompt on my behalf/);env.changeDraft('');assert.equal(h.view().status,'');assert.deepEqual(env.counts(),{clicks:0,sends:0,inserts:1});
});
test('summary transfer sends only the summary request, verifies marker then pastes unsent handoff',async()=>{
  const env=fakeEnv(),h=H.createHandoff(env);assert.equal(await h.run('summary'),true);assert.equal(env.draft(),'Summary of work');assert.doesNotMatch(env.draft(),/HANDOFF COMPLETE/);assert.deepEqual(env.counts(),{clicks:1,sends:1,inserts:2});assert.equal(h.view().recovery,null);
});
test('draft or attachment blocks transfer; editing during summary send wait cancels without sending',async()=>{
  const first=fakeEnv({initialDraft:'my own draft'});assert.equal(await H.createHandoff(first).run('retrieve'),false);assert.equal(first.draft(),'my own draft');
  const second=fakeEnv();second.setAttachment(true);assert.equal(await H.createHandoff(second).run('summary'),false);
  const third=fakeEnv({sendReady:false,onSleep:e=>e.changeDraft('my replacement')});const h=H.createHandoff(third);assert.equal(await h.run('summary'),false);assert.equal(third.draft(),'my replacement');assert.equal(third.counts().sends,0);assert.equal(h.view().status,'');
});
test('missing native control fails safely and exposes correct absolute source link',async()=>{
  const env=fakeEnv({missing:true}),h=H.createHandoff(env);assert.equal(await h.run('retrieve'),false);assert.equal(env.path(),A);assert.equal(h.view().recovery.url,'https://chatgpt.com'+A);assert.equal(env.counts().clicks,0);
});
test('asynchronous navigation does not trigger duplicate resumption',async()=>{
  const env=fakeEnv({asyncNavigation:true,onSleep:(e,t)=>{if(e.counts().clicks&&t>=3200)e.changeRoute('/');}}),h=H.createHandoff(env);const running=h.run('retrieve');assert.equal(await h.resume(),false);assert.equal(await running,true);assert.equal(env.counts().inserts,1);
});
test('full reload at home resumes pending transfer exactly once',async()=>{
  const env=fakeEnv({path:'/'});env.session.setItem(H.KEY,JSON.stringify({id:'p',sourcePath:A,summary:'resume this',mode:'retrieve',created:0,stage:'navigate'}));
  const h=H.createHandoff(env);assert.equal(await h.resume(),true);assert.equal(env.draft(),'resume this');assert.equal(await H.createHandoff(env).resume(),false);assert.equal(env.counts().inserts,1);
});
test('interrupted transfer never overwrites a fresh user draft or repastes after paste stage',async()=>{
  const env=fakeEnv({path:'/',initialDraft:'my draft'});const pending={id:'p',sourcePath:A,summary:'handoff',mode:'retrieve',created:0,stage:'navigate'};env.session.setItem(H.KEY,JSON.stringify(pending));
  const h=H.createHandoff(env);assert.equal(await h.resume(),false);assert.equal(env.draft(),'my draft');assert.equal(h.view().recovery.url,'https://chatgpt.com'+A);
  env.changeDraft('');env.session.setItem(H.KEY,JSON.stringify({...pending,stage:'pasting'}));assert.equal(await H.createHandoff(env).resume(),false);assert.equal(env.counts().inserts,0);
});
test('reload on source clears old pending transfer, preventing an unexpected later paste',async()=>{
  const env=fakeEnv();env.session.setItem(H.KEY,JSON.stringify({id:'p',sourcePath:A,summary:'old',mode:'retrieve',created:0,stage:'navigate'}));
  assert.equal(await H.createHandoff(env).resume(),false);env.changeRoute('/');assert.equal(await H.createHandoff(env).resume(),false);assert.equal(env.draft(),'');
});
test('manifest is ChatGPT-only, no remote scripts or permission expansion',()=>{
  const manifest=JSON.parse(fs.readFileSync('manifest.json','utf8'));assert.deepEqual(manifest.host_permissions,['https://chatgpt.com/*']);assert.deepEqual(manifest.permissions,['storage']);assert.match(manifest.version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  for(const file of [...manifest.content_scripts[0].js,manifest.background.service_worker,'popup.js'])new vm.Script(fs.readFileSync(file,'utf8'),{filename:file});
});
const {fixture,loadContent,Element}=require('./fixture.cjs');
test('actual DOM adapter follows modern ChatGPT wrapper attributes and excludes nested duplicates',()=>{
  const f=fixture(A,[1,2]);const ms=D.messages(f.doc),obs=D.observations(ms);
  assert.equal(ms.length,4);assert.equal(obs.filter(o=>o.role==='user').length,2);assert.deepEqual(L.counts(L.merge([],obs)),{tokens:900,users:2});
  assert.equal(D.conversationMarker(f.doc),id(A));assert.equal(D.empty(f.doc),true,'Add attachment button must not count as an attachment');
  f.form.append(new Element('div',{'data-testid':'attachment-preview'}));assert.equal(D.empty(f.doc),false);
  assert.equal(D.newChatControl(f.doc),f.native);
});
test('actual manifest content scripts boot, persist the 58/30 viewport case, restore hidden preference',async()=>{
  const s=storage(),store=L.makeStore(s),kv={},all=Array.from({length:58},(_,i)=>i);
  let page=await loadContent({path:A,range:all.slice(28),store,kv});
  assert.equal(page.get('observedMetric').textContent,'30 messages');assert.equal(page.get('count').textContent,'~13.5k tokens');assert.equal(page.get('reset').disabled,false);
  page.setWindow(all.slice(0,30));await page.poll();
  assert.equal(page.get('observedMetric').textContent,'58 messages');assert.equal(page.get('count').textContent,'~26.1k tokens');
  page=await loadContent({path:A,range:all.slice(28),store,kv});
  assert.equal(page.get('observedMetric').textContent,'58 messages');assert.equal(page.get('count').textContent,'~26.1k tokens');
  page.get('preferences').click();await page.settle();assert.equal(page.get('restore').hidden,false);
  page=await loadContent({path:A,range:all.slice(28),store,kv});assert.equal(page.get('restore').hidden,false);
  page.get('restore').click();await page.settle();assert.equal(page.get('restore').hidden,true);assert.equal(page.get('observedMetric').textContent,'58 messages');
  // Previously invalidated extension contexts generated repeated unhandled errors.
  page.chrome.runtime.id=undefined;await page.poll();assert.equal(page.doc.querySelector('[data-cm-extension-panel]'),null);
});
test('automatic mode bottom guard avoids resets while reading older messages',()=>{
  const f=fixture(A,[1]);f.thread.scrollHeight=10000;f.thread.clientHeight=600;f.thread.scrollTop=100;
  assert.equal(D.nearBottom(f.doc),false);f.thread.scrollTop=9350;assert.equal(D.nearBottom(f.doc),true);
});
test('invalidated extension during a delayed summary cannot send',async()=>{
  let active=true;const env=fakeEnv({sendReady:false,onSleep:()=>{active=false;}});env.isActive=()=>active;
  const h=H.createHandoff(env);assert.equal(await h.run('summary'),false);assert.equal(env.counts().sends,0);
});

test('cancel during countdown prevents navigation and submission',async()=>{let h;const env=fakeEnv({onSleep:()=>h.cancel()});h=H.createHandoff(env);assert.equal(await h.run('summary'),false);assert.equal(env.counts().sends,0);assert.equal(env.counts().clicks,0);});
test('send control recognizes composer-specific send button',()=>{const f=fixture(A,[1]);f.send.setAttribute('data-testid','composer-send-button');assert.equal(D.send(f.doc),f.send);});
test('actual overlay X and restore work on a blank chat',async()=>{
 const page=await loadContent({path:'/',range:[],store:L.makeStore(storage()),kv:{}});
 assert.equal(page.get('preferences').disabled,false);page.get('preferences').click();await page.settle();assert.equal(page.get('restore').hidden,false);page.get('restore').click();await page.settle();assert.equal(page.get('restore').hidden,true);
});
test('actual overlay retrieval click persists handoff before same-tab navigation',async()=>{
 const store=L.makeStore(storage()),kv={},page=await loadContent({path:A,range:[1],store,kv});
 page.get('reset').click();await page.settle();assert.equal(page.context.location.assigned,'https://chatgpt.com/');const pending=JSON.parse(page.session.get(H.KEY));assert.match(pending.summary,/Continue our previous chat/);
 const dest=await loadContent({path:'/',range:[],store,kv,session:page.session});await new Promise(r=>setTimeout(r,220));await dest.settle();assert.equal(dest.composer.value,pending.summary);assert.equal(dest.session.has(H.KEY),false);
});
test('cancel clears busy synchronously and cannot clear a newer operation',async()=>{
 let h;const env=fakeEnv({onSleep:()=>{h.cancel();assert.equal(h.view().busy,false);assert.equal(h.view().status,'');}});h=H.createHandoff(env);assert.equal(await h.run('retrieve'),false);assert.equal(env.counts().clicks,0);
});
test('actual overlay summary transfer submits request then persists summary before navigation',async()=>{
 const store=L.makeStore(storage()),kv={},page=await loadContent({path:A,range:[1],store,kv});
 let sends=0;page.send.onclick=()=>{sends++;const prompt=page.composer.value;page.composer.value='';const marker=prompt.match(/\[HANDOFF COMPLETE [^\]]+\]/)[0];const response=new Element('div',{'data-chatgpt-search-unit-key':'new:2:assistant','data-chatgpt-search-message-ids':'new-response'});response.append(new Element('div',{'data-response-body':''},'Verified summary\n'+marker));page.thread.append(response);};
 page.get('transfer').click();await page.settle();await new Promise(r=>setTimeout(r,520));await page.settle();assert.equal(sends,1);assert.equal(page.context.location.assigned,'https://chatgpt.com/');const pending=JSON.parse(page.session.get(H.KEY));assert.equal(pending.summary,'Verified summary');
 const dest=await loadContent({path:'/',range:[],store,kv,session:page.session});await new Promise(r=>setTimeout(r,220));await dest.settle();assert.equal(dest.composer.value,'Verified summary');assert.equal(dest.session.has(H.KEY),false);
});
test('Cruise is the default; selecting another threshold persists through reload',async()=>{
 const store=L.makeStore(storage()),kv={},page=await loadContent({path:A,range:[1],store,kv});
 assert.equal(page.get('threshold').textContent,'20k');
 const before=page.get('percentage').textContent;page.get('threshold').click();assert.equal(page.get('thresholdOptions').hidden,false);assert.equal(page.get('threshold30').hidden,false);page.get('threshold10').click();await page.settle();assert.equal(kv.threshold,10000);assert.ok(Number.parseInt(page.get('percentage').textContent)>Number.parseInt(before));assert.equal(page.get('threshold').textContent,'10k');assert.equal(page.get('thresholdOptions').hidden,true);
 const dest=await loadContent({path:A,range:[1],store,kv});assert.equal(dest.get('threshold').textContent,'10k');
});
test('panel stays visible during transient first-send navigation; drag starts only on grip',async()=>{
 const page=await loadContent({path:'/',range:[],store:L.makeStore(storage()),kv:{}}),panel=page.doc.querySelector('[data-cm-extension-panel]');
 page.context.location.pathname='/temporary';await page.poll();assert.equal(panel.hidden,false);page.context.location.pathname=A;await page.poll();assert.equal(panel.hidden,false);
 assert.equal(panel.shadow.querySelector('section').listeners.pointerdown,undefined);assert.equal(panel.shadow.querySelector('.grip').listeners.pointerdown.length,1);
});

test('threshold options are out of flow and split button is compact',()=>{const source=fs.readFileSync('content.js','utf8');assert.match(source,/#thresholdOptions\{position:fixed/);assert.doesNotMatch(source,/threshold-open/);assert.match(source,/\.split>button\{[^}]*height:34px/);});
test('matching destination draft is successful without duplicate insertion',async()=>{const env=fakeEnv({path:'/',initialDraft:'handoff'});env.session.setItem(H.KEY,JSON.stringify({id:'p',sourcePath:A,summary:'handoff',mode:'retrieve',created:0,stage:'navigate'}));const h=H.createHandoff(env);assert.equal(await h.resume(),true);assert.equal(h.view().recovery,null);assert.equal(env.counts().inserts,0);assert.equal(env.session.getItem(H.KEY),null);});
test('floating options anchor to threshold rather than panel edge',()=>{const source=fs.readFileSync('content.js','utf8');assert.match(source,/a\.bottom\+6/);assert.match(source,/#noticeActions\{display:inline\}/);});
test('precision layout keeps three named presets, bounded header grip and separate message metric',()=>{const source=fs.readFileSync('content.js','utf8');assert.match(source,/Sail · 10k/);assert.match(source,/Cruise · 20k/);assert.match(source,/Voyage · 30k/);assert.equal((source.match(/class="threshold-option"/g)||[]).length,3);assert.match(source,/\.grip\{[^}]*flex:1[^}]*margin:0 6px/);assert.match(source,/#observedMetric\{font-size:14px/);assert.match(source,/#observed\{font-size:11px/);assert.match(source,/\.split:has\(#reset:disabled\) #dropdown/);});

test('disabled split shows immediate tooltip across wrapper and draft permits menu but disables transfer',async()=>{const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});const split=page.doc.querySelector('[data-cm-extension-panel]').shadow.querySelector('.split');page.composer.value='draft';await page.poll();assert.equal(page.get('reset').disabled,true);assert.equal(page.get('dropdown').disabled,false);assert.equal(page.get('summary').disabled,false);assert.equal(page.get('transfer').disabled,true);split.listeners.pointerenter[0]();assert.equal(page.get('tooltip').hidden,false);assert.match(page.get('tooltip').textContent,/draft/);split.listeners.pointerleave[0]();assert.equal(page.get('tooltip').hidden,true);page.composer.value='';await page.poll();assert.equal(page.get('dropdown').disabled,false);});
test('all three presets remain visible after selecting another preset',async()=>{const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});page.get('threshold').click();page.get('threshold20').click();await page.settle();page.get('threshold').click();for(const n of [10,20,30])assert.equal(page.get('threshold'+n).hidden,false);});
test('editing and dictation block transfer even with empty main composer',async()=>{const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});const turn=new Element('div',{'data-turn-key':'edit'});turn.append(new Element('textarea',{'aria-label':'Edit message'}));page.thread.append(turn);await page.poll();assert.equal(page.get('reset').disabled,true);assert.equal(page.get('dropdown').disabled,true);turn.remove();const stop=new Element('button',{'aria-label':'Stop dictation'});page.form.append(stop);await page.poll();assert.equal(page.get('reset').disabled,true);stop.remove();await page.poll();assert.equal(page.get('reset').disabled,false);});
test('empty conversation has no tilde and prompt assumes no prior context',async()=>{const page=await loadContent({path:'/',range:[],store:L.makeStore(storage()),kv:{}});assert.equal(page.get('count').textContent,'0 tokens');assert.match(C.prompt(),/absolutely no knowledge of anything that has occurred here/);});

test('main composer nested in turn is not editing; draft paste preserves existing text',async()=>{const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});const turn=new Element('div',{'data-turn-key':'wrapper'});page.form.parentElement.append(turn);turn.append(page.form);await page.poll();assert.equal(page.get('reset').disabled,false);page.composer.value='existing draft';await page.poll();page.get('summary').click();await page.settle();assert.ok(page.composer.value.startsWith('existing draft\n\n'));assert.ok(page.composer.value.endsWith(C.prompt()));});

test('observed ID-less composer and simultaneous message editor are distinguished regardless of DOM order',()=>{const f=fixture(A,[1]);f.composer.remove();const attrs={contenteditable:'true','data-composer-markdown':'',role:'textbox',class:'ProseMirror'};const main=new Element('div',{...attrs,'aria-label':'Ask ChatGPT'});const edit=new Element('div',{...attrs,'aria-label':'Edit message'});f.form.append(main);assert.equal(D.composer(f.doc),main);assert.equal(D.editing(f.doc),false);f.thread.append(edit);assert.equal(D.composer(f.doc),main);assert.equal(D.editing(f.doc),true);edit.hidden=true;assert.equal(D.editing(f.doc),false);edit.hidden=false;edit.remove();assert.equal(D.empty(f.doc),true);});

test('closed shadow retargeting preserves menu interactions and outside clicks dismiss',async()=>{const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});const panel=page.doc.querySelector('[data-cm-extension-panel]');const dropdown=page.get('dropdown'),menu=page.get('menu');const down=(path)=>{page.doc.listeners.pointerdown.forEach(fn=>fn({composedPath:()=>[panel,page.doc]}));panel.shadow.listeners.pointerdown.forEach(fn=>fn({composedPath:()=>path}));};dropdown.click();assert.equal(menu.hidden,false);down([page.get('summary'),menu,panel.shadow,panel]);assert.equal(menu.hidden,false);down([dropdown,panel.shadow,panel]);assert.equal(menu.hidden,false);dropdown.click();assert.equal(menu.hidden,true);dropdown.click();down([page.get('count'),panel.shadow,panel]);assert.equal(menu.hidden,true);dropdown.click();page.doc.listeners.pointerdown.forEach(fn=>fn({composedPath:()=>[page.doc]}));assert.equal(menu.hidden,true);dropdown.click();down([page.get('summary'),menu,panel.shadow,panel]);page.get('summary').click();await page.settle();assert.equal(menu.hidden,true);assert.equal(page.composer.value,C.prompt());});

test('completed summary without marker transfers only after matching request',async()=>{
 const env=fakeEnv();env.sendButton=()=>({click(){const prompt=env.draft();env.changeDraft('');env.messages().push({role:'user',keys:['user:request'],text:prompt},{role:'assistant',keys:['assistant:response'],text:'Complete summary without marker',complete:true});}});
 const h=H.createHandoff(env);assert.equal(await h.run('summary'),true);assert.match(env.draft(),/Complete summary without marker/);
});
test('unmarked incomplete summary times out without navigating',async()=>{
 const env=fakeEnv();env.sendButton=()=>({click(){const prompt=env.draft();env.changeDraft('');env.messages().push({role:'user',keys:['user:request'],text:prompt},{role:'assistant',keys:['assistant:response'],text:'Partial summary',complete:false});}});
 const h=H.createHandoff(env);assert.equal(await h.run('summary'),false);assert.equal(env.counts().clicks,0);assert.match(h.view().status,/Summary not detected/);
});

test('reported regression: missing submission and generation signals do not block delayed reply with marker',async()=>{
 let marker,submittedAt,observedBusy=false;
 const env=fakeEnv({onSleep:(e,t)=>{
   if(submittedAt!==undefined&&t-submittedAt>15000&&!e.messages().length&&e.path()===A){
     e.messages().push({role:'assistant',keys:['assistant:new'],text:'The completed summary '+marker});
     observedBusy=h.view().status==='Waiting for summary…';
   }
 }});
 env.sendButton=()=>({click(){marker=env.draft().match(/\[HANDOFF COMPLETE [^\]]+\]/)[0];submittedAt=env.now();env.changeDraft('');}});
 const h=H.createHandoff(env);assert.equal(await h.run('summary'),true);assert.equal(observedBusy,true);assert.match(env.draft(),/The completed summary/);assert.doesNotMatch(env.draft(),/HANDOFF COMPLETE/);assert.equal(h.view().recovery,null);
});
test('rendered user request differs from composer text but uniquely identifies its completed answer',async()=>{
 const env=fakeEnv();env.sendButton=()=>({click(){const marker=env.draft().match(/\[HANDOFF COMPLETE [^\]]+\]/)[0];env.changeDraft('');env.messages().push({role:'user',keys:['user:request'],turn:'new-turn',text:'Truncated prompt… '+marker},{role:'assistant',keys:['assistant:new'],turn:'new-turn',text:'Finished, marker omitted',complete:true});}});
 const h=H.createHandoff(env);assert.equal(await h.run('summary'),true);assert.match(env.draft(),/Finished, marker omitted/);
});
test('a completed marker is not accepted while generating or before the quiet interval',()=>{
 let time=0;const match=H.createSummaryMatch(new Set(),'[marker]',()=>time);
 const ms=[{role:'assistant',keys:['assistant:new'],text:'Summary\n[marker]'}];
 assert.equal(match(ms,true,'',false),null);time=800;assert.equal(match(ms,false,'',false),null);time=1200;assert.equal(match(ms,false,'',false),null);time=1300;assert.equal(match(ms,false,'',false),'Summary');
});
test('newer user message prevents transferring a previous summary even when the new reply is complete',async()=>{
 const env=fakeEnv();env.sendButton=()=>({click(){const prompt=env.draft();env.changeDraft('');env.messages().push({role:'user',keys:['user:request'],text:prompt},{role:'assistant',keys:['assistant:summary'],text:'Summary',complete:true},{role:'user',keys:['user:later'],text:'Unrelated task'},{role:'assistant',keys:['assistant:later'],text:'Unrelated answer',complete:true});}});
 const h=H.createHandoff(env);assert.equal(await h.run('summary'),false);assert.equal(env.counts().clicks,0);assert.match(h.view().status,/newer message/);
});
test('matched request may virtualize away; stable same-turn completion still transfers',()=>{
 let time=0;const match=H.createSummaryMatch(new Set(),'[marker]',()=>time);
 const req={role:'user',keys:['user:req'],turn:'new',text:'Prompt [marker]'},old={role:'user',keys:['user:old'],turn:'old',text:'Earlier prompt'},answer={role:'assistant',keys:['assistant:answer'],turn:'new',text:'Summary',complete:true};
 assert.equal(match([old,req],true,'',false),null);assert.equal(match([old,answer],false,'',false),null);time=500;assert.equal(match([old,answer],false,'',false),'Summary');
});
test('previously observed assistant cannot be mistaken for a new summary',()=>{
 let time=0;const match=H.createSummaryMatch(new Set(['assistant:old']),'[marker]',()=>time);
 const ms=[{role:'assistant',keys:['assistant:old'],text:'Old answer\n[marker]',complete:true}];
 assert.equal(match(ms,false,'',false),null);time=5000;assert.equal(match(ms,false,'',false),null);
});
test('new user during navigation countdown stops handoff without losing their message',async()=>{
 let submitted=false,added=false;
 const env=fakeEnv({onSleep:e=>{if(submitted&&!added&&h.view().status.startsWith('Opening new chat')){added=true;e.messages().push({role:'user',keys:['user:later'],text:'Another prompt'});}}});
 const original=env.sendButton;env.sendButton=()=>({click(){original().click();submitted=true;}});
 const h=H.createHandoff(env);assert.equal(await h.run('summary'),false);assert.equal(env.counts().clicks,0);assert.match(h.view().status,/newer message/);
});
test('actual overlay preserves selected readout nodes across count updates and resumes after deselection',async()=>{
 const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});
 const panel=page.doc.querySelector('[data-cm-extension-panel]'),shadow=panel.shadow,count=page.get('count'),observed=page.get('observedMetric');
 const before=count.textContent;let selecting=true;
 shadow.getSelection=()=>({isCollapsed:!selecting,rangeCount:1,getRangeAt:()=>({intersectsNode:e=>e===count||e===observed})});
 page.setWindow([1,2,3]);await page.poll();assert.equal(count.textContent,before);assert.equal(observed.textContent,'1 message');
 selecting=false;await page.poll();assert.equal(observed.textContent,'3 messages');assert.notEqual(count.textContent,before);
});
test('handoff text prefers response content rather than wrapper metadata and action labels',()=>{
 const f=fixture(A,[1]);const e=D.messages(f.doc).at(-1);e.append(new Element('button',{},'Copy'));assert.equal(D.handoffText(e),'a'.repeat(1080));assert.equal(D.turnKey(e),'turn-1');
});
test('notice actions are inline siblings with whitespace wrapping, not a separate block or flex row',()=>{
 const source=fs.readFileSync('content.js','utf8');assert.match(source,/<span id="noticeText"><\/span> <span id="noticeActions">/);assert.match(source,/#noticeActions\{display:inline\}/);assert.doesNotMatch(source,/#noticeActions[^{}]*\{[^}]*margin-top/);
});
test('standalone marker before rendered action labels is recognized without copying footer text',()=>{
 let time=0;const match=H.createSummaryMatch(new Set(),'[marker]',()=>time);
 const ms=[{role:'assistant',keys:['assistant:new'],text:'Summary body\n[marker]\nCopy\nGood response'}];
 assert.equal(match(ms,false,'',false),null);time=500;assert.equal(match(ms,false,'',false),'Summary body');
});
test('new user still cancels transfer when accepted assistant temporarily unmounts',()=>{
 let time=0;const match=H.createSummaryMatch(new Set(),'[marker]',()=>time);
 const req={role:'user',keys:['user:req'],turn:'new',text:'Request [marker]'},res={role:'assistant',keys:['assistant:new'],turn:'new',text:'Summary\n[marker]'};
 match([req,res],false,'',false);time=500;assert.equal(match([req,res],false,'',false),'Summary');
 assert.throws(()=>match.checkLatest([req,{role:'user',keys:['user:later'],text:'New task'}]),/newer message/);
});
test('slow reasoning keeps waiting beyond timeout while generation is active',async()=>{
 let submittedAt,marker;
 const env=fakeEnv({onSleep:(e,t)=>{
   if(submittedAt!==undefined&&t-submittedAt>360000&&e.generating()){
     e.messages().push({role:'assistant',keys:['assistant:slow'],text:'Slow but completed\n'+marker});e.setGenerating(false);
   }
 }});
 env.sendButton=()=>({click(){marker=env.draft().match(/\[HANDOFF COMPLETE [^\]]+\]/)[0];submittedAt=env.now();env.changeDraft('');env.setGenerating(true);}});
 assert.equal(await H.createHandoff(env).run('summary'),true);assert.match(env.draft(),/Slow but completed/);
});
test('pointer drag holds entire readout steady even before a selection range exists',async()=>{
 const page=await loadContent({path:A,range:[1],store:L.makeStore(storage()),kv:{}});
 const panel=page.doc.querySelector('[data-cm-extension-panel]'),shadow=panel.shadow,count=page.get('count');
 const event={button:0,composedPath:()=>[count,shadow.querySelector('section'),shadow,panel]};
 shadow.listeners.pointerdown.forEach(fn=>fn(event));
 const before=count.textContent;page.setWindow([1,2,3]);await page.poll();assert.equal(count.textContent,before);
 page.context.window.listeners.pointerup.forEach(fn=>fn());await page.poll();assert.notEqual(count.textContent,before);
});

test('live diagnostic: completed marked response outside first transcript container is discoverable and transfers',()=>{
 const f=fixture(A,[1]);const marker='[HANDOFF COMPLETE 00000000-0000-4000-8000-000000000003]';
 const turn=new Element('div',{'data-talvt-turn-state':'complete'});
 const user=new Element('div',{'data-chatgpt-search-unit-key':'f5fa:0:user','data-accepted-prompt-id':'f5fa'},'Request '+marker);
 const answer=new Element('div',{'data-chatgpt-search-unit-key':'f5fa:1:assistant','data-chatgpt-search-message-ids':'03ef 03ef','data-final-response':''});
 answer.append(new Element('div',{'data-response-body':'03ef'},'Summary text\n'+marker));turn.append(user,answer);f.thread.parentElement.append(turn);
 assert.equal(D.messages(f.doc).includes(answer),false);
 const list=D.handoffMessages(f.doc);assert.equal(list.at(-1).complete,true);assert.equal(list.at(-1).turn,'f5fa');
 let time=0;
 const actual=H.createSummaryMatch(new Set(),marker,()=>time);assert.equal(actual(list,false,'',false),null);time=500;assert.equal(actual(list,false,'',false),'Summary text');
});
test('overlay transfers completed live-shaped reply outside tracked scroll container',async()=>{
 const store=L.makeStore(storage()),kv={},page=await loadContent({path:A,range:[1],store,kv});
 page.send.onclick=()=>{const marker=page.composer.value.match(/\[HANDOFF COMPLETE [^\]]+\]/)[0];page.composer.value='';const turn=new Element('div',{'data-talvt-turn-state':'complete'});turn.append(new Element('div',{'data-chatgpt-search-unit-key':'new:0:user','data-accepted-prompt-id':'new'},'Request '+marker));const response=new Element('div',{'data-chatgpt-search-unit-key':'new:1:assistant','data-chatgpt-search-message-ids':'response response','data-final-response':''});response.append(new Element('div',{'data-response-body':'response'},'Completed handoff\n'+marker));turn.append(response);page.thread.parentElement.append(turn);};
 page.get('transfer').click();await page.settle();await new Promise(r=>setTimeout(r,520));await page.settle();assert.equal(page.context.location.assigned,'https://chatgpt.com/');assert.equal(JSON.parse(page.session.get(H.KEY)).summary,'Completed handoff');
 const dest=await loadContent({path:'/',range:[],store,kv,session:page.session});await new Promise(r=>setTimeout(r,220));await dest.settle();assert.match(dest.composer.value,/Completed handoff/);assert.equal(dest.session.has(H.KEY),false);
});

test("both summary modes use the same user-perspective prompt, with a marker only for automated transfer",()=>{
 const marker="[HANDOFF COMPLETE test]",base=C.prompt(),marked=C.prompt(marker);
 for(const phrase of ["Write a prompt on my behalf","absolutely no knowledge","Adapt the content, structure, and length","Write from my perspective","Do not introduce new intentions or decisions","Output only the prompt."])assert.ok(base.includes(phrase));
 assert.equal(marked,base+"\n\nEnd with this exact standalone marker, outside any code block: "+marker);
 assert.equal(H.transferText({summary:"My next prompt",mode:"summary",sourcePath:A}),"My next prompt");
 assert.equal(H.transferText({summary:"My retrieval prompt",mode:"retrieve",sourcePath:A}),"My retrieval prompt");
});

test('indicator follows Share instead of the summary panel and both views display context used',async()=>{
  const s=storage(),store=L.makeStore(s),page=await loadContent({path:A,range:[1,2],store,kv:{}});
  const header=new Element('header'), left=new Element('button',{'data-testid':'share-chat-button'}), right=new Element('button',{'aria-label':'Summary'});
  const rect=(x,y,w,h)=>({left:x,top:y,right:x+w,bottom:y+h,width:w,height:h});
  left.getBoundingClientRect=()=>rect(1340,12,40,36);
  right.getBoundingClientRect=()=>rect(1384,12,40,36);
  header.append(left,right);page.doc.body.append(header);
  assert.equal(page.get('percentage').textContent,'5% ·');
  assert.equal(page.get('meter').getAttribute('aria-valuenow'),'5');
  page.get('preferences').click();await page.settle();
  const panel=page.doc.querySelector('[data-cm-extension-panel]');
  assert.ok(Math.abs(parseFloat(panel.style['--restore-left'])-1290.6)<.001);
  assert.ok(Math.abs(parseFloat(panel.style['--restore-top'])-9.3)<.001);
  assert.equal(panel.style['--restore-size'],'41.4px');
  assert.equal(page.get('restorePercent').textContent,'5%');
  assert.equal(page.get('restoreArc').getAttribute('stroke-dasharray'),'4.5 100');
  assert.equal(page.get('restoreArc').getAttribute('stroke'),C.guidance(900,20000).color);
  left.getBoundingClientRect=()=>rect(1000,12,40,36);await page.poll();
  assert.ok(Math.abs(parseFloat(panel.style['--restore-left'])-950.6)<.001);
  page.setWindow(Array.from({length:120},(_,i)=>i));await page.poll();
  assert.equal(page.get('restorePercent').textContent,'270%');
  assert.equal(page.get('percentage').textContent,'270% ·');
  assert.equal(page.get('fill').style.width,'100%');
  assert.equal(page.get('restoreArc').getAttribute('stroke-dasharray'),'100 100');
  left.remove();await page.poll();
  assert.equal(panel.style['--restore-left'],'auto');
  assert.equal(panel.style['--restore-right'],'20px');assert.equal(panel.style['--restore-size'],'48.3px');
  page.get('restore').click();await page.settle();assert.equal(page.get('restore').hidden,true);
});
