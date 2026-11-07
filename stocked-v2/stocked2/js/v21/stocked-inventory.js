/* Stocked 2.1 inventory enhancements: opened, freezer, thresholds, audits, dates, waste. */
(function(){
  'use strict';
  const SP=StockedPlus,C=StockedCore,E=SP.html;
  const active=()=>SP.knownItems();
  const item=id=>active().find(i=>i.itemId===id);
  const fmt=n=>Math.round(Number(n||0)*1000)/1000;
  const pickDate=(s)=>String(s||'').slice(0,10);
  async function updateItem(id,fields,msg){
    await apiPost('updateItem',{itemId:id,fields});
    closeModal();await reload();SP.notify(msg||'Saved.');
  }
  const extraFields=(it)=>`
    <div class="form-field"><label for="spOpenedDate">Opened on (blank = unopened)</label><input type="date" class="input" id="spOpenedDate" value="${E(it?.openedDate||'')}"></div>
    <div class="form-field"><label for="spFrozenOn">Frozen on</label><input type="date" class="input" id="spFrozenOn" value="${E(it?.frozenOn||'')}"></div>
    <div class="form-field"><label for="spThawedOn">Thawed on</label><input type="date" class="input" id="spThawedOn" value="${E(it?.thawedOn||'')}"></div>
    <div class="form-field"><label for="spUnitCost">Estimated $ per inventory unit</label><input type="number" class="input" id="spUnitCost" min="0" step="0.01" value="${E(it?.unitCost??'')}"></div>
    <div class="form-field full"><label for="spDateKind">Type of product date</label><select class="input" id="spDateKind">
      ${[['date','Date / not specified'],['best-by','Best-by (usually quality)'],['use-by','Use-by (follow package guidance)'],['expiration','Expiration']].map(([v,t])=>`<option value="${v}" ${String(it?.dateKind||'date')===v?'selected':''}>${t}</option>`).join('')}
    </select><small>Dates vary by product. Past-date items are shown for review, not recommended for cooking.</small></div>`;
  SP.onModalItem.push((id)=>{
    const target=document.querySelector('#fName');if(!target)return;
    const grid=target.closest('.form-grid');
    if(grid&&!SP.el('spOpenedDate'))grid.insertAdjacentHTML('beforeend',extraFields(item(id)));
  });
  SP.enrichItemFields=(_action,p)=>{
    if(!SP.el('spOpenedDate'))return;
    const f=p.fields||p;
    f.openedDate=SP.el('spOpenedDate').value;
    f.frozenOn=SP.el('spFrozenOn').value;
    f.thawedOn=SP.el('spThawedOn').value;
    f.unitCost=SP.el('spUnitCost').value===''?'':Math.max(0,Number(SP.el('spUnitCost').value));
    f.dateKind=SP.el('spDateKind').value;
  };
  SP.onInventory.push(()=>{
    const actions=SP.el('btnAddItem')?.parentElement;
    if(actions&&!SP.el('spAuditBtn')){
      const b=document.createElement('button');b.id='spAuditBtn';b.className='btn btn-ghost';b.textContent='Audit pantry';b.dataset.sp='audit-open';actions.prepend(b);
    }
    if(actions&&!SP.el('spDatesBtn')){
      const b=document.createElement('button');b.id='spDatesBtn';b.className='btn btn-ghost';b.textContent='Dates & freshness';b.dataset.sp='dates-open';actions.prepend(b);
    }
    document.querySelectorAll('#inventoryGroups .item-row').forEach(row=>{
      const edit=row.querySelector('.item-edit');if(!edit||row.querySelector('[data-sp="item-more"]'))return;
      const id=edit.dataset.itemId, it=item(id);if(!it)return;
      const button=document.createElement('button');button.className='sp-more';button.textContent='Details ·';button.dataset.sp='item-more';button.dataset.id=id;
      row.querySelector('.item-main').append(button);
      const title=row.querySelector('.item-name');
      const dateStatus=C.dateStatus(it,SP.today());
      if(title&&dateStatus==='review'){
        const pill=document.createElement('span');pill.className='pill pill-out';
        pill.textContent=it.dateKind==='best-by'?'Past best-by · review':'Past date · review';title.append(' ',pill);
      }
      if(title&&it.openedDate){const badge=document.createElement('span');badge.className='pill sp-pill';badge.textContent='Opened';title.append(' ',badge);}
      if(title&&/freezer/i.test(it.location||'')){const badge=document.createElement('span');badge.className='pill sp-pill';badge.textContent='Frozen';title.append(' ',badge);}
    });
    // renderInventory from v4.1 already excludes old stock only after our patched expiringSoon.
  });
  SP.actions['item-more']=(btn)=>{
    const it=item(btn.dataset.id);if(!it)return;
    const frozen=/freezer/i.test(it.location||'');
    const date=C.dateStatus(it,SP.today());
    openModal(it.itemName,`
      <div class="sp-meta-list">
        <p><b>Stock:</b> ${E(fmt(it.quantity))} ${E(it.unit)} · <b>Location:</b> ${E(it.location)}</p>
        <p><b>Package:</b> ${it.openedDate?'Opened '+E(it.openedDate):'Unopened / not recorded'}</p>
        <p><b>Stored:</b> ${it.frozenOn?'Frozen on '+E(it.frozenOn):'No freezer date'} ${it.thawedOn?'· thawed on '+E(it.thawedOn):''}</p>
        <p><b>Product date:</b> ${it.expirationDate?E(it.expirationDate)+' · '+E(date):'Not recorded'}.</p>
        <p><b>Restock alert:</b> ${it.minQuantity!==''?E(it.minQuantity):'Not set'} ${E(it.unit)}</p>
      </div><div class="sp-action-stack">
        <button class="btn btn-primary" data-sp="item-toggle-opened" data-id="${E(it.itemId)}">${it.openedDate?'Mark unopened':'Mark opened today'}</button>
        <button class="btn btn-ghost" data-sp="item-toggle-freezer" data-id="${E(it.itemId)}">${frozen?'Move to fridge · record thaw':'Move to freezer'}</button>
        <button class="btn btn-ghost" data-sp="item-waste" data-id="${E(it.itemId)}">Record food waste</button>
        <button class="btn btn-ghost" data-sp="item-edit-full" data-id="${E(it.itemId)}">Edit all item details</button>
      </div><p class="sp-micro">A single inventory row tracks one date and opened status. For separately dated packages, create distinct lots/items.</p>`);
  };
  SP.actions['item-edit-full']=btn=>openItemModal(btn.dataset.id);
  SP.actions['item-toggle-opened']=btn=>{
    const it=item(btn.dataset.id);if(!it)return;
    return updateItem(it.itemId,{openedDate:it.openedDate?'':SP.today()},'Package status updated.');
  };
  SP.actions['item-toggle-freezer']=btn=>{
    const it=item(btn.dataset.id);if(!it)return;
    const frozen=/freezer/i.test(it.location||'');
    const locations=(state.data.locations||[]).map(l=>l.locationName);
    const loc=locations.find(n=>frozen?/fridge|refrigerator/i.test(n):/freezer/i.test(n)) || (frozen?'Fridge':'Freezer');
    return updateItem(it.itemId,frozen?{location:loc,thawedOn:SP.today()}:
      {location:loc,frozenOn:SP.today(),thawedOn:''},
      'Storage location updated. Check food handling guidance before using.');
  };
  SP.actions['item-waste']=btn=>{
    const it=item(btn.dataset.id);if(!it)return;
    openModal('Record food waste',`
      <p>Discarding <b>${E(it.itemName)}</b>. This removes the quantity from inventory and records the reason.</p>
      <div class="form-grid">
        <div class="form-field"><label>Quantity (${E(it.unit)})</label><input class="input" id="spWasteQty" type="number" min="0.001" max="${E(it.quantity)}" step="any" value="1"></div>
        <div class="form-field"><label>Reason</label><select class="input" id="spWasteReason"><option>Spoiled</option><option>Past date</option><option>Prepared too much</option><option>Damaged</option><option>Other</option></select></div>
        <div class="form-field full"><label>Notes (optional)</label><input class="input" id="spWasteNotes" maxlength="400"></div>
      </div><p class="sp-micro">Estimated value uses the per-unit price on this inventory item, if entered.</p>
      <div class="form-actions"><button class="btn btn-primary" data-sp="waste-save" data-id="${E(it.itemId)}">Record waste</button></div>`);
  };
  SP.actions['waste-save']=async btn=>{
    const it=item(btn.dataset.id),q=Number(SP.el('spWasteQty')?.value);
    if(!it||!Number.isFinite(q)||q<=0||q>Number(it.quantity))throw Error('Enter an amount within your current stock.');
    await SP.post('logWaste',{itemId:it.itemId,quantity:q,reason:SP.el('spWasteReason').value,notes:SP.el('spWasteNotes').value});
    closeModal();await reload();SP.notify('Waste recorded and quantity updated.');
  };
  SP.actions['dates-open']=()=>{
    const now=SP.today();
    const groups=[['review','Past marked dates — review'],['soon','Coming up — review soon'],
      ['later','Later dates'],['unknown','No date recorded']];
    const rows=active().filter(x=>Number(x.quantity)>0);
    openModal('Date & freshness dashboard',`
      <p class="view-hint">These are reminders about printed or recorded dates, not food-safety determinations. Follow product-specific storage guidance.</p>
      <div class="sp-impact-grid">${groups.slice(0,3).map(([key,title])=>
        `<div><strong>${rows.filter(i=>C.dateStatus(i,now)===key).length}</strong><span>${E(title)}</span></div>`).join('')}</div>
      <div class="sp-dates-list">${groups.map(([key,title])=>{
        const filtered=rows.filter(i=>C.dateStatus(i,now)===key)
          .sort((a,b)=>String(a.expirationDate||'9999').localeCompare(String(b.expirationDate||'9999')));
        return `<section><h4>${E(title)} (${filtered.length})</h4>${filtered.length?
          filtered.map(it=>`<div class="sp-mini-line"><span><b>${E(it.itemName)}</b><small>${E(it.expirationDate||'Date not recorded')} · ${E(it.dateKind||'date not specified')} · ${E(it.location)}</small></span>
            <button class="btn btn-ghost btn-sm" data-sp="home-item" data-id="${E(it.itemId)}">Edit</button></div>`).join(''):
          '<p class="sp-muted">None recorded.</p>'}</section>`;
      }).join('')}</div>`);
  };
  SP.actions['audit-open']=()=>SP.openAudit('all');
  SP.openAudit=(location='all')=>{
    const locs=[...new Set(active().map(x=>x.location))].sort();
    const items=active().filter(x=>location==='all'||x.location===location).slice(0,250);
    openModal('Inventory audit',`
      <p class="view-hint">Count only the items you check. Unchecked items stay unchanged. Any changes on another device cause a conflict instead of overwriting stock.</p>
      <label for="spAuditLoc">Location</label><select id="spAuditLoc" class="input" data-sp-change="audit-location"><option value="all">All locations (first 250)</option>${locs.map(n=>`<option value="${E(n)}" ${location===n?'selected':''}>${E(n)}</option>`).join('')}</select>
      <div class="sp-audit-list">${items.map(i=>`<div class="sp-audit-row" data-audit-row="${E(i.itemId)}" data-expected="${E(i.quantity)}"><label><input type="checkbox" class="sp-audit-check"> ${E(i.itemName)}<small>Current: ${E(fmt(i.quantity))} ${E(i.unit)}</small></label><input class="input" type="number" min="0" step="any" aria-label="Count ${E(i.itemName)}" value="${E(i.quantity)}"></div>`).join('')}</div>
      <div class="form-actions"><button class="btn btn-primary" data-sp="audit-save">Save checked items</button></div>`);
  };
  SP.actions['audit-location']=select=>SP.openAudit(select.value);
  SP.actions['audit-save']=async()=>{
    const entries=[...document.querySelectorAll('[data-audit-row]')].filter(r=>r.querySelector('input[type="checkbox"]').checked).map(r=>({
      itemId:r.dataset.auditRow,expectedQty:Number(r.dataset.expected),
      countedQty:r.querySelector('input[type="number"]').value.trim()===''?NaN:Number(r.querySelector('input[type="number"]').value)
    }));
    if(!entries.length)throw Error('Check at least one item to verify.');
    if(entries.some(e=>!Number.isFinite(e.countedQty)||e.countedQty<0))throw Error('Counts must be zero or positive.');
    const result=await SP.post('saveAudit',{entries});
    closeModal();await reload();SP.notify(`Audit ${result.auditId} saved: ${result.verified} checked, ${result.adjusted} changed.`);
  };
})();
