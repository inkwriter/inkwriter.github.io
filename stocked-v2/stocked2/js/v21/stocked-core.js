/* Stocked 2.1 — pure calculations. No DOM, network, or Google Sheet dependencies. */
(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  if (root) root.StockedCore = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const quantity = (v) => Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0;
  const round = (v) => Math.round(Number(v) * 1000) / 1000;
  const dateOnly = (v) => String(v || '').slice(0, 10);
  const todayLocal = (d = new Date()) => {
    const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return x.toISOString().slice(0, 10);
  };
  function plusDays(date, n) {
    const d = new Date(dateOnly(date) + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return todayLocal(d);
  }
  function dateStatus(item, today = todayLocal(), warningDays = 5) {
    const date = dateOnly(typeof item === 'string' ? item : item?.expirationDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'unknown';
    if (date < today) return 'review';
    if (date <= plusDays(today, warningDays)) return 'soon';
    return 'later';
  }
  const inStock = (item, today = todayLocal()) => item && item.status === 'active' &&
    quantity(item.quantity) > 0 && dateStatus(item, today) !== 'review';
  const normalize = (text) => String(text || '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const units = { pcs: 'count', piece: 'count', pieces: 'count', ea: 'count', each: 'count',
    cans: 'can', jars: 'jar', boxes: 'box', bags: 'bag', bottles: 'bottle',
    gallons: 'gal', gallon: 'gal', pounds: 'lb', pound: 'lb', lbs: 'lb',
    ounces: 'oz', ounce: 'oz', cups: 'cup', tablespoons: 'tbsp', tablespoon: 'tbsp',
    teaspoons: 'tsp', teaspoon: 'tsp', sticks: 'stick', pints: 'pint', pint: 'pint',
    quarts: 'qt', quart: 'qt', eggs: 'count', can: 'can', jar: 'jar', bag: 'bag',
    box: 'box', count: 'count', gram: 'g', grams: 'g', kilogram: 'kg', kilograms: 'kg' };
  const normalizedUnit = (u) => units[normalize(u)] || normalize(u) || 'count';
  function defaultConvert(value, from, to) {
    if (normalizedUnit(from) === normalizedUnit(to)) return value;
    const map = { tbsp: 1, tsp: 1 / 3, cup: 16, pint: 32, qt: 64, gal: 256,
      oz: 2, lb: 32, g: 0.07055, kg: 70.55 };
    const a = normalizedUnit(from), b = normalizedUnit(to);
    // Conversions between volume and mass are intentionally NOT guessed.
    const group = (x) => ['tbsp','tsp','cup','pint','qt','gal'].includes(x) ? 'volume' :
      ['oz','lb','g','kg'].includes(x) ? 'mass' : 'other';
    if (group(a) !== 'other' && group(a) === group(b)) {
      const mass = {oz:1,lb:16,g:1 / 28.349523125,kg:1000 / 28.349523125};
      const factors = group(a) === 'mass' ? mass : map;
      return value * factors[a] / factors[b];
    }
    return null;
  }
  function resolve(ing, data) {
    const items = (data.inventory || []).filter(x => x.status === 'active');
    let item = ing.linkedItemId && items.find(x => x.itemId === ing.linkedItemId);
    if (item) return item;
    const name = normalize(ing.ingredientName);
    const exact = items.filter(x => normalize(x.itemName) === name);
    if (exact.length === 1) return exact[0];
    const aliases = (data.aliases || []).filter(a => normalize(a.alias) === name);
    const aliased = [...new Set(aliases.map(a => a.itemId))];
    if (aliased.length === 1) return items.find(x => x.itemId === aliased[0]) || null;
    return null; // never fuzzy-auto-link an ingredient
  }
  function convert(value, from, to, item, opts) {
    if (opts?.convertQty) return opts.convertQty(value, from, to, item);
    return defaultConvert(value, from, to);
  }
  // The availability map counts down as ingredients are allocated across recipes.
  function recipeAnalysis(recipe, data, opts = {}) {
    const original = Math.max(1, quantity(recipe.servings) || 1);
    const servings = Math.max(1, quantity(opts.servings) || original);
    const scale = servings / original;
    const now = opts.today || todayLocal();
    const inventoryBudget = opts.budget || new Map((data.inventory || []).map(i =>
      [i.itemId, inStock(i, now) ? quantity(i.quantity) : 0]));
    const rows = (data.recipeIngredients || []).filter(i => i.recipeId === recipe.recipeId &&
      i.optional !== true && String(i.optional).toUpperCase() !== 'TRUE');
    const details = rows.map(ing => {
      const required = round(quantity(ing.quantity || 1) * scale);
      const item = resolve(ing, data);
      const converted = item ? convert(required, ing.unit, item.unit, item, opts) : null;
      const remaining = item ? quantity(inventoryBudget.get(item.itemId)) : 0;
      const uncertain = !item || converted === null || !Number.isFinite(Number(converted));
      const usable = uncertain ? 0 : Math.min(remaining, Number(converted));
      if (!uncertain) inventoryBudget.set(item.itemId, round(Math.max(0, remaining - usable)));
      const short = uncertain ? required : Math.max(0, round(Number(converted) - usable));
      return {
        ingredientName: ing.ingredientName, linkedItemId: item?.itemId || '', itemName: item?.itemName || '',
        need: required, needUnit: ing.unit || 'count', stockUnit: item?.unit || '',
        stockedNeed: uncertain ? null : round(converted),
        have: round(usable), missing: round(short), missingUnit: uncertain ? ing.unit : item.unit,
        status: uncertain ? 'verify' : short > 0 ? 'missing' : 'ready',
        expiring: !!item && dateStatus(item, now) === 'soon',
        pastDate: !!item && dateStatus(item, now) === 'review',
        storeSection: item?.storeSection || ing.storeSection || 'Other',
        itemCost: quantity(item?.unitCost),
      };
    });
    const ready = details.filter(x=> x.status==='ready').length;
    const missing = details.filter(x=> x.status==='missing').length;
    const verify = details.filter(x=> x.status==='verify').length;
    const soon = details.filter(x=> x.status==='ready' && x.expiring).length;
    return { recipe, servings, ingredients: details, ready, missing, verify, soon,
      percent: details.length ? Math.round(100 * ready / details.length) : 0,
      canCook: details.length > 0 && ready === details.length,
      status: !details.length ? 'no-ingredients' : ready === details.length ? 'ready' : 'shopping',
      score: ready * 4 - missing * 6 - verify * 7 + soon * 2 - (quantity(recipe.prepMinutes)+quantity(recipe.cookMinutes)) / 60 };
  }
  function rankedRecipes(data, opts = {}) {
    return (data.recipes || []).filter(r => r.status === 'active' &&
      (!opts.mealType || String(r.mealType || 'dinner').toLowerCase() === opts.mealType || r.mealType === 'any') &&
      (!opts.maxMinutes || !(quantity(r.prepMinutes)+quantity(r.cookMinutes)) ||
       quantity(r.prepMinutes)+quantity(r.cookMinutes) <= opts.maxMinutes) &&
      (!opts.difficulty || String(r.difficulty || '').toLowerCase() === opts.difficulty))
      .map(r => recipeAnalysis(r,data,opts))
      .sort((a,b) => (b.canCook?1:0)-(a.canCook?1:0) || b.score-a.score ||
        String(a.recipe.recipeName).localeCompare(String(b.recipe.recipeName)));
  }
  function useItUp(data, opts={}) {
    return rankedRecipes(data, opts).filter(r => r.soon > 0)
      .sort((a,b)=>b.soon-a.soon || b.percent-a.percent);
  }
  function planImpact(entries, data, opts = {}) {
    const budget = new Map((data.inventory || []).map(i =>
      [i.itemId, inStock(i, opts.today || todayLocal()) ? quantity(i.quantity) : 0]));
    const used = new Map();
    const shortages = [];
    const steps = [];
    for (const p of entries) {
      const recipe = (data.recipes || []).find(r => r.recipeId === p.recipeId && r.status === 'active');
      if (!recipe) continue;
      const analysis = recipeAnalysis(recipe, data, {...opts, servings:p.servings || recipe.servings, budget});
      for (const ing of analysis.ingredients) {
        if (ing.linkedItemId && ing.have > 0) used.set(ing.linkedItemId, round((used.get(ing.linkedItemId)||0)+ing.have));
        if (ing.status !== 'ready') shortages.push({...ing, recipeName:recipe.recipeName});
      }
      steps.push(analysis);
    }
    return { used:[...used].map(([itemId, amount])=>({itemId,amount})), shortages,
      fullyReady: steps.filter(x=>x.canCook).length, meals:steps.length, steps,
      review:shortages.filter(x=>x.status==='verify').length };
  }
  function planWeek(data, opts={}) {
    const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
    const week = opts.weekOf || todayLocal();
    const existing = opts.picks || {};
    const recent = new Set((data.mealPlan || []).filter(m=>m.weekOf !== week).map(m=>m.recipeId));
    const already = new Set(Object.values(existing).filter(Boolean));
    const entries = [];
    const budget = new Map((data.inventory || []).map(i=>[i.itemId, inStock(i,opts.today || todayLocal())?quantity(i.quantity):0]));
    for(const day of days) {
      // Reserve food for existing breakfast/lunch picks before suggesting dinner.
      // Special markers like "eating out" are not recipes and use no inventory.
      for (const slot of ['Breakfast','Lunch']) {
        const selected=existing[`${day}|${slot}`];
        const chosen=(data.recipes||[]).find(r=>r.recipeId===selected && r.status==='active');
        if(chosen) recipeAnalysis(chosen,data,{...opts,budget});
      }
      const fixed = existing[`${day}|Dinner`];
      if (fixed) {
        const recipe = (data.recipes||[]).find(r=>r.recipeId===fixed);
        if(recipe) recipeAnalysis(recipe,data,{...opts,budget});
        continue;
      }
      const choices = (data.recipes||[]).filter(r=>r.status==='active' &&
        ['dinner','any',''].includes(String(r.mealType || 'dinner').toLowerCase()) &&
        (!opts.maxMinutes || !(quantity(r.prepMinutes)+quantity(r.cookMinutes)) ||
          quantity(r.prepMinutes)+quantity(r.cookMinutes)<=opts.maxMinutes))
        .map(r=>recipeAnalysis(r,data,{...opts,budget:new Map(budget)}))
        .sort((a,b)=> (a.recipe.recipeId===b.recipe.recipeId?0:
           (already.has(a.recipe.recipeId)?1:0)-(already.has(b.recipe.recipeId)?1:0)) ||
           (recent.has(a.recipe.recipeId)?1:0)-(recent.has(b.recipe.recipeId)?1:0) ||
           b.score-a.score || a.recipe.recipeName.localeCompare(b.recipe.recipeName));
      if(!choices.length) break;
      const chosen=choices[0].recipe;
      already.add(chosen.recipeId);
      recipeAnalysis(chosen,data,{...opts,budget});
      entries.push({day,mealSlot:'Dinner',recipeId:chosen.recipeId});
    }
    return entries;
  }
  function parseQuickAdd(s) {
    return String(s||'').replace(/,?\s+and\s+(?=\d+(?:\.\d+)?\s)/gi,', ')
      .split(/\n|,/).map(x=>x.trim()).filter(Boolean).map(segment=>{
        const m=segment.match(/^(\d+(?:\.\d+)?)\s+(?:(cans?|jars?|boxes?|bags?|bottles?|gallons?|gal|lbs?|pounds?|ounces?|oz|pints?|quarts?|cups?|packs?|count)(?:\s+of\s+|\s+))?(.+)$/i);
        if (!m) return {name: segment, qty:1, unit:'count', valid:!!segment};
        const raw=m[2] || 'count';
        return {name:m[3].trim(), qty:Number(m[1]), unit:normalizedUnit(raw), valid:!!m[3].trim()};
      }).filter(i=>i.valid && i.qty > 0);
  }
  function wasteSummary(rows) {
    const log=(rows||[]).filter(r=>r.status!=='archived');
    const byReason={};let total=0;
    log.forEach(r=>{const cost=quantity(r.estimatedCost); total+=cost;
      const key=String(r.reason||'Other'); byReason[key]=round((byReason[key]||0)+cost);});
    return {count:log.length,totalCost:round(total),byReason};
  }
  return {round,quantity,normalize,normalizedUnit,plusDays,todayLocal,dateStatus,inStock,
    recipeAnalysis,rankedRecipes,useItUp,planWeek,planImpact,parseQuickAdd,wasteSummary,defaultConvert};
});
