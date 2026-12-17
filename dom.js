(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./core.js'):root.CM;
const attr=(e,name)=>e?.getAttribute?.(name)||null;
const findAttr=(e,name)=>attr(e,name)||attr(e?.querySelector?.('['+name+']'),name);
const role=e=>attr(e,'data-chatgpt-search-unit-key')?.split(':').at(-1)||attr(e,'data-message-author-role')||attr(e,'data-turn')||attr(e?.querySelector?.('[data-message-author-role]'),'data-message-author-role')||(/^you said:?$/i.test(e?.querySelector?.('h5,h6')?.textContent?.trim()||'')?'user':/^chatgpt said:?$/i.test(e?.querySelector?.('h5,h6')?.textContent?.trim()||'')?'assistant':'');
const visible=e=>!!e&&e.isConnected!==false&&e.getClientRects().length>0&&!e.closest('[aria-hidden="true"],[inert],[hidden]');
function transcript(doc){return doc.querySelector('main .thread-scroll-container')||doc.querySelector('.thread-scroll-container')||doc.querySelector('main');}
function messages(doc){
  const t=transcript(doc);if(!t)return [];
  const modern=[...t.querySelectorAll('[data-chatgpt-search-unit-key]')].filter(e=>C.roleOK(role(e)));
  const tagged=[...t.querySelectorAll('[data-message-author-role]')].filter(e=>C.roleOK(role(e))&&!e.parentElement?.closest('[data-message-author-role]')&&!e.closest('[data-chatgpt-search-unit-key]'));
  const turns=[...t.querySelectorAll('[data-testid^="conversation-turn-"],article[data-turn],section[data-turn]')].filter(e=>C.roleOK(role(e))&&!e.querySelector('[data-chatgpt-search-unit-key],[data-message-author-role]')&&!e.closest('[data-chatgpt-search-unit-key],[data-message-author-role]'));
  return [...new Set([...modern,...tagged,...turns])].filter(e=>!e.closest('[aria-hidden="true"],[inert],[hidden]')).sort((a,b)=>a===b?0:a.compareDocumentPosition(b)&4?-1:1);
}
// Handoff discovery is independent of the token ledger's scroll-container scope.
// ChatGPT can mount the active response outside the first transcript container.
function handoffMessages(doc){
  const modern=[...doc.querySelectorAll('[data-chatgpt-search-unit-key]')].filter(e=>C.roleOK(role(e))&&e.isConnected!==false&&e.getClientRects().length>0);
  const candidates=modern.length?modern:messages(doc);
  return candidates.filter(e=>!e.parentElement?.closest('[data-chatgpt-search-unit-key]')).map(e=>({keys:keys(e),role:role(e),text:handoffText(e),turn:attr(e,'data-chatgpt-search-unit-key')?.split(':')[0]||turnKey(e),complete:completed(e)}));
}
function keys(e){
  return C.identities(role(e),findAttr(e,'data-accepted-prompt-id'),findAttr(e,'data-chatgpt-search-message-ids'),attr(e,'data-chatgpt-search-unit-key'),findAttr(e,'data-message-id'),attr(e.closest('[data-turn-key]'),'data-turn-key')||attr(e,'data-testid'));
}
function text(e){const body=e.querySelector(role(e)==='user'?'[data-user-message-bubble]':'[data-response-body], [data-message-author-role="assistant"]')||e;return body.innerText??body.textContent??'';}
function turnKey(e){return attr(e.closest('[data-turn-key]'),'data-turn-key')||attr(e,'data-chatgpt-search-unit-key')?.split(':')[0]||null;}
function handoffText(e){
  if(role(e)!=='assistant')return text(e);
  const body=e.querySelector('[data-response-body]')||e.querySelector('[data-message-author-role="assistant"]')||e.querySelector('.markdown');
  return body?(body.innerText??body.textContent??''):text(e);
}
function completed(e){return !!(e.closest('[data-talvt-turn-state="complete"]')||e.querySelector('[data-talvt-turn-state="complete"]'));}
function observations(elements){return elements.flatMap(e=>{const k=keys(e),t=text(e);return k.length&&t.trim()?[{keys:k,tokens:C.estimate(t),role:role(e)}]:[];});}
function conversationMarker(doc){const t=transcript(doc);if(!t)return null;const candidates=[t.closest('[data-chatgpt-conversation-selection-target]'),...t.querySelectorAll('[data-chatgpt-conversation-selection-target]')].map(e=>attr(e,'data-chatgpt-conversation-selection-target')).filter(v=>v&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));const unique=[...new Set(candidates)];return unique.length===1?unique[0]:null;}
function composer(doc){
  const primary=[...doc.querySelectorAll('[contenteditable="true"][data-composer-markdown][aria-label="Ask ChatGPT"],#prompt-textarea')].filter(visible);
  return primary.find(e=>attr(e,'aria-label')==='Ask ChatGPT')||primary.find(e=>attr(e,'aria-label')!=='Edit message')||null;
}
function editing(doc){return [...doc.querySelectorAll('[contenteditable="true"][aria-label="Edit message"],textarea[aria-label="Edit message"]')].some(visible);}
function dictating(doc){return [...doc.querySelectorAll('[data-testid="stop-dictation"],[data-testid="cancel-dictation"],[data-testid="confirm-dictation"],button[aria-label*="dictation"],button[aria-label*="recording"],button[aria-label*="Dictation"],button[aria-label*="Recording"]')].some(e=>visible(e)&&(/stop|cancel|confirm|finish|discard|submit|send/i.test(attr(e,'aria-label')||attr(e,'data-testid')||'')||attr(e,'aria-pressed')==='true'));}
function blocked(doc){return editing(doc)||dictating(doc);}
function composerScope(doc){const e=composer(doc);return e?.closest('form')||e?.closest('[data-testid="composer"]')||e?.closest('[data-type="unified-composer"]')||e?.parentElement?.parentElement?.parentElement||null;}
function draft(doc){const e=composer(doc);return (e?.value??e?.innerText??'').trim();}
function attachments(doc){const scope=composerScope(doc);return [...(scope?.querySelectorAll('[data-testid="composer-attachment"],[data-testid^="attachment-preview"],[data-testid^="file-preview"],[data-testid="attachment-chip"],button[aria-label^="Remove file"],button[aria-label^="Remove attachment"],button[aria-label^="Remove image"]')||[])].some(visible);}
function empty(doc){return !!composer(doc)&&!draft(doc)&&!attachments(doc)&&!blocked(doc);}
function generating(doc){return [...doc.querySelectorAll('[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="Stop streaming"],button[aria-label="Stop response"]')].some(visible);}
function send(doc){const scope=composerScope(doc);const selector='button[data-testid="send-button"],button[aria-label="Send prompt"],button[aria-label="Send message"],button[aria-label="Send"],button[data-testid="composer-send-button"]';return [...(scope?.querySelectorAll(selector)||[])].find(visible)||[...doc.querySelectorAll(selector)].find(visible)||[...(scope?.querySelectorAll('button[type="submit"]')||[])].find(visible)||null;}
function newChatControl(doc){
  const list=[...doc.querySelectorAll('a,button,[role="button"],[data-testid="create-new-chat-button"],[data-testid="new-chat-button"],[data-testid="sidebar-new-chat"]')].filter(e=>visible(e)&&!e.disabled&&attr(e,'aria-disabled')!=='true');
  return list.find(e=>['create-new-chat-button','new-chat-button','sidebar-new-chat'].includes(attr(e,'data-testid')))||list.find(e=>/^(new chat|start new chat)$/i.test((attr(e,'aria-label')||attr(e,'title')||e.textContent||'').trim()))||list.find(e=>e.tagName==='A'&&attr(e,'href')==='/'&&/new chat/i.test(e.textContent||''));
}
// Anchor only to the main conversation Share control, not the rightmost
// control in a separate auxiliary/summary panel.
function toolbarAnchor(doc,width){
  const selector='button,[role="button"],a[href]';
  const headers=[...doc.querySelectorAll('#page-header,#conversation-header,header,[role="banner"],[data-testid="conversation-header"]')];
  const known=[...doc.querySelectorAll('[data-testid="share-chat-button"],[data-testid="share-button"],button[aria-label="Share"],button[aria-label="Share chat"],button[aria-label="Share conversation"],button[title="Share"]')];
  const controls=[...new Set([...headers.flatMap(e=>[...e.querySelectorAll(selector)]),...known])].filter(visible)
    .map(e=>({e,r:e.getBoundingClientRect()})).filter(({r})=>r.width>=20&&r.height>=20&&r.height<=64&&r.top>=0&&r.top<=80&&r.right<=width+1&&r.left>=0);
  const share=controls.find(({e})=>attr(e,'data-testid')==='share-chat-button')||
    controls.find(({e})=>known.includes(e)||/^share(?: chat| conversation)?$/i.test((attr(e,'aria-label')||attr(e,'title')||e.textContent||'').trim()));
  if(!share)return null;
  let left=share.r;
  // If another main-header control is immediately to Share's left, avoid it.
  for(const {r} of controls.sort((a,b)=>b.r.right-a.r.right)){
    if(r.left<left.left&&r.right<=left.left+2&&left.left-r.right<=24&&Math.abs((r.top+r.bottom-left.top-left.bottom)/2)<=12)left=r;
  }
  const height=Math.round(share.r.height*115)/100, x=left.left-height-8, y=Math.max(0,(share.r.top+share.r.bottom-height)/2);
  if(x<8||controls.some(({r})=>r.left<x+height&&r.right>x&&r.top<y+height&&r.bottom>y))return null;
  return {x,y,height};
}
function nearBottom(doc){const t=transcript(doc);return !!t&&Number.isFinite(t.scrollHeight)&&Number.isFinite(t.clientHeight)&&Number.isFinite(t.scrollTop)&&t.scrollHeight-t.clientHeight-t.scrollTop<=160;}
const api={role,visible,toolbarAnchor,transcript,nearBottom,messages,handoffMessages,keys,text,handoffText,turnKey,completed,observations,conversationMarker,composer,composerScope,editing,dictating,blocked,draft,attachments,empty,generating,send,newChatControl};
if(typeof module!=='undefined')module.exports=api;else root.CMDom=api;
})(globalThis);
