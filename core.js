(function(root){
'use strict';
const defaults={mode:'suggested',threshold:20000,handoffMode:'retrieve'};
const estimate=s=>Math.ceil(Math.max(s.length/4,(s.match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)||[]).length*.8));
const chatPath=p=>typeof p==='string'&&/^\/c\/[a-zA-Z0-9-]+\/?$/.test(p)?p.replace(/\/$/,''):null;
const eligible=p=>!!chatPath(p);
const normalize=t=>String(t??'').replace(/\s+/g,' ').trim();
function parse(text,marker){const t=text.trim();if(!t.endsWith(marker))return null;const summary=t.slice(0,-marker.length);return (summary.endsWith('\n')&&summary.trim())||null;}
function prompt(marker=''){return "Write a prompt on my behalf that I can paste into a new conversation to seamlessly continue this one.\n\nAssume the new conversation begins with absolutely no knowledge of anything that has occurred here. Your output will be the first message it receives from me.\n\nDetermine what information, context, intentions, preferences, developments, and unresolved matters are important to continuing this conversation. Preserve the nuances that could meaningfully influence subsequent responses, not merely the headline facts.\n\nAdapt the content, structure, and length of the prompt to the nature of this conversation. Include everything necessary for effective continuity and nothing that does not meaningfully contribute to it.\n\nWrite from my perspective, faithfully representing my intentions and distinguishing my views from your own conclusions or suggestions. Do not introduce new intentions or decisions on my behalf.\n\nThe resulting prompt should allow me to continue from where we left off as naturally as possible, without having to explain myself again.\n\nOutput only the prompt."+(marker?'\n\nEnd with this exact standalone marker, outside any code block: '+marker:'');}
function retrieval(title,url){return 'Continue our previous chat '+JSON.stringify(title)+' ('+url+'). Retrieve and verify its latest context and where we left off, not just an older summary. If you cannot access it, say so. Acknowledge briefly and wait for my next instruction.';}
function guidance(count,threshold){const ratio=count/threshold;return ratio>=5/3?{text:'Context very high — new chat recommended',color:'#e16c6c'}:ratio>=1?{text:'New chat recommended',color:'#d6a044'}:ratio>=2/3?{text:'Consider a fresh chat',color:'#d6a044'}:{text:'',color:'#439b72'};}
function settings(v){return {mode:['manual','suggested','automatic'].includes(v?.mode)?v.mode:defaults.mode,threshold:Number.isFinite(Number(v?.threshold))?Math.max(5000,Math.min(200000,Number(v.threshold))):defaults.threshold,handoffMode:v?.handoffMode==='summary'?'summary':'retrieve'};}
const roleOK=r=>r==='user'||r==='assistant';
const validKey=k=>typeof k==='string'&&/^(user|assistant):[^\s]{1,240}$/.test(k);
function identities(role,accepted,ids,unit,message,turn){
  if(!roleOK(role))return [];
  // Preserve legacy unit/message keys as aliases; prefer durable message UUIDs.
  const candidates=[role==='user'?accepted:null,message,...String(ids||'').trim().split(/\s+/),unit].filter(Boolean);
  if(!candidates.length&&turn)candidates.push(turn);
  return [...new Set(candidates.map(v=>role+':'+v).filter(validKey))];
}
function identity(...args){return identities(...args)[0]||null;}
const api={defaults,estimate,chatPath,eligible,normalize,parse,prompt,retrieval,guidance,settings,identities,identity,validKey,roleOK};
if(typeof module!=='undefined')module.exports=api;else root.CM=api;
})(globalThis);
