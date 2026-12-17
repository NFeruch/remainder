(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./core.js'):root.CM;
const L=typeof module!=='undefined'?require('./ledger.js'):root.CMLedger;
// Navigation guard uses the transcript's own ID when available. Never attribute a
// still-mounted previous transcript to a new URL just because the URL changed.
function makeGate(path,previousKeys=[],now=Date.now()){
  const old=new Set(previousKeys);let opened=!old.size,signature='',since=now;
  return {
    filter(records,marker,at=Date.now()){
      if(!C.eligible(path))return [];
      if(marker){if(marker!==C.chatPath(path).split('/').at(-1))return [];opened=true;return records;}
      if(opened)return records;
      const sig=records.map(r=>r.keys[0]).join('|');
      if(sig!==signature){signature=sig;since=at;return [];}
      if(at-since<450||!records.length)return [];
      const fresh=records.filter(r=>!r.keys.some(k=>old.has(k)));
      if(fresh.length===records.length){opened=true;return records;}
      // Branches can legitimately reuse message IDs. Without a positive source
      // marker, record only unambiguous new messages, never the old mounted ones.
      return fresh;
    }
  };
}
function createTracker({request,changed=()=>{},clock=Date.now}){
  let current=null;
  const states=new Map();
  function notify(s){if(current===s)changed();}
  function adopt(s,snapshot){
    if(snapshot?.schema===3&&(!s.snapshot||snapshot.revision>=s.snapshot.revision))s.snapshot=snapshot;
  }
  async function pump(s){
    if(!s||s.inFlight||clock()<s.retryAt)return;
    if(s.snapshot&&!s.pending.length&&s.hidden===undefined&&!s.error)return;
    const operation={records:s.pending};
    if(s.hidden!==undefined)operation.hidden=s.hidden;
    s.pending=[];s.hidden=undefined;s.inFlight=operation;notify(s);
    try{
      const snapshot=await request(s.path,operation);
      if(snapshot?.schema!==3)throw Error('Invalid storage response');
      adopt(s,snapshot);s.error='';s.retryAt=0;
    }catch(e){
      s.pending=L.merge(operation.records,s.pending).records;
      if(s.hidden===undefined&&operation.hidden!==undefined)s.hidden=operation.hidden;
      s.error=String(e?.message||e);s.retryAt=clock()+1200;
    }finally{
      s.inFlight=null;notify(s);
      if(!s.error&&(s.pending.length||s.hidden!==undefined))void pump(s);
    }
  }
  function open(path,previousKeys=[]){
    path=C.chatPath(path);
    if(current?.path===path)return;
    current=null;
    if(!path){changed();return;}
    const s=states.get(path)||{path,snapshot:null,pending:[],inFlight:null,hidden:undefined,error:'',retryAt:0};
    // Refresh from the worker even when this tab has visited the chat before.
    s.gate=makeGate(path,previousKeys,clock());states.set(path,s);current=s;
    if(!s.inFlight){s.retryAt=0;void refresh(s);}
    notify(s);
  }
  async function refresh(s){
    if(s.inFlight)return;
    const had=s.snapshot;s.snapshot=null;
    // Preserve already-confirmed totals while refreshing a revisited route.
    if(had){s.snapshot=had;s.inFlight={records:[]};try{adopt(s,await request(s.path,{}));s.error='';}catch(e){s.error=String(e?.message||e);s.retryAt=clock()+1200;}finally{s.inFlight=null;notify(s);void pump(s);}}
    else await pump(s);
  }
  function observe(records,marker){
    if(!current)return;
    const s=current;const accepted=s.gate.filter(records,marker,clock());
    const known=L.merge(L.merge(s.snapshot?.records||[],s.inFlight?.records||[]).records,s.pending).records;
    if(L.merge(known,accepted).changed)s.pending=L.merge(s.pending,accepted).records;
    void pump(s);
  }
  function hide(value){if(!current||!current.snapshot)return;current.hidden=!!value;void pump(current);}
  function external(path,snapshot){const s=states.get(C.chatPath(path));if(s){adopt(s,snapshot);notify(s);}}
  function view(){
    const s=current;if(!s)return {tokens:0,users:0,loaded:true,hidden:false,healthy:true,saving:false,error:''};
    return {...L.counts(s.snapshot),loaded:!!s.snapshot,hidden:!!s.snapshot?.hidden&&s.hidden!==false&&s.inFlight?.hidden!==false,healthy:!s.error,saving:!!s.inFlight||!!s.pending.length||s.hidden!==undefined,error:s.error};
  }
  function retry(){for(const s of states.values())if(s===current||s.pending.length||s.hidden!==undefined)void pump(s);}
  return {open,observe,hide,external,view,retry};
}
const api={makeGate,createTracker};
if(typeof module!=='undefined')module.exports=api;else root.CMTracker=api;
})(globalThis);
