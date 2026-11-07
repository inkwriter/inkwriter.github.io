/* Stocked 2.1 — small integration layer. Original app.js remains responsible for legacy features. */
(function(root){
  'use strict';
  const Core=root.StockedCore;
  const SP={actions:{},onRender:[],onInventory:[],onRecipes:[],onMealPlan:[],onModalItem:[],onModalRecipe:[],
    filters:{mealType:'dinner',maxMinutes:0,difficulty:'',recipeTime:0,recipeDifficulty:''},
    busyItems:new Map(),auditDraft:null};
  SP.el=(id)=>document.getElementById(id);
  SP.html=(s)=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  SP.data=()=>state.data;
  SP.today=()=>Core.todayLocal();
  SP.knownItems=()=> (state.data?.inventory||[]).filter(i=>i.status==='active');
  SP.renderPart=(part)=>{for(const cb of SP[part] || []) try{cb();}catch(e){console.error('Stocked extension:',e);}};
  SP.notify=(msg)=>{if(typeof toast==='function')toast(msg);};
  SP.run=async(fn,button)=>{if(button)button.disabled=true;try{return await fn();}catch(e){SP.notify(e.message||String(e));console.error(e);}finally{if(button)button.disabled=false;}};
  SP.update=async()=>{await reload();};
  SP.post=async(action,p)=>{
    if(!CONFIG.DEMO_MODE)return apiPost(action,p);
    const d=DEMO;
    d.leftovers=d.leftovers||[];d.wasteLog=d.wasteLog||[];d.auditHistory=d.auditHistory||[];
    if(action==='addLeftover'){
      const x={...p,leftoverId:`LO-${String(d.leftovers.length+1).padStart(4,'0')}`,status:'active'};
      d.leftovers.push(x);return {ok:true,leftover:x};
    }
    if(action==='updateLeftover'){
      const x=d.leftovers.find(l=>l.leftoverId===p.leftoverId);
      if(!x)throw Error('Leftover not found');Object.assign(x,p.fields);return {ok:true};
    }
    if(action==='logWaste'){
      const i=d.inventory.find(i=>i.itemId===p.itemId);if(!i)throw Error('Item not found');
      if(Number(p.quantity)>Number(i.quantity))throw Error('Quantity exceeds inventory');
      i.quantity=Core.round(Number(i.quantity)-Number(p.quantity));
      const entry={wasteId:`WA-${String(d.wasteLog.length+1).padStart(4,'0')}`,date:SP.today(),
        itemId:i.itemId,itemName:i.itemName,quantity:p.quantity,unit:i.unit,reason:p.reason,
        estimatedCost:Core.round(Number(p.quantity)*Number(i.unitCost||0)),status:'active'};
      d.wasteLog.push(entry);return{ok:true,entry,quantity:i.quantity};
    }
    if(action==='discardLeftover'){
      const l=d.leftovers.find(x=>x.leftoverId===p.leftoverId);
      if(!l||l.status!=='active')throw Error('Leftovers already eaten or discarded');
      l.status='discarded';
      const entry={wasteId:`WA-${String(d.wasteLog.length+1).padStart(4,'0')}`,
        date:SP.today(),itemId:'',itemName:l.name,quantity:l.portions,unit:'portions',
        reason:'Leftovers discarded',estimatedCost:0,notes:`From leftover ${l.leftoverId}`,status:'active'};
      d.wasteLog.push(entry);return{ok:true,entry};
    }
    if(action==='saveAudit'){
      for(const x of p.entries){const i=d.inventory.find(i=>i.itemId===x.itemId);
        if(!i||Number(i.quantity)!==Number(x.expectedQty))throw Error('Inventory changed. Restart audit.');}
      const aid=`AU-${String(d.auditHistory.length+1).padStart(4,'0')}`;
      p.entries.forEach(x=>{const i=d.inventory.find(i=>i.itemId===x.itemId);i.quantity=Number(x.countedQty);
        d.auditHistory.push({auditId:aid,date:SP.today(),...x});});
      return {ok:true,auditId:aid,verified:p.entries.length,adjusted:p.entries.filter(x=>x.expectedQty!==x.countedQty).length};
    }
    throw Error('Unknown demo action '+action);
  };
  SP.bindActions=()=>{
    document.addEventListener('click',e=>{
      const button=e.target.closest('[data-sp]');if(!button)return;
      const key=button.dataset.sp,handler=SP.actions[key];if(!handler)return;
      e.preventDefault();SP.run(()=>handler(button,e),button);
    });
    document.addEventListener('change',e=>{
      const key=e.target.dataset.spChange;
      if(key&&SP.actions[key]) SP.run(()=>SP.actions[key](e.target,e));
    });
  };
  SP.exportData=()=>{
    if(!state.data)return;
    const d=structuredClone(state.data);
    if(d.settings)delete d.settings.api_token;
    const blob=new Blob([JSON.stringify({format:'Stocked backup',version:'2.1',created: new Date().toISOString(),data:d},null,2)],
      {type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;
    a.download=`stocked-backup-${SP.today()}.json`;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  SP.adjust=async(itemId,delta,options={})=>{
    const previous=SP.busyItems.get(itemId)||Promise.resolve();
    const job=previous.catch(()=>{}).then(async()=>{
      const it=(state.data.inventory||[]).find(i=>i.itemId===itemId);
      if(!it)throw Error('Item not found');
      const before=Number(it.quantity||0);
      const res=await apiPost('quickAdd',{itemId,qty:delta,undo:!!options.undo});
      it.quantity=Number(res.quantity);
      if(state.view==='inventory')renderInventory();
      if(state.view==='home')SP.renderHome?.();
      if(!options.silent){
        const acts=[];
        if(delta>0&&typeof isPerishable==='function'&&isPerishable(it))acts.push({label:'Use-by',onClick:()=>openUseByModal(it,before)});
        acts.push({label:'Undo',onClick:()=>SP.adjust(itemId,-delta,{silent:true,undo:true})});
        toast(`${it.itemName}: ${fmtQty(it.quantity)} ${it.unit}`,acts);
      }
      return {quantity:it.quantity,before};
    });
    SP.busyItems.set(itemId,job);
    try{return await job;}finally{if(SP.busyItems.get(itemId)===job)SP.busyItems.delete(itemId);}
  };
  SP.ensure=()=>{
    if(!state.data)return;
    for(const k of ['leftovers','wasteLog','auditHistory','aliases','mealPlan','recipeIngredients'])state.data[k]=state.data[k]||[];
  };
  SP.mount=()=>{
    const nav=document.querySelector('.tabs');if(!nav||SP.el('view-home'))return;
    const tab=document.createElement('button');tab.className='tab';tab.dataset.view='home';
    tab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l9-7 9 7v11h-7v-7h-4v7H3z"/></svg> Home';
    nav.prepend(tab);
    const section=document.createElement('section');section.className='view';section.id='view-home';
    section.setAttribute('aria-label','Home dashboard');
    document.getElementById('main').prepend(section);
    SP.bindActions();
    const oldRender=render;render=function(){if(!state.data)return;SP.ensure();oldRender();SP.renderPart('onRender');};
    const oldInventory=renderInventory;renderInventory=function(){oldInventory();SP.renderPart('onInventory');};
    const oldRecipes=renderRecipes;renderRecipes=function(){oldRecipes();SP.renderPart('onRecipes');};
    const oldMealPlan=renderMealPlan;renderMealPlan=function(){oldMealPlan();SP.renderPart('onMealPlan');};
    const oldItemModal=openItemModal;openItemModal=function(...args){oldItemModal(...args);SP.onModalItem.forEach(fn=>fn(...args));};
    const oldRecipeModal=openRecipeModal;openRecipeModal=function(...args){oldRecipeModal(...args);SP.onModalRecipe.forEach(fn=>fn(...args));};
    const originalPost=apiPost;
    apiPost=function(action,payload){
      if(action==='addItem'||(action==='updateItem'&&payload?.fields?.itemName))SP.enrichItemFields?.(action,payload);
      if(action==='addRecipe'||action==='updateRecipe')SP.enrichRecipeFields?.(action,payload);
      return CONFIG.DEMO_MODE ? originalPost(action,payload) : StockedAuth.post(action,payload);
    };
    apiGetAll=function(){return CONFIG.DEMO_MODE?Promise.resolve(structuredClone(DEMO)):StockedAuth.post('getAll',{});};
    stepQty=(id,d)=>SP.adjust(id,d);
    quickAdjust=(id,d,opts)=>SP.adjust(id,d,opts);
    // This uses the same switching/navigation mechanism already present in app.js.
    state.view='home';
    document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.view==='home'));
    document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='view-home'));
  };
  SP.actions.backup=()=>SP.exportData();
  SP.actions.logout=()=>{if(confirm('Lock Stocked and forget the saved key in this browser? This does not revoke other devices or undo requests already sent.'))StockedAuth.clear();};
  SP.actions.refresh=async()=>{await reload();SP.notify('Synced from Google Sheets.');};
  root.StockedPlus=SP;
})(typeof window!=='undefined'?window:globalThis);
