// Minimal DOM/Chrome fixture for exercising the actual content script in Node.
// It models the observed selectors and lifecycle, not browser layout or React.
'use strict';
const vm=require('node:vm'),fs=require('node:fs');
class Element{
  constructor(tag='div',attrs={},value=''){this.tagName=tag.toUpperCase();this.attrs={...attrs};this.children=[];this.parentElement=null;this.rawText=value;this.style={setProperty(k,v){this[k]=v;}};this.listeners={};this.hidden=false;this.disabled=false;this.classList={add(){},remove(){},toggle(){}};}
  append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}}
  remove(){const p=this.parentElement;if(p)p.children=p.children.filter(e=>e!==this);this.parentElement=null;}
  get isConnected(){return this.tagName==='HTML'||!!this.parentElement?.isConnected;}
  get innerText(){return this.rawText+this.children.map(e=>e.innerText).join('\n');}
  set innerText(t){this.rawText=t;this.children=[];}
  get textContent(){return this.innerText;}
  set textContent(t){this.innerText=t;}
  getAttribute(n){return this.attrs[n]??null;}
  setAttribute(n,v){this.attrs[n]=String(v);}
  removeAttribute(n){delete this.attrs[n];}
  matches(selector){
    return selector.split(',').some(raw=>{
      const s=raw.trim();if(!s||s===':hover')return false;
      const parts=s.split(/\s+(?![^\[]*\])/);
      if(parts.length>1){const last=parts.pop();return this.matches(last)&&!!this.parentElement?.closest(parts.join(' '));}
      const tag=s.match(/^[a-z][a-z0-9-]*/i)?.[0];if(tag&&this.tagName!==tag.toUpperCase())return false;
      const ident=s.match(/#([\w-]+)/)?.[1];if(ident&&this.attrs.id!==ident)return false;
      const cls=s.match(/\.([\w-]+)/)?.[1];if(cls&&!String(this.attrs.class||'').split(' ').includes(cls))return false;
      for(const m of s.matchAll(/\[([^\]=*^]+)(?:([*^]?=)"([^"]*)")?\]/g)){
        const [,key,op,value]=m,a=this.getAttribute(key);
        if(key==='hidden'&&this.hidden&&!op)continue;
        if(a===null)return false;if(op==='='&&a!==value)return false;if(op==='^='&&!a.startsWith(value))return false;if(op==='*='&&!a.includes(value))return false;
      }
      return !!(tag||ident||cls||s.includes('['));
    });
  }
  closest(selector){for(let n=this;n;n=n.parentElement)if(n.matches(selector))return n;return null;}
  querySelectorAll(selector){return this.children.flatMap(e=>[...(e.matches(selector)?[e]:[]),...e.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  getElementById(id){return this.querySelector('#'+id);}
  compareDocumentPosition(other){let root=this;while(root.parentElement)root=root.parentElement;const all=[root,...flatten(root)];return all.indexOf(this)<all.indexOf(other)?4:2;}
  getClientRects(){return this.closest('[hidden]')?[]:[this.getBoundingClientRect()];}
  getBoundingClientRect(){return {left:900,top:600,right:1238,bottom:750,width:338,height:150};}
  get offsetHeight(){return 42;}
  get offsetWidth(){return 338;}
  addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);}
  click(){for(const fn of this.listeners.click||[])fn({target:this,composedPath:()=>[this]});this.onclick?.();}
  contains(node){return node===this||flatten(this).includes(node);}
  focus(){}
  setPointerCapture(){}
  dispatchEvent(){}
  attachShadow(){const s=new Element('shadow');s.parentElement=this;this.shadow=s;return s;}
  set innerHTML(markup){
    // Parse just the element nesting and ID/class attributes used by the overlay.
    this.children=[];const stack=[this];
    for(const m of markup.replace(/<style>[\s\S]*?<\/style>/g,'').matchAll(/<\/?([a-z][\w-]*)([^>]*?)>/gi)){
      const [whole,tag,attrs]=m;if(whole.startsWith('</')){if(stack.length>1)stack.pop();continue;}
      const a={};for(const pair of attrs.matchAll(/([\w-]+)="([^"]*)"/g))a[pair[1]]=pair[2];
      const e=new Element(tag,a);e.hidden=/\bhidden\b/.test(attrs);stack.at(-1).append(e);
      if(!whole.endsWith('/>')&&!['circle','path','rect','input','br'].includes(tag))stack.push(e);
    }
  }
}
function flatten(el){return el.children.flatMap(e=>[e,...flatten(e)]);}
class Textarea extends Element{constructor(){super('textarea',{id:'prompt-textarea'});this.value='';}}
class Input extends Element{constructor(){super('input');this.value='';}}
Object.defineProperty(Textarea.prototype,'value',{get(){return this.v||'';},set(v){this.v=v;}});Object.defineProperty(Input.prototype,'value',{get(){return this.v||'';},set(v){this.v=v;}});
function fixture(path,range){
  const html=new Element('html'),body=new Element('body'),main=new Element('main'),thread=new Element('div',{class:'thread-scroll-container','data-chatgpt-conversation-selection-target':path.split('/').at(-1)}),form=new Element('form'),composer=new Textarea(),send=new Element('button',{'data-testid':'send-button'}),attach=new Element('button',{'data-testid':'composer-attachment-button'}),native=new Element('a',{href:'/',title:'New chat'},'New chat');
  html.append(body);body.append(native,main);main.append(thread,form);form.append(composer,send,attach);
  function setWindow(indices){
    thread.children=[];for(const i of indices){
      const turn=new Element('div',{'data-turn-key':'turn-'+i});
      const user=new Element('div',{'data-chatgpt-search-unit-key':'turn-'+i+':0:user','data-chatgpt-search-message-ids':'turn-'+i,'data-accepted-prompt-id':'turn-'+i});
      user.append(new Element('div',{'data-user-message-bubble':'true'},'u'.repeat(720)));
      const assistant=new Element('div',{'data-chatgpt-search-unit-key':'turn-'+i+':2:assistant','data-chatgpt-search-message-ids':'response-'+i+' response-'+i,'data-chatgpt-assistant-response':'','data-final-response':''});
      assistant.append(new Element('div',{'data-response-body':''},'a'.repeat(1080)));
      turn.append(user,assistant);thread.append(turn);
    }
  }
  setWindow(range);
  const doc={documentElement:html,body,title:'Test | ChatGPT',visibilityState:'visible',querySelector:s=>html.querySelector(s),querySelectorAll:s=>html.querySelectorAll(s),createElement:t=>new Element(t),listeners:{},addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);},hasFocus:()=>true};
  return {doc,thread,composer,form,send,native,setWindow};
}
async function loadContent({path,range,store,kv,session=new Map()}){
  const f=fixture(path,range),timers=new Map(),intervals=new Map();let timerId=0;
  const set=(map,fn)=>{map.set(++timerId,fn);return timerId;};
  const chrome={runtime:{id:'fixture-extension',sendMessage:async m=>({ok:true,snapshot:await store.transact(m.path,m.operation)})},storage:{local:{get:async k=>typeof k==='string'?{[k]:kv[k]}:{...k,...kv},set:async v=>Object.assign(kv,v)},onChanged:{addListener(){},removeListener(){}}}};
  const context=vm.createContext({document:f.doc,location:{pathname:path,assign(url){this.assigned=url;}},window:{listeners:{},addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);}},chrome,console,AbortController,crypto:require('node:crypto').webcrypto,sessionStorage:{getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},navigator:{clipboard:{writeText:async()=>{}}},innerWidth:1440,innerHeight:900,HTMLTextAreaElement:Textarea,HTMLInputElement:Input,InputEvent:class{},MutationObserver:class{observe(){}disconnect(){}},setTimeout:fn=>set(timers,fn),clearTimeout:i=>timers.delete(i),setInterval:fn=>set(intervals,fn),clearInterval:i=>intervals.delete(i)});
  const manifest=JSON.parse(fs.readFileSync('manifest.json','utf8'));for(const script of manifest.content_scripts[0].js)vm.runInContext(fs.readFileSync(script,'utf8'),context,{filename:script});
  const panel=f.doc.querySelector('[data-cm-extension-panel]'),get=id=>panel.shadow.getElementById(id);
  async function settle(){for(let i=0;i<12;i++){for(const [key,fn] of [...timers]){timers.delete(key);fn();}await new Promise(r=>setImmediate(r));}}
  async function poll(){for(const fn of intervals.values())fn();await settle();}
  await settle();return {...f,get,poll,settle,chrome,context,session};
}
module.exports={fixture,loadContent,Element};
