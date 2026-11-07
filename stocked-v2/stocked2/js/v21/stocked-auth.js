/* Stocked 2.1.1: a private household key, never a published credential. */
(function(root){
  'use strict';
  const legacyKey='stocked-v21-session-token';
  // Storage is shared by ORIGIN, not path. This suffix prevents accidental
  // cross-kitchen reuse, but does not isolate other same-origin applications.
  const storageKey='stocked-v211-key:'+String(CONFIG.SCRIPT_URL||'');
  let token='', started=false, locked=false;
  const controllers=new Set();
  const readSaved=()=>{try{return localStorage.getItem(storageKey)||'';}catch(_){return '';}};
  const eraseSaved=()=>{try{localStorage.removeItem(storageKey);return true;}catch(_){return false;}};
  const eraseLegacy=()=>{try{sessionStorage.removeItem(legacyKey);}catch(_){}};
  function wipe(){token='';CONFIG.API_TOKEN='';eraseLegacy();return eraseSaved();}
  function authError(message,code){const e=new Error(message);e.code=code;return e;}
  CONFIG.API_TOKEN=''; // Ignore any legacy hardcoded credential in a stale config.
  eraseLegacy();
  const auth={
    async post(action,payload={}){
      let endpoint;
      try{endpoint=new URL(CONFIG.SCRIPT_URL);}catch(_){throw Error('Set the Apps Script /exec URL in js/config.js.');}
      if(endpoint.origin!=='https://script.google.com' || !/^\/macros\/s\/[^/]+\/exec$/.test(endpoint.pathname) || endpoint.search || endpoint.hash)
        throw Error('Use the HTTPS script.google.com Web App URL ending in /exec, with no query or fragment.');
      if(locked || !token)throw authError('Enter your household key.','AUTH_REQUIRED');
      const controller=new AbortController();controllers.add(controller);
      const timer=setTimeout(()=>controller.abort(),30000);
      try{
        const res=await fetch(endpoint.href,{
          method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
          body:JSON.stringify({token,action,payload}),signal:controller.signal,
          cache:'no-store',redirect:'follow',credentials:'omit',referrerPolicy:'no-referrer'
        });
        if(!res.ok)throw Error('Sheet returned HTTP '+res.status+'.');
        let json;
        try{json=await res.json();}catch(_){throw Error('The Sheet returned a non-JSON response. Check the Web App deployment.');}
        if(!json || typeof json!=='object' || Array.isArray(json))throw Error('Unexpected Sheet response.');
        if(json.code==='AUTH_REQUIRED' || json.error==='Bad token'){
          wipe();
          // Never automatically retry writes after a rejected or rotated key.
          if(started)auth.clear();
          throw authError('That key was rejected. Enter the current household key.','AUTH_REQUIRED');
        }
        if(json.error)throw authError(String(json.error),json.code||'BACKEND_ERROR');
        if(locked)throw authError('Stocked is locked.','LOCKED');
        return json;
      }catch(e){
        if(e.name==='AbortError')throw Error('Request stopped or timed out. A write may have completed. Reload and check before trying again.');
        if(e instanceof TypeError)throw Error('Cannot reach Google Apps Script. Check your connection and deployment.');
        throw e;
      }finally{clearTimeout(timer);controllers.delete(controller);}
    },
    clear(){
      locked=true;const cleared=wipe();controllers.forEach(c=>c.abort());
      if(!cleared)alert('Browser storage could not be cleared. Clear this site’s data in your browser settings before using a shared device.');
      // A reload clears rendered data and app memory. Requests already received
      // by the backend may still finish; this cannot undo them.
      location.reload();
    },
    async start(init){
      if(CONFIG.DEMO_MODE){await init();return;}
      if(document.getElementById('stockedLogin') || started)return;
      const saved=readSaved();token=saved;
      const modal=document.createElement('dialog');
      modal.id='stockedLogin';modal.className='sp-login-overlay';
      modal.setAttribute('aria-labelledby','spLoginTitle');
      modal.innerHTML='<form class="sp-login-card"><span class="sp-eyebrow">STOCKED · PRIVATE HOUSEHOLD</span><h2 id="spLoginTitle">Connect to your kitchen</h2><p>Paste the current key from your private Sheet’s Settings tab, next to api_token.</p><label for="spToken">Household access key</label><input id="spToken" class="input" autocomplete="off" autocapitalize="none" spellcheck="false" type="password" maxlength="128" placeholder="Paste your key" aria-describedby="spRememberRisk"><label class="sp-remember"><input id="spRemember" type="checkbox"> Remember key on this device</label><p id="spRememberRisk" class="sp-micro">Optional, off by default. Remembering stores the key unencrypted in this browser’s local storage until you forget it. Anyone using this browser profile, or scripts running on this site’s origin, may read it. Use only on a trusted personal device. Otherwise the key lasts only until this page reloads or closes.</p><div class="sp-login-error" role="status" aria-live="polite" id="spLoginError"></div><button id="spUnlock" type="submit" class="btn btn-primary">Unlock Stocked</button><button id="spForget" type="button" class="btn btn-ghost">Forget saved key</button><p class="sp-micro">Rotate the previously public key first. Never put the new key in website files, a URL, or chat.</p></form>';
      document.body.appendChild(modal);modal.addEventListener('cancel',e=>e.preventDefault());modal.showModal();
      const form=modal.querySelector('form'),input=modal.querySelector('#spToken'),error=modal.querySelector('#spLoginError'),btn=modal.querySelector('#spUnlock'),remember=modal.querySelector('#spRemember');
      remember.checked=!!saved;
      let busy=false;
      async function verify(candidate){
        if(busy)return;
        if(!candidate){error.textContent='Enter your household key.';input.focus();return;}
        busy=true;btn.disabled=true;input.disabled=true;remember.disabled=true;
        token=candidate;error.textContent='Checking connection…';
        try{
          const data=await auth.post('getAll',{});
          if(!Array.isArray(data.inventory) || !data.settings)throw Error('The backend did not return inventory. Deploy both updated Apps Script files.');
          let removed=true,stored=false;
          if(remember.checked){try{localStorage.setItem(storageKey,token);stored=true;}catch(_){removed=eraseSaved();}}
          else removed=eraseSaved();
          input.value='';
          if(remember.checked && !stored)alert('This browser blocked saving the key. Stocked will use it for this page only.');
          if(!remember.checked && !removed)alert('An older saved key could not be removed. Clear this site’s data in your browser settings.');
          await init(data);started=true;modal.close();modal.remove();
        }catch(e){
          error.textContent=e.message||'Connection failed.';input.value='';
          if(e.code==='AUTH_REQUIRED'){token='';remember.checked=false;}
          btn.textContent=token?'Retry connection':'Unlock Stocked';
        }finally{busy=false;btn.disabled=false;input.disabled=false;remember.disabled=false;input.focus();}
      }
      form.addEventListener('submit',e=>{e.preventDefault();verify(input.value.trim()||token);});
      modal.querySelector('#spForget').addEventListener('click',()=>auth.clear());
      remember.addEventListener('change',()=>{if(!remember.checked && !eraseSaved())error.textContent='Could not remove saved key. Clear this site’s data in browser settings.';});
      // Always validate cached credentials before loading kitchen data.
      if(saved)await verify(saved);else input.focus();
    }
  };
  addEventListener('storage',e=>{if(e.storageArea===localStorage && (e.key===storageKey || e.key===null) && !readSaved())auth.clear();});
  // Back/Forward cache must not resurrect an unlocked document and key.
  addEventListener('pagehide',()=>{token='';controllers.forEach(c=>c.abort());});
  addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  root.StockedAuth=auth;
})(typeof window!=='undefined'?window:globalThis);
