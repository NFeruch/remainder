(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./core.js'):root.CM;
const KEY='cm-handoff-v16';
const ttl=5*60*1000;
function transferText(p){return p.summary;}
// One correlated completion detector, not a submission-confirmation timeout
// followed by a separate response timeout. A unique response marker proves
// correlation even if ChatGPT never mounts the submitted prompt.
function createSummaryMatch(before,marker,now){
  let request=null,accepted=null,stable=null;
  const intersects=(a,b)=>a.some(k=>b.includes(k));
  const same=(a,b)=>!!a&&!!b&&(intersects(a.keys,b.keys)||(a.turn&&a.turn===b.turn));
  const isRequest=m=>m.role==='user'&&m.text.includes(marker);
  function checkLatest(list){
    let i=accepted?list.findIndex(m=>m.role==='assistant'&&same(m,accepted)):-1;
    if(i<0&&request)i=list.findIndex(m=>m.role==='user'&&same(m,request));
    if(i>=0&&list.slice(i+1).some(m=>m.role==='user'&&!same(m,request)))throw Error('A newer message prevented transfer.');
  }
  function match(list,generating,draft,attachments){
    const found=list.find(m=>isRequest(m)&&!m.keys.some(k=>before.has(k)));
    if(found)request=found;
    checkLatest(list);
    if(generating||draft||attachments){stable=null;return null;}
    // Only consider the newest assistant answer; never copy an earlier
    // assistant response when a newer user turn is present.
    const taggedIndex=list.findLastIndex(m=>m.role==='assistant'&&m.complete&&m.text.includes(marker)&&!m.keys.some(k=>before.has(k)));
    const i=taggedIndex>=0?taggedIndex:list.findLastIndex(m=>m.role==='assistant'&&m.text.trim());
    if(i<0||list.slice(i+1).some(m=>m.role==='user')){stable=null;return null;}
    const m=list[i];
    if(m.keys.some(k=>before.has(k))){stable=null;return null;}
    const previousUser=list.slice(0,i).findLast(n=>n.role==='user');
    // The UI may flatten the marker's paragraph into the preceding line.
    // The randomly generated marker itself is sufficient correlation.
    const clean=m.text.replace(/[\u200b\ufeff]/g,'').trim();
    const markerAt=clean.lastIndexOf(marker);
    const standalone=markerAt>0&&clean.slice(0,markerAt).endsWith('\n')&&/^\s*(?:\n|$)/.test(clean.slice(markerAt+marker.length));
    const tagged=C.parse(clean,marker)||((clean.endsWith(marker)||standalone)&&markerAt>0?clean.slice(0,markerAt).trim():null);
    const sameTurn=request?.turn&&m.turn===request.turn;
    const correlated=request&&(same(previousUser,request)||sameTurn);
    // A confirmed complete turn with the matched request is enough even
    // if the model ignored the marker. Never infer completion from silence.
    const result=tagged||(m.complete&&correlated&&m.keys.length?m.text.trim():null);
    if(!result){stable=null;return null;}
    if(previousUser&&request&&!same(previousUser,request)&&!sameTurn){stable=null;return null;}
    const signature=JSON.stringify([m.turn||m.keys.slice().sort(),result]);
    if(stable?.signature!==signature){stable={signature,since:now()};return null;}
    if(now()-stable.since<500)return null;
    accepted=m;return result;
  }
  match.checkLatest=checkLatest;
  return match;
}
function createHandoff(env){
  let busy=false,active=null,status='',recovery=null;
  const now=env.now||Date.now;
  const publish=()=>env.changed?.();
  function setStatus(text){status=text;publish();}
  function read(){try{const p=JSON.parse(env.session.getItem(KEY)||'null');return p&&C.eligible(p.sourcePath)&&typeof p.summary==='string'&&typeof p.id==='string'&&typeof p.created==='number'?p:null;}catch{return null;}}
  function clear(){try{env.session.removeItem(KEY);}catch{}}
  function write(p){env.session.setItem(KEY,JSON.stringify(p));}
  function assertActive(op){if(op.canceled||active!==op||env.isActive?.()===false)throw Error('Canceled');}
  async function wait(op,fn,timeout,error){const end=now()+timeout;while(now()<end){assertActive(op);const value=fn();if(value)return value;await env.sleep(100);}throw Error(error);}
  async function countdown(op,label,check){for(let n=3;n>0;n--){check();setStatus(label+' in '+n+'s…');await env.sleep(1000);}check();}
  function sourceCheck(op){assertActive(op);if(env.path()!==op.sourcePath)throw Error('Conversation changed');if(env.blocked?.())throw Error('Canceled');}
  function safeSourceURL(path){return 'https://chatgpt.com'+C.chatPath(path);}
  function fail(e,p){if(env.isActive?.()===false||p?.canceled)return;if(e.message==='Canceled'){status='';recovery=null;}else{status=e.message||'Handoff stopped';recovery=p?{url:safeSourceURL(p.sourcePath),text:p.summary?transferText(p):null}:null;}clear();publish();}
  async function pasteDestination(op,p){
    const expected=transferText(p);
    // A full reload between insertion and commit must not paste a second time.
    if(p.stage==='pasting'){
      if(env.path()==='/'&&C.normalize(env.draft())===C.normalize(expected)){clear();setStatus('');return;}
      throw Error('Transfer was interrupted; draft not overwritten.');
    }
    let readyAt=null;
    const readiness=await wait(op,()=>{
      const path=env.path();if(path!=='/')throw Error('Navigation interrupted transfer.');
      if(!env.attachments()&&C.normalize(env.draft())===C.normalize(expected)&&env.fresh())return 'already-pasted';
      if(env.draft()||env.attachments()){if(!env.fresh()){readyAt=null;return false;}throw Error('New chat already has a draft.');}
      if(!env.fresh()||env.blocked?.()||!env.empty()||env.generating()){readyAt=null;return false;}
      if(readyAt===null)readyAt=now();return now()-readyAt>=200;
    },15000,'The new chat message box did not become ready. Copy the handoff or return to the original chat.');
    assertActive(op);if(readiness==='already-pasted'||(!env.attachments()&&C.normalize(env.draft())===C.normalize(expected))){clear();recovery=null;setStatus('');return;}write({...p,stage:'pasting'});env.insert(expected);
    // Successful synchronous insertion is final. The user may immediately edit,
    // delete or send it; never poll and mark that user action as a failed transfer.
    if(C.normalize(env.draft())!==C.normalize(expected))await wait(op,()=>C.normalize(env.draft())===C.normalize(expected),1500,'Could not verify the pasted handoff.');
    clear();recovery=null;setStatus('');
  }
  async function run(mode){
    if(busy||env.isActive?.()===false||!C.eligible(env.path())||!env.empty()||env.generating())return false;
    const op={sourcePath:C.chatPath(env.path()),canceled:false};active=op;busy=true;recovery=null;publish();
    let pending=null;
    try{
      let summary;
      if(mode==='retrieve'){
        summary=C.retrieval(env.title(),safeSourceURL(op.sourcePath));
      }else{
        const marker='[HANDOFF COMPLETE '+env.uuid()+']',prompt=C.prompt(marker);
        setStatus('Generating handoff…');
        sourceCheck(op);env.insert(prompt);
        if(C.normalize(env.draft())!==C.normalize(prompt))await wait(op,()=>C.normalize(env.draft())===C.normalize(prompt),1500,'Could not verify the summary prompt.');
        await countdown(op,'Submitting summary request',()=>{sourceCheck(op);if(C.normalize(env.draft())!==C.normalize(prompt)||env.attachments())throw Error('Canceled');});
        setStatus('Submitting summary request…');
        const button=await wait(op,()=>{sourceCheck(op);if(C.normalize(env.draft())!==C.normalize(prompt)||env.attachments())throw Error('Canceled');return env.sendButton();},5000,'Send button unavailable; summary prompt left in draft.');
        sourceCheck(op);if(C.normalize(env.draft())!==C.normalize(prompt)||env.attachments()||env.generating())throw Error('Canceled');
        // Snapshot immediately before the single send. A virtualized transcript
        // need not expose the submitted user message or a streaming indicator.
        const before=new Set(env.messages().flatMap(m=>m.keys));
        const match=createSummaryMatch(before,marker,now);
        button.click();
        setStatus('Waiting for summary…');
        // Do not expire an actively generating summary, including slow
        // reasoning models. Only a sustained lack of progress can time out.
        let idleSince=now(),lastProgress='';
        for(;;){
          sourceCheck(op);
          const list=env.messages(),generating=env.generating(),draft=env.draft();
          summary=match(list,generating,draft,env.attachments());
          if(summary)break;
          const candidate=list.findLast(m=>m.role==='assistant'&&!m.keys.some(k=>before.has(k)));
          const progress=JSON.stringify([draft,candidate?.keys,candidate?.text,candidate?.complete]);
          if(generating||progress!==lastProgress){lastProgress=progress;idleSince=now();}
          if(now()-idleSince>=300000)throw Error('Summary not detected.');
          await env.sleep(100);
        }
        op.checkLatest=()=>match.checkLatest(env.messages());
      }
      op.summary=summary;op.mode=mode;
      sourceCheck(op);op.checkLatest?.();if(!env.empty()||env.generating())throw Error('Draft or active response prevented transfer.');
      await countdown(op,'Opening new chat',()=>{sourceCheck(op);op.checkLatest?.();if(!env.empty()||env.generating())throw Error('Draft or active response prevented transfer.');});
      const control=env.newChatControl();if(!control)throw Error('New chat control not found; original chat preserved.');
      pending={id:env.uuid(),sourcePath:op.sourcePath,summary,mode,created:now(),stage:'navigate'};
      write(pending);setStatus('');control.click();
      await wait(op,()=>{const path=env.path();if(path==='/')return true;if(path!==op.sourcePath)throw Error('Navigation interrupted transfer.');return false;},12000,'New chat did not open; original chat preserved.');
      await pasteDestination(op,pending);return true;
    }catch(e){if(active===op)fail(e,pending||op);return false;}finally{if(active===op){busy=false;active=null;publish();}}
  }
  async function resume(){
    if(busy||env.isActive?.()===false)return false;
    const p=read();if(!p)return false;
    if(now()-p.created>ttl||env.path()!=='/'){clear();return false;}
    const op={sourcePath:p.sourcePath,canceled:false};busy=true;active=op;setStatus('');
    try{await pasteDestination(op,p);return true;}catch(e){if(active===op)fail(e,p);return false;}finally{if(active===op){busy=false;active=null;publish();}}
  }
  function pastePrompt(){if(busy||env.isActive?.()===false||!C.eligible(env.path())||env.blocked?.()||env.attachments()||env.generating())return false;try{const prompt=C.prompt();env.insert(prompt,true);if(!C.normalize(env.draft()).endsWith(C.normalize(prompt)))throw Error('Could not verify the summary prompt.');status='';recovery=null;publish();return true;}catch(e){fail(e,null);return false;}}
  function abandon(){if(active)active.canceled=true;}
  function cancel(){if(active)active.canceled=true;active=null;busy=false;recovery=null;clear();setStatus('');}
  function dismiss(){if(!busy){status='';recovery=null;publish();}}
  function view(){return {busy,status,recovery};}
  return {run,resume,pastePrompt,cancel,abandon,dismiss,view};
}
const api={createHandoff,createSummaryMatch,transferText,KEY};
if(typeof module!=='undefined')module.exports=api;else root.CMHandoff=api;
})(globalThis);
