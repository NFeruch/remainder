'use strict';
importScripts('core.js','ledger.js');
const store=CMLedger.makeStore(chrome.storage.local);
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type!=='cm-ledger'||sender.id!==chrome.runtime.id)return false;
  if(!CM.eligible(message.path)||!sender.url?.startsWith('https://chatgpt.com/')){respond({ok:false,error:'Invalid ledger request'});return false;}
  store.transact(message.path,message.operation).then(
    snapshot=>respond({ok:true,snapshot}),
    error=>respond({ok:false,error:String(error?.message||error)})
  );
  return true;
});
