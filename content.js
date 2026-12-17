(()=>{
'use strict';
const C=globalThis.CM,L=globalThis.CMLedger,D=globalThis.CMDom,T=globalThis.CMTracker,H=globalThis.CMHandoff;
const controller=new AbortController(), signal=controller.signal;
const on=(el,event,fn,options={})=>el.addEventListener(event,fn,{...options,signal});
let homeHidden=false;
try{homeHidden=sessionStorage.getItem('cm-home-hidden')==='1';}catch{}
let settings={...C.defaults},disposed=false,timer=0,scheduled=0,observer,lastPath=null,lastKeys=[],lastInput=0,autoIntent=null,lastReady=0,autoUsed=null,drag=null,settingsError='',unsupportedSince=null;
document.querySelectorAll('[data-cm-extension-panel]').forEach(e=>e.remove());
const panel=document.createElement('div');
panel.setAttribute('data-cm-extension-panel','');
panel.style.cssText='position:fixed;right:20px;bottom:112px;z-index:2147483647';
const shadow=panel.attachShadow({mode:'closed'});
shadow.innerHTML=`<style>
:host{font:13px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color-scheme:light dark;--bg:light-dark(#fff,#242424);--text:light-dark(#222,#f1f1f1);--muted:light-dark(#6d6d6d,#aaa);--border:light-dark(#dcdcdc,#424242);--hover:light-dark(#eee,#3b3b3b)}
*{box-sizing:border-box}[hidden]{display:none!important}section{width:338px;max-width:calc(100vw - 16px);padding:10px 13px 13px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:15px;box-shadow:0 5px 24px #0003;display:grid;gap:10px;cursor:auto;user-select:text;position:relative}section.dragging .grip{cursor:grabbing}.grip{position:relative;flex:1;align-self:stretch;min-width:0;margin:0 6px;touch-action:none;user-select:none;display:flex;align-items:center;justify-content:center;color:var(--muted);cursor:grab}.grip svg{display:block;pointer-events:none}.grip:before{content:"";position:absolute;inset:-22px 0 -5px;cursor:grab}
.heading{display:flex;align-items:center;justify-content:space-between;position:relative;height:23px}#panel-title{font-size:14px;font-weight:600;letter-spacing:0;transform:translateY(-1px)}
button{font:inherit;color:inherit;border:0;cursor:pointer;background:transparent}button:focus-visible,a:focus-visible{outline:2px solid #888;outline-offset:2px}button:disabled{opacity:.44;cursor:not-allowed}button svg{display:block;flex:none}#preferences{display:grid;place-items:center;width:26px;height:26px;padding:0;border-radius:7px;color:var(--muted)}#preferences:hover:not(:disabled){background:var(--hover);color:var(--text)}
.main{display:block}.numbers{min-width:0}#count{font-size:26px;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums;letter-spacing:-1px}#observedMetric{font-size:14px;font-weight:500;color:var(--text);font-variant-numeric:tabular-nums}#observed{font-size:11px;color:var(--muted);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.split{position:relative;display:flex;align-items:stretch;flex:none;background:light-dark(#ededed,#363636);border:0;box-shadow:inset 0 0 0 1px light-dark(#d8d8d8,#505050);border-radius:10px;overflow:visible}
.split>button{display:flex;align-items:center;justify-content:center;gap:6px;height:34px;padding-block:0;font-size:13px;font-weight:500;white-space:nowrap}.split>button:hover:not(:disabled){background:light-dark(#dfdfdf,#464646)}.split>button:active:not(:disabled){opacity:.7}#reset{flex:1;padding:0 11px;border-radius:9px 0 0 9px}#dropdown{width:32px;border-radius:0 9px 9px 0;position:relative}#dropdown:before{content:"";position:absolute;left:0;top:25%;bottom:25%;width:1px;background:light-dark(#c1c1c1,#595959)}.split{cursor:pointer}.split:has(#reset:disabled){cursor:not-allowed}.split>button:disabled{pointer-events:none}.split:has(#reset:disabled) #dropdown:not(:disabled){cursor:pointer}
#meter{height:5px;overflow:hidden;border-radius:4px;background:light-dark(#e9e9e9,#414141)}#fill{height:100%;width:0;border-radius:4px;transition:width .2s ease}
.metric{font-size:11px;color:var(--muted);display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:-4px}#metric{font-variant-numeric:tabular-nums;white-space:nowrap;display:flex;align-items:center;gap:4px}#thresholdWrap{position:relative}#threshold,.threshold-option{padding:0;text-decoration:underline;text-underline-offset:2px;cursor:pointer;color:var(--muted);background:transparent;border:0;font:inherit}#threshold:hover,#threshold:focus-visible,.threshold-option:hover,.threshold-option:focus-visible{color:var(--text);background:transparent}#thresholdOptions{position:fixed;right:auto;top:auto;padding:8px;display:flex;flex-direction:column;align-items:flex-end;gap:10px;z-index:20;background:var(--bg);box-shadow:0 4px 14px #0005,0 0 0 1px var(--border);border-radius:4px;white-space:nowrap}
.popover{position:absolute;right:0;z-index:4;padding:4px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:11px;box-shadow:0 5px 20px #0003;min-width:max-content}.popover button{width:100%;display:flex;align-items:center;gap:8px;text-align:left;padding:8px 9px;border-radius:7px;font-size:12px;font-weight:500}.popover button:hover:not(:disabled){background:var(--hover)}.popover small{display:block;color:var(--muted);font-size:10px;margin-top:2px;font-weight:400}.popover svg{width:16px;height:16px;color:var(--muted)}
#tooltip{position:absolute;z-index:5;left:0;right:auto;top:calc(100% + 8px);width:max-content;max-width:240px;padding:7px 10px;border:1px solid var(--border);background:var(--bg);border-radius:8px;box-shadow:0 4px 16px #0003;font-size:12px;pointer-events:none}#notice{font-size:11px;color:var(--muted);line-height:1.4;overflow-wrap:anywhere}#notice a{color:var(--text);text-decoration:underline;cursor:pointer;user-select:text}#notice button{color:var(--text);text-decoration:underline;padding:0;font-size:11px;white-space:nowrap}#noticeActions{display:inline}#noticeActions a,#noticeActions button{display:inline-block;white-space:nowrap}
#restore{position:fixed;left:var(--restore-left,auto);top:var(--restore-top,auto);right:var(--restore-right,20px);bottom:var(--restore-bottom,24px);width:var(--restore-size,48.3px);height:var(--restore-size,48.3px);padding:0;display:grid;place-items:center;color:var(--text);border-radius:50%;background:transparent}
#restore svg{width:100%;height:100%;overflow:visible;pointer-events:none}#restore circle{r:16.75px;fill:none;stroke-width:2.8;transition:r 150ms ease}#restore:hover:not(:disabled) circle,#restore:focus-visible:not(:disabled) circle{r:18.4px}#restoreTrack{stroke:light-dark(#e9e9e9,#414141)}#restoreArc{stroke-linecap:round;transition:r 150ms ease,stroke-dasharray 150ms ease}#restorePercent{fill:currentColor;font-size:11.4px;font-weight:600;font-variant-numeric:tabular-nums;text-anchor:middle;dominant-baseline:central}
@media(prefers-reduced-motion:reduce){#restore circle,#restoreArc{transition:none}}
@media(max-width:375px){section{width:300px;padding:10px}.main{gap:5px}#count{font-size:17px}#observed{font-size:10px}#reset{padding:0 8px}}
</style>
<section aria-label="Remainder">
<div class="heading"><div id="panel-title">Remainder</div><div class="grip" aria-hidden="true"><svg width="24" height="9" viewBox="0 0 24 9" fill="currentColor"><circle cx="5" cy="4.5" r="1.5"/><circle cx="12" cy="4.5" r="1.5"/><circle cx="19" cy="4.5" r="1.5"/></svg></div><button id="preferences" aria-label="Hide Remainder for this chat"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg></button><div id="prefsMenu" class="popover" hidden><button id="hideChat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m3 3 18 18M10 10a3 3 0 0 0 4 4M9 5.5A10 10 0 0 1 12 5c5 0 9 7 9 7a17 17 0 0 1-2.5 3.3M6 6.8C3.5 9 3 12 3 12s4 7 9 7a10 10 0 0 0 4-.9"/></svg>Hide for this chat</button></div></div>
<div class="main"><div class="numbers"><div id="count">Loading…</div><div id="observed"><span id="observedPrefix"></span><span id="observedMetric"></span></div></div></div>
<div class="metric"><span id="threshold-label">Reset threshold</span><span id="metric"><span id="percentage"></span><span id="thresholdWrap"><button id="threshold" aria-label="Change context threshold" aria-expanded="false" aria-controls="thresholdOptions">20k</button><span id="thresholdOptions" hidden><button class="threshold-option" id="threshold10" data-value="10">Sail · 10k</button><button class="threshold-option" id="threshold20" data-value="20">Cruise · 20k</button><button class="threshold-option" id="threshold30" data-value="30">Voyage · 30k</button></span></span></span></div><div id="meter" role="progressbar" aria-label="Estimated visible tokens relative to reset threshold" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="fill"></div></div>
<div class="split"><button id="reset">New chat<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></button><button id="dropdown" aria-label="More new chat options" aria-expanded="false" aria-controls="menu"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div id="tooltip" role="tooltip" hidden></div><div id="menu" class="popover" hidden><button id="summary"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/><path d="M8 12h8m-8 4h8"/></svg><span>Paste summary prompt<small>Stay in this chat</small></span></button><button id="transfer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h17m-5-5 5 5-5 5M21 17H4m5-5-5 5 5 5"/></svg><span>Summarize and transfer<small>Automatically generate and transfer</small></span></button></div></div>
<div id="notice" hidden><span id="noticeText"></span> <span id="noticeActions"><a id="recovery" href="#" target="_blank" rel="noopener noreferrer" hidden>Original chat</a> <button id="copyRecovery" hidden>Copy prompt</button> <button id="cancel" hidden>Cancel</button> <button id="dismiss" hidden>Dismiss</button></span></div>
</section><button id="restore" type="button" hidden aria-label="Show Remainder"><svg viewBox="0 0 40 40" aria-hidden="true"><circle id="restoreTrack" cx="20" cy="20" r="16.75"/><circle id="restoreArc" cx="20" cy="20" r="16.75" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 20 20)"/><text id="restorePercent" x="20" y="20">—</text></svg></button>`;
document.documentElement.append(panel);
const $=id=>shadow.getElementById(id),surface=shadow.querySelector('section'),split=shadow.querySelector('.split');
function alive(){try{return !!chrome.runtime.id&&panel.isConnected;}catch{return false;}}
function dispose(){if(disposed)return;disposed=true;handoff.abandon();controller.abort();observer?.disconnect();clearInterval(timer);clearTimeout(scheduled);clearTimeout(copyTimer);panel.remove();try{chrome.storage.onChanged.removeListener(storageChanged);}catch{}}
async function request(path,operation){
  if(!alive()){dispose();throw Error('Extension updated; refresh ChatGPT.');}
  const r=await chrome.runtime.sendMessage({type:'cm-ledger',path,operation});
  if(!r?.ok)throw Error(r?.error||'Local storage unavailable');
  return r.snapshot;
}
function safeStorage(method,args){return Promise.resolve().then(()=>{if(!alive())throw Error('Extension updated');return chrome.storage.local[method](args);});}
function path(){return C.chatPath(location.pathname)||location.pathname;}
const tracker=T.createTracker({request,changed:()=>schedule()});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function insert(text,append=false){
  if((append?(!D.composer(document)||D.blocked(document)||D.attachments(document)):!D.empty(document))||D.generating(document))throw Error('Clear or send your draft first.');
  const e=D.composer(document);e.focus();
  if(append&&D.draft(document)){if(e instanceof HTMLTextAreaElement||e instanceof HTMLInputElement)text=e.value+"\n\n"+text;else{const selection=document.getSelection();const range=document.createRange();range.selectNodeContents(e);range.collapse(false);selection.removeAllRanges();selection.addRange(range);text="\n\n"+text;}}
  if(e instanceof HTMLTextAreaElement||e instanceof HTMLInputElement){
    const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(e,text);
    e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:text}));
  }else{
    const result=document.execCommand('insertText',false,text);
    if(!result&&!C.normalize(D.draft(document)).endsWith(C.normalize(text)))throw Error('Composer rejected the handoff.');
  }
}
const handoff=H.createHandoff({
  path,session:sessionStorage,now:Date.now,sleep,isActive:alive,uuid:()=>crypto.randomUUID(),
  title:()=>document.title.replace(/\s*[|–-]\s*ChatGPT$/i,'').trim(),
  messages:()=>D.handoffMessages(document),
  draft:()=>D.draft(document),attachments:()=>D.attachments(document),empty:()=>D.empty(document),
  generating:()=>D.generating(document),blocked:()=>D.blocked(document),fresh:()=>!D.messages(document).length,
  insert,sendButton:()=>{const b=D.send(document);return b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'?b:null;},
  newChatControl:()=>({click:()=>location.assign('https://chatgpt.com/')}),changed:()=>schedule()
});
let hovered=false,tipReason='',tipSuppressed=false;
function hideTip(){$('tooltip').hidden=true;}
function maybeTip(){hideTip();if(tipSuppressed||!hovered||!tipReason||!$('menu').hidden)return;$('tooltip').textContent=tipReason;$('tooltip').hidden=false;positionPopover($('tooltip'),split);}
function positionPopover(el,anchor){if(el.hidden)return;const rect=anchor.getBoundingClientRect(),height=el.offsetHeight||40;const below=innerHeight-rect.bottom>=height+12;el.style.top=below?'calc(100% + 8px)':'auto';el.style.bottom=below?'auto':'calc(100% + 8px)';}
function closeMenu(){ $('menu').hidden=true;$('dropdown').setAttribute('aria-expanded','false');hideTip();}
function closePrefs(){ $('prefsMenu').hidden=true;$('preferences').setAttribute('aria-expanded','false');}
function positionThreshold(){const el=$('thresholdOptions');if(el.hidden)return;const a=$('threshold').getBoundingClientRect(),h=el.offsetHeight||144,w=el.offsetWidth||30;const below=innerHeight-a.bottom-6,above=a.top-12;el.style.left=Math.max(8,Math.min(a.right-w,innerWidth-w-8))+'px';el.style.top=(below>=h||below>=above?Math.max(8,Math.min(a.bottom+6,innerHeight-h-8)):Math.max(8,a.top-h-12))+'px';}
function closeThreshold(){ $('thresholdOptions').hidden=true;$('threshold').setAttribute('aria-expanded','false');}
function closeAll(){closeMenu();closePrefs();closeThreshold();}
function place(x,y){const r=surface.getBoundingClientRect();if(!r.width)return;panel.style.right='auto';panel.style.bottom='auto';panel.style.left=Math.max(8,Math.min(x,innerWidth-r.width-8))+'px';panel.style.top=Math.max(8,Math.min(y,innerHeight-r.height-8))+'px';}
function restorePosition(){
  const anchor=D.toolbarAnchor(document,innerWidth),bar=D.composerScope(document)||D.composer(document);
  const r=bar?.getBoundingClientRect(),h=48.3;
  const bottom=r&&r.height?Math.max(12,Math.min(innerHeight-h-12,innerHeight-(r.top+r.height/2)-h/2)):24;
  const set=(key,value)=>panel.style.setProperty('--restore-'+key,value);
  set('left',anchor?anchor.x+'px':'auto');set('top',anchor?anchor.y+'px':'auto');
  set('right',anchor?'auto':'20px');set('bottom',anchor?'auto':bottom+'px');set('size',(anchor?.height||h)+'px');
}

const grip=shadow.querySelector('.grip');
on(grip,'pointerdown',e=>{if(e.button!==0)return;const r=surface.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};grip.setPointerCapture(e.pointerId);surface.classList.add('dragging');e.preventDefault();closeAll();});
on(grip,'pointermove',e=>{if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y);});
function finishDrag(e){if(drag?.id!==e.pointerId)return;drag=null;surface.classList.remove('dragging');const r=surface.getBoundingClientRect();safeStorage('set',{panelPosition:{x:r.left,y:r.top}}).catch(()=>{});}
on(grip,'pointerup',finishDrag);on(grip,'pointercancel',finishDrag);on(window,'resize',()=>{if(surface.hidden)restorePosition();else if(panel.style.left){const r=surface.getBoundingClientRect();place(r.left,r.top);}schedule();});
on(split,'pointerenter',()=>{hovered=true;maybeTip();});on(split,'pointerleave',()=>{hovered=false;tipSuppressed=false;hideTip();});
on(document,'pointerdown',e=>{hideTip();const path=e.composedPath();if(!path.includes(panel))closeAll();},{capture:true});
on(shadow,'pointerdown',e=>{const path=e.composedPath();if(!path.includes($('menu'))&&!path.includes($('dropdown')))closeMenu();},{capture:true});
on(document,'keydown',e=>{if(e.key==='Escape'){closeAll();hideTip();}if(e.isTrusted&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&D.composer(document)?.contains(e.target))markIntent();},{capture:true});
on(document,'click',e=>{if(e.isTrusted&&D.send(document)?.contains(e.target))markIntent();},{capture:true});
on(document,'input',e=>{if(e.isTrusted){lastInput=Date.now();autoIntent=null;}schedule();},{capture:true});
on(document,'scroll',()=>schedule(),{capture:true,passive:true});
on($('threshold'),'click',()=>{const open=$('thresholdOptions').hidden;closeAll();if(!open)return;for(const n of [10,20,30])$('threshold'+n).hidden=false;$('thresholdOptions').hidden=false;$('threshold').setAttribute('aria-expanded','true');positionThreshold();schedule();});
async function saveThreshold(n){closeThreshold();try{await safeStorage('set',{threshold:n*1000});settings=C.settings({...settings,threshold:n*1000});settingsError='';schedule();}catch{settingsError='Could not save context threshold.';schedule();}}
for(const n of [10,20,30])on($('threshold'+n),'click',()=>void saveThreshold(n));
on($('reset'),'click',()=>{tipSuppressed=true;closeAll();void handoff.run('retrieve');});
on($('dropdown'),'click',()=>{closeThreshold();closePrefs();hideTip();const open=$('menu').hidden;$('menu').hidden=!open;$('dropdown').setAttribute('aria-expanded',String(open));positionPopover($('menu'),split);});
on($('summary'),'click',()=>{closeAll();handoff.pastePrompt();});
on($('transfer'),'click',()=>{closeAll();void handoff.run('summary');});
on($('preferences'),'click',()=>{closeAll();autoIntent=null;if(path()==='/'){homeHidden=true;sessionStorage.setItem('cm-home-hidden','1');schedule();}else tracker.hide(true);});
on($('restore'),'click',()=>{if(path()==='/'){homeHidden=false;sessionStorage.removeItem('cm-home-hidden');schedule();}else tracker.hide(false);});
on($('cancel'),'click',()=>{handoff.cancel();$('noticeText').textContent='';$('cancel').hidden=true;schedule();});
on($('dismiss'),'click',()=>handoff.dismiss());
let copyTimer=0;
on($('copyRecovery'),'click',async()=>{const text=handoff.view().recovery?.text;if(!text)return;try{await navigator.clipboard.writeText(text);$('copyRecovery').textContent='Copied';}catch{$('copyRecovery').textContent='Copy unavailable';}clearTimeout(copyTimer);copyTimer=setTimeout(()=>{$('copyRecovery').textContent='Copy prompt';},1000);});
function markIntent(){if(!C.eligible(path())||handoff.view().busy||!D.draft(document))return;autoIntent={path:path(),keys:new Set(D.messages(document).flatMap(D.keys)),at:Date.now()};lastReady=0;}
function storageChanged(changes,area){
  if(area!=='local'||disposed)return;
  for(const [key,value] of Object.entries(changes)){
    if(key.startsWith('cm-ledger:')&&value.newValue)tracker.external(key.slice('cm-ledger:'.length),value.newValue);
    if(Object.hasOwn(C.defaults,key))settings=C.settings({...settings,[key]:value.newValue});
  }
  schedule();
}
try{chrome.storage.onChanged.addListener(storageChanged);}catch{}
safeStorage('get',C.defaults).then(v=>{settings=C.settings(v);schedule();}).catch(()=>{settingsError='Settings unavailable; using defaults.';schedule();});
safeStorage('get','panelPosition').then(({panelPosition:p})=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))place(p.x,p.y);}).catch(()=>{});
function schedule(){if(disposed||scheduled)return;scheduled=setTimeout(()=>{scheduled=0;tick();},85);}
// Hold readout text steady during a drag-selection or while it remains
// selected. Ledger tracking continues; only presentation is deferred.
let selecting=false,freezeReadout=false;
on(shadow,'pointerdown',e=>{const route=e.composedPath();if(e.button===0&&route.includes(surface)&&!route.some(n=>n?.tagName==='BUTTON'||n?.tagName==='A'||n===grip))selecting=true;});
function stopSelecting(){selecting=false;schedule();}
on(window,'pointerup',stopSelecting,{capture:true});
on(window,'pointercancel',stopSelecting,{capture:true});
on(window,'blur',stopSelecting);
on(document,'selectionchange',()=>schedule());
function selectedReadout(){
  if(selecting)return true;
  for(const selection of [shadow.getSelection?.(),document.getSelection?.()]){
    if(!selection||selection.isCollapsed||!selection.rangeCount)continue;
    const range=selection.getRangeAt(0);
    if(['count','observed','threshold-label','percentage','threshold'].some(id=>range.intersectsNode($(id))))return true;
  }
  return false;
}
function setText(id,value){const e=$(id);if(e.textContent!==value)e.textContent=value;}
function readoutText(id,value){if(!freezeReadout)setText(id,value);}
function render(view,h,eligible){
  const supported=eligible||path()==='/';
  if(supported)unsupportedSince=null;else unsupportedSince??=Date.now();
  panel.hidden=!supported&&!h.busy&&!h.recovery&&Date.now()-unsupportedSince>1500;
  surface.hidden=(eligible?view.hidden:path()==='/'&&homeHidden)&&!h.busy;$('restore').hidden=!surface.hidden;
  if(surface.hidden)restorePosition();
  $('restore').disabled=!view.loaded;
  $('preferences').disabled=eligible&&!view.loaded;
  const count=view.tokens,ratio=count/settings.threshold,guide=C.guidance(count,settings.threshold),used=Math.max(0,Math.min(100,ratio*100));
  freezeReadout=selectedReadout();
  readoutText('count',view.loaded?(count?'~':'')+(count>=1000?(count/1000).toFixed(1)+'k':count)+(count===1?' token':' tokens'):view.error?'Storage unavailable':'Loading…');
  readoutText('observedPrefix',view.loaded?"You've sent ":'');readoutText('observedMetric',view.loaded?view.users+(view.users===1?' message':' messages'):'');
  readoutText('threshold-label',eligible&&settings.mode!=='manual'&&ratio>=1?'New chat recommended':'Recommended context limit');
  readoutText('percentage',view.loaded?Math.round(ratio*100)+'% ·':'— ·');readoutText('threshold',(settings.threshold/1000)+'k');
  $('fill').style.width=(view.loaded?used:0)+'%';$('fill').style.background=guide.color;
  $('meter').setAttribute('aria-valuenow',String(view.loaded?Math.round(used):0));
  const percent=view.loaded?Math.round(ratio*100)+'%':'—';
  setText('restorePercent',percent);
  const arc=$('restoreArc'),progress=view.loaded?used:0;
  arc.setAttribute('stroke-dasharray',progress+' 100');arc.setAttribute('stroke',guide.color);arc.style.opacity=progress?'1':'0';
  $('restore').setAttribute('aria-label','Show Remainder — '+(view.loaded?percent+' of reset threshold':'loading estimate'));

  const reason=h.busy?'Handoff in progress':!eligible?'Start a conversation before transferring it.':D.editing(document)?'Finish editing your message first':D.dictating(document)?'Finish dictation first':D.generating(document)?'Wait for the response to finish':!D.composer(document)?'Wait for the message box to load, or refresh ChatGPT.':!D.empty(document)?'Clear or send your draft first':'';
  const menuReason=h.busy||!eligible||D.blocked(document)||D.generating(document)||!D.composer(document);
  $('reset').disabled=$('transfer').disabled=!!reason;
  $('summary').disabled=!!menuReason||D.attachments(document);
  $('dropdown').disabled=!!menuReason;if(menuReason&&!$('menu').hidden)closeMenu();
  if(reason!==tipReason){tipReason=reason;maybeTip();}
  const note=h.status||(view.error?'Local counts could not be saved; retrying.':settingsError);
  setText('noticeText',note);$('notice').hidden=!note&&!h.recovery;
  $('recovery').hidden=!h.recovery;
  if(h.recovery)$('recovery').href=h.recovery.url;else $('recovery').removeAttribute('href');
  $('copyRecovery').hidden=!h.recovery?.text;$('cancel').hidden=!h.busy;$('dismiss').hidden=h.busy||!h.recovery;
  if(!$('thresholdOptions').hidden)positionThreshold();
  if(!$('menu').hidden)positionPopover($('menu'),split);
  if(!$('prefsMenu').hidden)positionPopover($('prefsMenu'),shadow.querySelector('.heading'));
  if(!$('tooltip').hidden)positionPopover($('tooltip'),split);
  if(panel.style.left&&!surface.hidden){const r=surface.getBoundingClientRect();if(r.right>innerWidth-8||r.bottom>innerHeight-8)place(r.left,r.top);}
}
function tick(){try{tickImpl();}catch(e){console.error('[Remainder] UI update failed',e);}}
function tickImpl(){
  if(disposed)return;
  if(!panel.isConnected){try{if(chrome.runtime.id&&!document.querySelector('[data-cm-extension-panel]'))document.documentElement.append(panel);}catch{}}
  if(!alive()){dispose();return;}
  const p=path(),eligible=C.eligible(p),now=Date.now();
  if(p!==lastPath){
    const previous=lastKeys;lastPath=p;lastKeys=[];autoIntent=null;lastReady=0;closeAll();
    tracker.open(p,previous);
    if(!handoff.view().busy){handoff.dismiss();void handoff.resume();}
  }
  const ms=D.messages(document),records=D.observations(ms);
  if(eligible){tracker.observe(records,D.conversationMarker(document));lastKeys=records.flatMap(r=>r.keys);}
  tracker.retry();
  const v=tracker.view(),h=handoff.view();render(v,h,eligible);
  // Auto mode is armed only by a trusted send action in this tab and a newly
  // observed user message, never by loading/scanning a long historical chat.
  const lastUser=records.filter(r=>r.role==='user').at(-1);
  const autoReady=eligible&&autoIntent?.path===p&&now-autoIntent.at<10*60*1000&&lastUser&&!lastUser.keys.some(k=>autoIntent.keys.has(k))&&v.loaded&&v.healthy&&!v.saving&&!v.hidden&&!h.busy&&!h.recovery&&settings.mode==='automatic'&&v.tokens>=settings.threshold&&v.users>=3&&D.empty(document)&&!D.generating(document)&&D.nearBottom(document)&&document.visibilityState==='visible'&&document.hasFocus()&&now-lastInput>8000&&!split.matches(':hover')&&$('menu').hidden&&$('prefsMenu').hidden&&$('thresholdOptions').hidden;
  if(!autoReady)lastReady=0;else if(!lastReady)lastReady=now;
  else if(now-lastReady>=8000&&autoUsed!==lastUser.keys[0]){autoUsed=lastUser.keys[0];autoIntent=null;void handoff.run(settings.handoffMode);}
}
observer=new MutationObserver(()=>schedule());observer.observe(document.body||document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-chatgpt-search-unit-key','data-chatgpt-search-message-ids','data-accepted-prompt-id','data-final-response','data-chatgpt-conversation-selection-target','disabled','aria-disabled','aria-label','contenteditable','hidden','aria-hidden','inert']});
on(window,'popstate',()=>schedule());on(window,'pageshow',()=>schedule());on(document,'visibilitychange',()=>schedule());
timer=setInterval(tick,500);tick();
})();
