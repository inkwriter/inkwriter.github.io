/* Stocked 2.1 — home, cook tonight, recipe scaling, quick add, leftovers. */
(function(){
  'use strict';
  const SP=StockedPlus,C=StockedCore,E=SP.html;
  const d=()=>SP.data();
  const opt=()=>({today:SP.today(),convertQty:(qty,from,to,it)=>typeof convertQty==='function'?convertQty(qty,from,to,it):C.defaultConvert(qty,from,to)});
  const active=()=>SP.knownItems();
  const money=n=>'$'+Number(n||0).toFixed(2);
  const count=n=>C.round(n||0);
  const day=()=>new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  const button=(act,label,cls='btn btn-ghost',attr='')=>`<button class="${cls}" data-sp="${act}" ${attr}>${label}</button>`;
  const recipeChip=(a)=> a.canCook?'<span class="sp-pill-ready">Ready to make</span>':
    `<span class="sp-pill-needed">${a.missing+a.verify} to check / buy</span>`;
  const card=(a)=>`<article class="sp-recipe-card"><div><h4>${E(a.recipe.recipeName)}</h4>
    <p>${E(a.recipe.description||a.recipe.mealType||'Recipe')}</p>
    <small>${a.percent}% ingredients available${a.soon?' · '+a.soon+' to use soon':''}</small></div>
    <div class="sp-card-right">${recipeChip(a)}${button('recipe-scale','Cook / scale','btn btn-ghost btn-sm',`data-id="${E(a.recipe.recipeId)}"`)}</div></article>`;
  const warnings=()=>{
    const expired=active().filter(i=>Number(i.quantity)>0&&C.dateStatus(i,SP.today())==='review');
    const soon=active().filter(i=>Number(i.quantity)>0&&C.dateStatus(i,SP.today())==='soon');
    return {expired,soon};
  };
  SP.renderHome=()=>{
    if(state.view!=='home'||!d())return;
    const {expired,soon}=warnings();
    const low=active().filter(i=>Number(i.minQuantity)>0&&Math.ceil(Number(i.quantity||0)-1e-9)<Number(i.minQuantity));
    const leftovers=(d().leftovers||[]).filter(l=>l.status==='active');
    const waste=C.wasteSummary(d().wasteLog);
    const rankings=C.rankedRecipes(d(),{...opt(),mealType:SP.filters.mealType,
      maxMinutes:Number(SP.filters.maxMinutes)||0,difficulty:SP.filters.difficulty});
    const useFirst=C.useItUp(d(),{...opt(),mealType:'dinner'});
    const form=`<div class="sp-quick-add"><label for="spQuickText">Quickly add groceries</label><div class="sp-inline"><input class="input" id="spQuickText" placeholder="2 cans of soup, 1 gallon of milk, and 12 eggs">${button('quick-review','Review items','btn btn-primary')}</div><small>Nothing is saved until you review the matches.</small></div>`;
    SP.el('view-home').innerHTML=`
      <div class="sp-hero"><div><div class="sp-eyebrow">YOUR KITCHEN · STOCKED 2.1</div><h2>Make dinner easier.</h2><p>${E(day())} · Your food, recipes, and shopping together.</p></div>
        <div class="sp-hero-tools">${button('refresh','Sync','btn btn-ghost btn-sm')}${button('backup','Backup','btn btn-ghost btn-sm')}${!CONFIG.DEMO_MODE?button('logout','Lock & forget key','btn btn-ghost btn-sm'):''}</div></div>
      ${form}
      <div class="sp-stat-grid">
        <div class="sp-stat"><strong>${active().length}</strong><span>items tracked</span></div>
        <div class="sp-stat"><strong>${low.length}</strong><span>need restocking</span></div>
        <div class="sp-stat"><strong>${soon.length}</strong><span>dates coming up</span></div>
        <div class="sp-stat"><strong>${leftovers.length}</strong><span>leftovers</span></div>
      </div>
      <div class="sp-grid-2">
        <section class="sp-panel"><div class="sp-panel-title"><h3>Check these dates</h3><button class="btn btn-ghost btn-sm" data-sp="dates-open">View all dates</button></div>
          ${!expired.length&&!soon.length?'<p class="sp-muted">No date reminders right now.</p>':''}
          ${expired.slice(0,8).map(i=>`<div class="sp-mini-line"><span><b>${E(i.itemName)}</b><small>${E(i.expirationDate)} · Past ${E(i.dateKind||'marked')} date — review</small></span>${button('home-item','Review','btn btn-ghost btn-sm',`data-id="${E(i.itemId)}"`)}</div>`).join('')}
          ${soon.slice(0,8).map(i=>`<div class="sp-mini-line"><span><b>${E(i.itemName)}</b><small>${E(i.expirationDate)} · Coming up</small></span>${button('home-item','View','btn btn-ghost btn-sm',`data-id="${E(i.itemId)}"`)}</div>`).join('')}
          <p class="sp-micro">Past printed dates are flagged for review, not automatically declared unsafe or recommended to eat. Follow food-specific guidance.</p>
        </section>
        <section class="sp-panel"><div class="sp-panel-title"><h3>Low-stock items</h3><small>Based on your thresholds</small></div>
          ${low.length?low.slice(0,9).map(i=>`<div class="sp-mini-line"><span><b>${E(i.itemName)}</b><small>Have ${E(count(i.quantity))} · minimum ${E(i.minQuantity)}</small></span></div>`).join(''):'<p class="sp-muted">Everything is above your chosen minimums.</p>'}
          ${low.length?button('home-staples','Add missing staples to list','btn btn-primary'):''}</section>
      </div>
      <section class="sp-panel"><div class="sp-panel-title"><h3>What can I cook tonight?</h3><small>Exact links and saved aliases only</small></div>
        <div class="sp-filter-row"><label>Meal <select class="input" data-sp-change="cook-filter" data-kind="mealType">${[['dinner','Dinner'],['breakfast','Breakfast'],['lunch','Lunch'],['','Any meal']].map(([v,l])=>`<option value="${v}" ${SP.filters.mealType===v?'selected':''}>${l}</option>`).join('')}</select></label>
          <label>Max time <select class="input" data-sp-change="cook-filter" data-kind="maxMinutes">${[[0,'Any'],[15,'15 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'60 minutes']].map(([v,l])=>`<option value="${v}" ${Number(SP.filters.maxMinutes)===v?'selected':''}>${l}</option>`).join('')}</select></label>
          <label>Difficulty <select class="input" data-sp-change="cook-filter" data-kind="difficulty">${[['','Any'],['easy','Easy'],['medium','Medium'],['hard','Hard']].map(([v,l])=>`<option value="${v}" ${SP.filters.difficulty===v?'selected':''}>${l}</option>`).join('')}</select></label></div>
        <div class="sp-recipe-list">${rankings.length?rankings.slice(0,8).map(card).join(''):'<p class="sp-muted">No recipes match those filters. Try widening them.</p>'}</div></section>
      <section class="sp-panel"><div class="sp-panel-title"><h3>Use It Up!</h3><small>Meals that use ingredients with dates coming up</small></div>
        <div class="sp-recipe-list">${useFirst.length?useFirst.slice(0,4).map(card).join(''):'<p class="sp-muted">Nothing urgently needs using — or no matching linked recipes yet.</p>'}</div></section>
      <div class="sp-grid-2"><section class="sp-panel"><div class="sp-panel-title"><h3>Leftovers</h3>${button('leftover-new','+ Add','btn btn-primary btn-sm')}</div>
        ${leftovers.length?leftovers.slice(0,8).map(l=>`<div class="sp-mini-line"><span><b>${E(l.name)}</b><small>${E(l.portions)} portions · ${E(l.location)}${l.bestBy?' · '+E(l.bestBy):''}</small></span>${button('leftover-manage','Manage','btn btn-ghost btn-sm',`data-id="${E(l.leftoverId)}"`)}</div>`).join(''):'<p class="sp-muted">Nothing logged yet.</p>'}</section>
        <section class="sp-panel"><div class="sp-panel-title"><h3>Food waste</h3><small>${E(waste.count)} recorded entries</small></div>
          <div class="sp-waste-stat">${money(waste.totalCost)}</div><p class="sp-muted">Estimated value recorded. Add unit prices to inventory for useful totals.</p>
          ${Object.entries(waste.byReason).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,amount])=>`<div class="sp-mini-line"><span>${E(name)}</span><span>${money(amount)}</span></div>`).join('')}
          ${button('home-inventory','Review inventory','btn btn-ghost btn-sm')}</section></div>`;
  };
  SP.onRender.push(()=>SP.renderHome());
  SP.actions['home-item']=b=>openItemModal(b.dataset.id);
  SP.actions['home-inventory']=()=>switchView('inventory');
  SP.actions['home-staples']=()=>addLowStockToList();
  SP.actions['cook-filter']=sel=>{SP.filters[sel.dataset.kind]=sel.dataset.kind==='maxMinutes'?Number(sel.value):sel.value;SP.renderHome();};

  // Detailed scaled recipe view; never modifies the saved base recipe.
  SP.openScaled=(id,servings)=>{
    const recipe=(d().recipes||[]).find(r=>r.recipeId===id);if(!recipe)return;
    const scaleServings=Number(servings)||Number(recipe.servings)||4;
    const a=C.recipeAnalysis(recipe,d(),{...opt(),servings:scaleServings});
    openModal('Cook: '+recipe.recipeName,`
      <p class="view-hint">Scale this recipe without changing its saved ingredients. Unknown matches or conversions stay marked for review.</p>
      <div class="sp-inline"><label for="spScaleServ">Servings</label><input type="number" class="input" min="1" max="100" id="spScaleServ" value="${E(scaleServings)}" data-recipe="${E(id)}" data-sp-change="scale-change"></div>
      <div class="sp-recipe-ingredients">${a.ingredients.map(x=>`<div class="sp-mini-line"><span><b>${E(x.ingredientName)}</b><small>${E(count(x.need))} ${E(x.needUnit)}${x.pastDate?' · Past date, review!':''}</small></span>
        <span class="sp-status ${x.status==='ready'?'sp-good':x.status==='verify'?'sp-warn':'sp-bad'}">${x.status==='ready'?'Have it':x.status==='verify'?'Verify match / unit':'Need '+E(count(x.missing))+' '+E(x.missingUnit)}</span></div>`).join('')}</div>
      <p class="sp-micro">${E(a.percent)}% ingredients ready · ${E(a.missing)} missing · ${E(a.verify)} require verification. Optional ingredients are excluded.</p>
      <div class="form-actions">${button('scale-list','Add confirmed missing to list','btn btn-primary',`data-id="${E(id)}" data-servings="${E(scaleServings)}"`)}</div>`);
  };
  SP.actions['recipe-scale']=b=>SP.openScaled(b.dataset.id);
  SP.actions['scale-change']=sel=>SP.openScaled(sel.dataset.recipe,sel.value);
  SP.actions['scale-list']=async b=>{
    const recipe=(d().recipes||[]).find(r=>r.recipeId===b.dataset.id);if(!recipe)return;
    const a=C.recipeAnalysis(recipe,d(),{...opt(),servings:Number(b.dataset.servings)});
    const missing=a.ingredients.filter(x=>x.status==='missing'&&x.linkedItemId&&x.missing>0);
    if(a.verify)SP.notify(`${a.verify} unmatched ingredient(s) need manual verification. Only linked, confirmed items will be added.`);
    if(!missing.length){SP.notify('Nothing confirmed is missing.');return;}
    const lines=missing.map(x=>({itemName:x.itemName,linkedItemId:x.linkedItemId,
      quantityToBuy:C.round(x.missing),unit:x.missingUnit,category:'',storeSection:x.storeSection,
      whatFor:recipe.recipeName+' ('+a.servings+' servings)',sourceType:'recipe',notes:'Scaled recipe'}));
    await apiPost('addLines',{lines});closeModal();await reload();switchView('shopping');
    SP.notify(`${lines.length} confirmed missing ingredient(s) added.`);
  };

  // Recipe metadata, saved in Recipes columns without replacing the recipe editor.
  SP.onModalRecipe.push((id)=>{
    const r=(d()?.recipes||[]).find(x=>x.recipeId===id);
    const grid=SP.el('rTags')?.closest('.form-grid');if(!grid||SP.el('spPrep'))return;
    grid.insertAdjacentHTML('beforeend',`
      <div class="form-field"><label>Prep minutes</label><input id="spPrep" type="number" class="input" min="0" step="1" value="${E(r?.prepMinutes??'')}"></div>
      <div class="form-field"><label>Cook minutes</label><input id="spCook" type="number" class="input" min="0" step="1" value="${E(r?.cookMinutes??'')}"></div>
      <div class="form-field"><label>Difficulty</label><select id="spDifficulty" class="input">${[['','Not specified'],['easy','Easy'],['medium','Medium'],['hard','Hard']].map(([v,n])=>`<option value="${v}" ${String(r?.difficulty||'')===v?'selected':''}>${n}</option>`).join('')}</select></div>
      ${r?`<div class="form-field">${button('recipe-scale','View / scale recipe','btn btn-ghost',`data-id="${E(r.recipeId)}"`)}</div>`:''}`);
  });
  SP.enrichRecipeFields=(_action,p)=>{
    if(!SP.el('spPrep'))return;
    p.recipe.prepMinutes=SP.el('spPrep').value===''?'':Math.max(0,Number(SP.el('spPrep').value));
    p.recipe.cookMinutes=SP.el('spCook').value===''?'':Math.max(0,Number(SP.el('spCook').value));
    p.recipe.difficulty=SP.el('spDifficulty').value;
  };
  SP.onRecipes.push(()=>{
    const grid=SP.el('recipeGrid');if(!grid)return;
    let filters=SP.el('spRecipeFilters');
    if(!filters){
      filters=document.createElement('div');filters.id='spRecipeFilters';filters.className='sp-filter-row sp-library-filters';
      grid.before(filters);
    }
    filters.innerHTML=`<label>Max prep + cook <select class="input" data-sp-change="library-filter" data-kind="recipeTime">${[[0,'Any'],[15,'15 min'],[30,'30 min'],[45,'45 min'],[60,'60 min']].map(([v,l])=>`<option value="${v}" ${SP.filters.recipeTime===v?'selected':''}>${l}</option>`).join('')}</select></label>
      <label>Difficulty <select class="input" data-sp-change="library-filter" data-kind="recipeDifficulty">${[['','Any'],['easy','Easy'],['medium','Medium'],['hard','Hard']].map(([v,l])=>`<option value="${v}" ${SP.filters.recipeDifficulty===v?'selected':''}>${l}</option>`).join('')}</select></label>`;
    grid.querySelectorAll('[data-recipe-id]').forEach(card=>{
      const id=card.dataset.recipeId,r=(d().recipes||[]).find(r=>r.recipeId===id);if(!r)return;
      const mins=Number(r.prepMinutes||0)+Number(r.cookMinutes||0);
      card.hidden=!!((SP.filters.recipeTime&&mins&&mins>SP.filters.recipeTime)||
        (SP.filters.recipeDifficulty&&String(r.difficulty||'')!==SP.filters.recipeDifficulty));
      const actions=card.querySelector('.recipe-actions');
      if(actions&&!actions.querySelector('[data-sp="recipe-scale"]')){
        actions.insertAdjacentHTML('beforeend',button('recipe-scale','Scale','btn btn-ghost btn-sm',`data-id="${E(id)}"`));
      }
    });
  });
  SP.actions['library-filter']=sel=>{
    SP.filters[sel.dataset.kind]=sel.dataset.kind==='recipeTime'?Number(sel.value):sel.value;
    renderRecipes();
  };

  // The quick add form has a review step and never silently uses fuzzy matches.
  SP.actions['quick-review']=()=>{
    const parsed=C.parseQuickAdd(SP.el('spQuickText')?.value);
    if(!parsed.length)throw Error('Try: 2 cans of tomato soup, 1 gallon of milk, and 12 eggs');
    const options=active().slice().sort((a,b)=>a.itemName.localeCompare(b.itemName));
    openModal('Review quick additions',`
      <p class="view-hint">Check each amount and link. Only exact/confirmed aliases are suggested; everything else defaults to a new item.</p>
      <div id="spQuickRows">${parsed.map((x,i)=>{
        const found=typeof resolveName==='function'?resolveName(x.name)?.item:null;
        return `<div class="sp-quick-row" data-quick-row="${i}">
          <input class="input" aria-label="Item name" data-field="name" value="${E(x.name)}">
          <input class="input" type="number" min="0.001" step="any" aria-label="Quantity" data-field="qty" value="${E(x.qty)}">
          <input class="input" aria-label="Unit" data-field="unit" value="${E(x.unit)}">
          <select class="input" aria-label="Link to item" data-field="id"><option value="">Create new inventory item</option>
            ${options.map(it=>`<option value="${E(it.itemId)}" ${found?.itemId===it.itemId?'selected':''}>${E(it.itemName)} · ${E(it.unit)}</option>`).join('')}</select></div>`;
      }).join('')}</div><p class="sp-micro">New items start in Pantry. You can edit their category and location afterward.</p>
      <div class="form-actions">${button('quick-save','Save these items','btn btn-primary')}</div>`);
  };
  SP.actions['quick-save']=async()=>{
    const rows=[...document.querySelectorAll('[data-quick-row]')].map(row=>({
      name:row.querySelector('[data-field="name"]').value.trim(),
      qty:Number(row.querySelector('[data-field="qty"]').value),
      unit:row.querySelector('[data-field="unit"]').value.trim()||'count',
      id:row.querySelector('[data-field="id"]').value
    }));
    if(rows.some(x=>!x.name||!Number.isFinite(x.qty)||x.qty<=0))throw Error('Check item names and positive quantities.');
    for(const x of rows){if(!x.id)continue;const it=active().find(i=>i.itemId===x.id);if(!it)throw Error('Missing selected item');
      const q=typeof convertQty==='function'?convertQty(x.qty,x.unit,it.unit,it):C.defaultConvert(x.qty,x.unit,it.unit);
      if(q===null||!Number.isFinite(Number(q)))throw Error(`Cannot convert ${x.unit} to ${it.unit} for ${it.itemName}. Change the unit or create a separate item.`);
      x.converted=q;
    }
    let saved=0;
    try {for(const x of rows){
      if(x.id)await apiPost('quickAdd',{itemId:x.id,qty:x.converted});
      else await apiPost('addItem',{itemName:x.name,quantity:x.qty,unit:x.unit,location:'Pantry',
        defaultLocation:'Pantry',category:'Dry Goods',storeSection:'Other',staple:false,minQuantity:'',
        openedDate:'',frozenOn:'',thawedOn:'',unitCost:'',dateKind:'date',expirationDate:'',notes:''});
      saved++;
    }}catch(e){await reload();throw Error(`${saved} of ${rows.length} saved. ${e.message}. Review before retrying to avoid duplicates.`);}
    closeModal();await reload();SP.notify(`${saved} inventory additions saved.`);
  };

  SP.actions['leftover-new']=()=>{
    const opts=(d().recipes||[]).filter(r=>r.status==='active').map(r=>`<option value="${E(r.recipeId)}">${E(r.recipeName)}</option>`).join('');
    openModal('Save leftovers',`<p class="view-hint">Record portions and storage. Enter a date yourself; Stocked does not invent safe storage periods.</p>
      <div class="form-grid"><div class="form-field full"><label>Name</label><input class="input" id="spLeftName" maxlength="120" required placeholder="Chicken Alfredo"></div>
      <div class="form-field"><label>Recipe (optional)</label><select id="spLeftRecipe" class="input"><option value="">Not linked</option>${opts}</select></div>
      <div class="form-field"><label>Portions</label><input class="input" id="spLeftQty" type="number" min="0.25" step="any" value="2"></div>
      <div class="form-field"><label>Cooked on</label><input class="input" id="spLeftCooked" type="date" value="${SP.today()}"></div>
      <div class="form-field"><label>Review by (optional)</label><input class="input" id="spLeftDate" type="date"></div>
      <div class="form-field"><label>Storage</label><select class="input" id="spLeftLoc"><option>Fridge</option><option>Freezer</option></select></div>
      <div class="form-field full"><label>Notes</label><input id="spLeftNotes" class="input" maxlength="400"></div></div>
      <div class="form-actions">${button('leftover-save','Save leftovers','btn btn-primary')}</div>`);
  };
  SP.actions['leftover-save']=async()=>{
    const name=SP.el('spLeftName').value.trim(),portions=Number(SP.el('spLeftQty').value);
    if(!name||!Number.isFinite(portions)||portions<=0)throw Error('Enter a name and positive number of portions.');
    await SP.post('addLeftover',{name,portions,recipeId:SP.el('spLeftRecipe').value,
      cookedOn:SP.el('spLeftCooked').value,bestBy:SP.el('spLeftDate').value,
      location:SP.el('spLeftLoc').value,notes:SP.el('spLeftNotes').value});
    closeModal();await reload();SP.notify('Leftovers saved.');
  };
  SP.actions['leftover-manage']=b=>{
    const l=(d().leftovers||[]).find(x=>x.leftoverId===b.dataset.id);if(!l)return;
    openModal(l.name,`<p>${E(l.portions)} portions · ${E(l.location)} · made ${E(l.cookedOn)} ${l.bestBy?'· review by '+E(l.bestBy):''}</p>
      <div class="sp-action-stack">${button('leftover-eaten','Mark eaten','btn btn-primary',`data-id="${E(l.leftoverId)}"`)}
      ${button('leftover-freeze','Move to '+(l.location==='Freezer'?'fridge':'freezer'),'btn btn-ghost',`data-id="${E(l.leftoverId)}"`)}
      ${button('leftover-discard','Record discarded leftovers','btn btn-ghost',`data-id="${E(l.leftoverId)}"`)}</div>`);
  };
  SP.actions['leftover-eaten']=async b=>{
    await SP.post('updateLeftover',{leftoverId:b.dataset.id,fields:{status:'eaten'}});
    closeModal();await reload();SP.notify('Leftovers marked eaten.');
  };
  SP.actions['leftover-freeze']=async b=>{
    const l=(d().leftovers||[]).find(x=>x.leftoverId===b.dataset.id);if(!l)return;
    await SP.post('updateLeftover',{leftoverId:l.leftoverId,fields:{location:l.location==='Freezer'?'Fridge':'Freezer'}});
    closeModal();await reload();SP.notify('Leftover location updated. Review dates before eating.');
  };
  SP.actions['leftover-discard']=async b=>{
    if(!confirm('Record these leftover portions as wasted?'))return;
    await SP.post('discardLeftover',{leftoverId:b.dataset.id});
    closeModal();await reload();SP.notify('Discarded leftovers recorded.');
  };
})();
