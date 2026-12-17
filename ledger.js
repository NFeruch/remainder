(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./core.js'):root.CM;
const keyFor=path=>'cm-ledger:'+C.chatPath(path);
const legacyKey=path=>'cm-chat:'+C.chatPath(path);
function cleanRecord(value){
  if(!value||!C.roleOK(value.role)||!Number.isFinite(value.tokens)||value.tokens<0)return null;
  const keys=[...new Set((Array.isArray(value.keys)?value.keys:[]).filter(k=>C.validKey(k)&&k.startsWith(value.role+':')))].slice(0,24);
  return keys.length?{keys,tokens:Math.min(10000000,Math.ceil(value.tokens)),role:value.role}:null;
}
// A record is counted once even when its DOM wrapper/selector changes.
// Observations are monotonic: a partial remount or a stale tab cannot shrink a record.
function merge(records,incoming){
  const byKey=new Map(), result=new Set();
  let changed=false;
  for(const raw of records){const r=cleanRecord(raw);if(!r)continue;result.add(r);for(const k of r.keys)byKey.set(k,r);}
  for(const raw of incoming){
    const next=cleanRecord(raw);if(!next)continue;
    const matches=[...new Set(next.keys.map(k=>byKey.get(k)).filter(Boolean))];
    if(matches.length===1&&next.tokens<=matches[0].tokens&&next.keys.every(k=>matches[0].keys.includes(k)))continue;
    changed=true;
    for(const match of matches){result.delete(match);next.tokens=Math.max(next.tokens,match.tokens);next.keys=[...new Set([...next.keys,...match.keys])];}
    result.add(next);for(const k of next.keys)byKey.set(k,next);
  }
  return {records:[...result],changed};
}
function fromLegacy(data){
  const incoming=Array.isArray(data?.entries)?data.entries.map(pair=>Array.isArray(pair)?{keys:[pair[0]],...pair[1]}:null):[];
  return {schema:3,revision:0,records:merge([],incoming).records,hidden:!!data?.hidden};
}
function sanitize(snapshot){return {schema:3,revision:Number.isSafeInteger(snapshot?.revision)?snapshot.revision:0,records:merge([],Array.isArray(snapshot?.records)?snapshot.records:[]).records,hidden:!!snapshot?.hidden};}
function counts(snapshot){return (snapshot?.records||[]).reduce((a,r)=>({tokens:a.tokens+r.tokens,users:a.users+(r.role==='user'?1:0)}),{tokens:0,users:0});}
function makeStore(storage){
  let tail=Promise.resolve();
  // All read-modify-write transactions run in one service worker, across all tabs.
  function transact(path,operation={}){
    if(!C.eligible(path))return Promise.reject(Error('Invalid conversation'));
    const work=async()=>{
      const key=keyFor(path), old=legacyKey(path), data=await storage.get([key,old]);
      let current=data[key]?.schema===3?sanitize(data[key]):fromLegacy(data[old]);
      const merged=merge(current.records,Array.isArray(operation.records)?operation.records:[]);
      const hidden=typeof operation.hidden==='boolean'?operation.hidden:current.hidden;
      if(data[key]?.schema!==3||merged.changed||hidden!==current.hidden){
        current={schema:3,revision:current.revision+1,records:merged.records,hidden};
        await storage.set({[key]:current}); // Only acknowledge durable writes.
      }
      return current;
    };
    const result=tail.then(work);tail=result.catch(()=>{});return result;
  }
  return {transact};
}
const api={keyFor,legacyKey,merge,counts,fromLegacy,sanitize,makeStore};
if(typeof module!=='undefined')module.exports=api;else root.CMLedger=api;
})(globalThis);
