'use strict';
const handoffMode=document.getElementById('handoffMode'),mode=document.getElementById('mode'),threshold=document.getElementById('threshold'),status=document.getElementById('status'),save=document.getElementById('save');
save.disabled=true;
chrome.storage.local.get(CM.defaults).then(v=>{const s=CM.settings(v);mode.value=s.mode;threshold.value=s.threshold;handoffMode.value=s.handoffMode;save.disabled=false;}).catch(()=>{status.textContent='Could not load settings. Reload the extension.';});
save.onclick=async()=>{
  if(!threshold.reportValidity())return;
  if(mode.value==='automatic'&&!confirm('In automatic mode, after you send a message in the active tab and the estimate exceeds the threshold, the extension may open a fresh chat. Summary mode can send a summary request; the new chat receives a draft, never an automatic send. Enable?'))return;
  save.disabled=true;
  try{await chrome.storage.local.set(CM.settings({mode:mode.value,threshold:Number(threshold.value),handoffMode:handoffMode.value}));status.textContent='Saved';}catch{status.textContent='Could not save settings.';}finally{save.disabled=false;}
};
