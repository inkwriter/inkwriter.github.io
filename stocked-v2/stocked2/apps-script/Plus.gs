/** Stocked 2.1 — incremental Google Sheets extension.
 * Add this as a SEPARATE Apps Script file, alongside the patched Code.gs.
 * Only actions enumerated here are supported. Uses Code.gs's existing document lock.
 */
function plusPublicSettings() {
  const settings = readSettings(), out = {};
  // Allowlist protects both the key and future private Settings entries.
  ['expiring_soon_days','store_sections','schema_version'].forEach(function(key) {
    if (Object.prototype.hasOwnProperty.call(settings,key)) out[key] = settings[key];
  });
  return out;
}

function plusGetAll() {
  const inv = readTab('Inventory');
  return {
    inventory:inv, locations:readTab('Locations'), categories:readTab('Categories'),
    recipes:readTab('Recipes'), recipeIngredients:readTab('RecipeIngredients'),
    shoppingList:readTab('ShoppingList'), mealPlan:readTab('MealPlan'),
    aliases:readTab('Aliases'), usage:usageCounts(inv),
    leftovers:readTab('Leftovers'), wasteLog:readTab('WasteLog'),
    auditHistory:readTab('InventoryAudits'), settings:plusPublicSettings()
  };
}
function plusNum(value, fallback) {
  const n=Number(value);
  if (!isFinite(n) || n < 0) return fallback;
  return Math.round(n*1000)/1000;
}
function plusText(value, max) { return String(value==null?'':value).trim().slice(0,max||250); }
function plusDate(value) {
  const s=plusText(value,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function plusRequiredDate(value) { return plusDate(value) || todayStr(); }
function plusRow(table, id) {
  const row = findRow(table,1,id);
  return row > 0 ? row : -1;
}
function plusDispatch(action, p) {
  p=p||{};
  if(action==='getAll') return {ok:true, ...plusGetAll()};
  if(action==='addLeftover') {
    const name=plusText(p.name,120), portions=plusNum(p.portions,-1);
    if(!name || portions<=0) return {error:'A name and positive portion count are required'};
    const leftover = { leftoverId:nextId('next_leftover_id','LO',4), name,
      recipeId:plusText(p.recipeId,40), portions, cookedOn:plusRequiredDate(p.cookedOn),
      bestBy:plusDate(p.bestBy), location:plusText(p.location || 'Fridge',60),
      notes:plusText(p.notes,400), status:'active' };
    sheet('Leftovers').appendRow(objToRow('Leftovers',leftover));
    log('add_leftover',leftover.leftoverId,'',name);
    return {ok:true,leftover};
  }
  if(action==='updateLeftover') {
    const row=plusRow('Leftovers',p.leftoverId);
    if(row<0) return {error:'Leftover not found'};
    const inFields=p.fields||{}, fields={};
    if('name' in inFields) fields.name=plusText(inFields.name,120);
    if('portions' in inFields) fields.portions=plusNum(inFields.portions,-1);
    if('location' in inFields) fields.location=plusText(inFields.location,60);
    if('bestBy' in inFields) fields.bestBy=plusDate(inFields.bestBy);
    if('status' in inFields && ['active','eaten','discarded'].indexOf(inFields.status)>=0) fields.status=inFields.status;
    if(fields.portions<0 || fields.name==='') return {error:'Invalid leftover update'};
    updateFields('Leftovers',row,fields);
    log('update_leftover',p.leftoverId,'',JSON.stringify(fields));
    return {ok:true};
  }
  if(action==='logWaste') {
    const reason=plusText(p.reason,80), qty=plusNum(p.quantity,-1);
    if(!reason || qty<=0) return {error:'Reason and positive amount are required'};
    if(!p.itemId) return {error:'Choose an inventory item to discard'};
    const row=plusRow('Inventory',p.itemId);
    if(row<0) return {error:'Inventory item not found'};
    const sh=sheet('Inventory');
    const cur=plusNum(sh.getRange(row,5).getValue(),0);
    if(qty>cur+1e-9) return {error:'Quantity changed or exceeds current stock. Refresh first.'};
    const inv=readTab('Inventory').filter(i=>i.itemId===p.itemId)[0];
    const itemCost=plusNum(inv.unitCost,0);
    const cost=Math.round(qty*itemCost*100)/100;
    const entry={wasteId:nextId('next_waste_id','WA',4),date:todayStr(),
      itemId:inv.itemId, itemName:inv.itemName,quantity:qty,unit:inv.unit,
      reason,estimatedCost:cost,notes:plusText(p.notes,400),status:'active'};
    updateFields('Inventory',row,{quantity:Math.max(0,Math.round((cur-qty)*1000)/1000),lastUpdated:todayStr()});
    sheet('WasteLog').appendRow(objToRow('WasteLog',entry));
    log('waste',p.itemId,'qty='+cur,'qty='+(cur-qty)+'; reason='+reason);
    return {ok:true,quantity:Math.max(0,Math.round((cur-qty)*1000)/1000),entry};
  }
  if(action==='discardLeftover') {
    const row=plusRow('Leftovers',p.leftoverId);
    if(row<0) return {error:'Leftover not found'};
    const leftover=readTab('Leftovers').filter(x=>x.leftoverId===p.leftoverId)[0];
    if(!leftover || leftover.status!=='active') return {error:'Leftover already eaten or discarded'};
    const entry={wasteId:nextId('next_waste_id','WA',4),date:todayStr(),
      itemId:'',itemName:leftover.name,quantity:plusNum(leftover.portions,0),unit:'portions',
      reason:'Leftovers discarded',estimatedCost:0,
      notes:'From leftover '+leftover.leftoverId,status:'active'};
    updateFields('Leftovers',row,{status:'discarded'});
    sheet('WasteLog').appendRow(objToRow('WasteLog',entry));
    log('discard_leftover',leftover.leftoverId,'active','discarded');
    return {ok:true,entry};
  }
  if(action==='saveAudit') {
    const entries=Array.isArray(p.entries)?p.entries:[];
    if(!entries.length || entries.length>250) return {error:'Audit must contain between 1 and 250 items'};
    const seen={};
    const updates=[];
    // VALIDATE ALL rows before ANY writes, so conflicts cannot partially apply.
    for(let i=0;i<entries.length;i++) {
      const entry=entries[i];
      const id=plusText(entry.itemId,50), row=plusRow('Inventory',id);
      const expected=plusNum(entry.expectedQty,-1), counted=plusNum(entry.countedQty,-1);
      if(seen[id] || row<0 || expected<0 || counted<0) return {error:'Invalid or duplicate audit row'};
      seen[id]=true;
      const current=plusNum(sheet('Inventory').getRange(row,5).getValue(),0);
      if(Math.abs(current-expected)>0.0001)
        return {error:'Inventory changed on another device. Reload the audit and recount before saving.'};
      updates.push({id,row,expected,counted});
    }
    const auditId=nextId('next_audit_id','AU',4), date=todayStr();
    const batch=[];
    updates.forEach(x=>{
      if(x.expected!==x.counted) updateFields('Inventory',x.row,{quantity:x.counted,lastUpdated:date});
      batch.push(objToRow('InventoryAudits',{auditId,date,itemId:x.id,expectedQty:x.expected,
        countedQty:x.counted,difference:Math.round((x.counted-x.expected)*1000)/1000}));
    });
    if(batch.length) {
      const sh=sheet('InventoryAudits'), start=sh.getLastRow()+1;
      if(sh.getMaxRows()<start+batch.length-1) sh.insertRowsAfter(sh.getMaxRows(),start+batch.length-1-sh.getMaxRows());
      sh.getRange(start,1,batch.length,batch[0].length).setValues(batch);
    }
    log('inventory_audit',auditId,'',updates.length+' verified');
    return {ok:true,auditId,verified:updates.length,adjusted:updates.filter(x=>x.expected!==x.counted).length};
  }
  return {error:'Unknown action',code:'UNKNOWN_ACTION'};
}
