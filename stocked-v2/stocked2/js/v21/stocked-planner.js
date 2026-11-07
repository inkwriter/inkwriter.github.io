/* Stocked 2.1 — meal suggestions, move/swap days, preview pantry usage. */
(function(){
  'use strict';
  const SP=StockedPlus,C=StockedCore,E=SP.html;
  const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  let maxTime=0;
  const plannerOptions=()=>({today:SP.today(),convertQty:(qty,from,to,it)=>
    typeof convertQty==='function'?convertQty(qty,from,to,it):C.defaultConvert(qty,from,to)});
  const current=()=>weekPicks(getMealWeekStart());
  const completeEntries=()=>days.flatMap(day=>['Breakfast','Lunch','Dinner'].map(slot=>({
    recipeId:current()[`${day}|${slot}`]||'',day,mealSlot:slot
  })).filter(x=>x.recipeId&&!x.recipeId.startsWith('__')));

  SP.drawPantryImpact=()=>{
    const el=SP.el('spPlanImpact');if(!el)return;
    const impact=C.planImpact(completeEntries(),SP.data(),plannerOptions());
    const usage=impact.used.slice().sort((a,b)=>b.amount-a.amount).slice(0,8).map(u=>{
      const it=SP.data().inventory.find(i=>i.itemId===u.itemId);
      return `<li>${E(it?.itemName||u.itemId)}: ${E(C.round(u.amount))} ${E(it?.unit||'')}</li>`;
    }).join('');
    const missing=impact.shortages.slice(0,8).map(r=>
      `<li><strong>${E(r.ingredientName)}</strong> — ${E(r.recipeName)}: ${
       r.status==='verify'?'verify item or conversion':`need ${E(r.missing)} ${E(r.missingUnit)}`}</li>`).join('');
    el.innerHTML=`<div class="sp-impact-grid">
        <div><strong>${impact.fullyReady}/${impact.meals}</strong><span>recipe meals covered by pantry</span></div>
        <div><strong>${impact.shortages.length}</strong><span>ingredient gaps across the week</span></div>
        <div><strong>${impact.review}</strong><span>unmatched or unknown conversions</span></div>
      </div>
      ${impact.meals?`<div class="sp-impact-columns">
         <details><summary>Ingredients allocated from pantry (${impact.used.length})</summary>
           <ul>${usage||'<li>None allocated</li>'}</ul></details>
         <details ${impact.shortages.length?'open':''}><summary>Missing / check before shopping (${impact.shortages.length})</summary>
           <ul>${missing||'<li>None detected</li>'}${impact.shortages.length>8?`<li>+${impact.shortages.length-8} more</li>`:''}</ul></details>
       </div>`:'<p class="sp-muted">Choose meals to preview pantry use and shortages.</p>'}
      <p class="sp-micro">This is a forecast, not an inventory deduction. An ingredient is allocated once across meals. Unlinked items and unknown unit conversions require manual review. Dates are not a food-safety guarantee.</p>`;
  };

  function swapDinner(fromDay,toDay) {
    if(fromDay===toDay)return;
    const week=getMealWeekStart();
    const picks={...weekPicks(week)};
    const a=`${fromDay}|Dinner`,b=`${toDay}|Dinner`;
    [picks[a],picks[b]]=[picks[b]||'',picks[a]||''];
    state.mealDrafts[week]=picks;
    renderMealPlan();
    SP.notify(`${fromDay} and ${toDay} dinners swapped. Save week when ready.`);
  }

  SP.onMealPlan.push(()=>{
    const grid=SP.el('mealPlanGrid');if(!grid||!SP.data())return;
    let box=SP.el('spPlanTools');
    if(!box){box=document.createElement('section');box.id='spPlanTools';box.className='sp-panel sp-plan-tools';grid.before(box);}
    box.innerHTML=`<div class="sp-panel-title"><h3>Plan smarter, cook what you own</h3><span class="sp-muted">Suggestions only — nothing changes until you save the week.</span></div>
      <div class="sp-inline sp-plan-toolbar">
        <label>Prefer meals under
          <select id="spPlanTime" class="input" data-sp-change="plan-max-time">
            ${[[0,'Any duration'],[15,'15 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'60 minutes']].map(([v,l])=>
              `<option value="${v}" ${maxTime===v?'selected':''}>${l}</option>`).join('')}
          </select>
        </label>
        <button class="btn btn-primary" data-sp="plan-generate">Suggest dinners for empty days</button>
      </div>
      <p class="sp-micro">Drag the day handle to swap dinners on a computer, or use ↑ / ↓ on mobile. Existing breakfasts and lunches stay untouched.</p>
      <div id="spPlanImpact" aria-live="polite"></div>`;
    const rows=grid.querySelectorAll('.meal-plan-row');
    rows.forEach(row=>{
      const dinner=row.querySelector('select[data-slot="Dinner"]');if(!dinner)return;
      const day=dinner.dataset.day;
      const dayBox=row.querySelector('.meal-day');
      if(dayBox){
        dayBox.insertAdjacentHTML('beforeend',`<div class="sp-day-actions">
          <span class="sp-drag" draggable="true" title="Drag to swap dinners" aria-label="Drag ${E(day)} dinner">⠿</span>
          <button type="button" data-sp="meal-swap" data-day="${E(day)}" data-dir="-1" aria-label="Move ${E(day)} dinner to previous day">↑</button>
          <button type="button" data-sp="meal-swap" data-day="${E(day)}" data-dir="1" aria-label="Move ${E(day)} dinner to next day">↓</button>
        </div>`);
        const handle=dayBox.querySelector('.sp-drag');
        handle.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',day);
          e.dataTransfer.effectAllowed='move';});
        row.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='move';});
        row.addEventListener('drop',e=>{e.preventDefault();const from=e.dataTransfer.getData('text/plain');
          if(days.includes(from))swapDinner(from,day);});
      }
      row.querySelectorAll('.meal-recipe').forEach(select=>{
        select.addEventListener('change',()=>SP.drawPantryImpact());
      });
    });
    SP.drawPantryImpact();
  });

  SP.actions['plan-max-time']=select=>{maxTime=Number(select.value);};
  SP.actions['plan-generate']=()=>{
    const week=getMealWeekStart(),existing={...weekPicks(week)};
    const suggestions=C.planWeek(SP.data(),{...plannerOptions(),weekOf:week,picks:existing,maxMinutes:maxTime});
    if(!suggestions.length){SP.notify('No free dinner slots or suitable recipes found.');return;}
    for(const suggestion of suggestions)existing[`${suggestion.day}|Dinner`]=suggestion.recipeId;
    state.mealDrafts[week]=existing;
    renderMealPlan();
    SP.notify(`${suggestions.length} dinner suggestion(s) ready to review. Save week to keep them.`);
  };
  SP.actions['meal-swap']=b=>{
    const from=b.dataset.day,idx=days.indexOf(from),next=idx+Number(b.dataset.dir);
    if(idx<0||next<0||next>=days.length)return;
    swapDinner(from,days[next]);
  };
})();
