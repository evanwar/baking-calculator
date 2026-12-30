(() => {
  'use strict';
  const { estimateMass, scaleRecipe, format } = BakingCalculator;
  const { GOALS, formulate } = BakingExperiments;
  const $ = id => document.getElementById(id);
  const view = $('view');
  const nav = document.querySelector('nav');
  const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const paths = {
    inicio:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
    recetario:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15',
    calculadora:'M5 2h14v20H5ZM8 5h8v4H8ZM9 13h.2m3 0h.2m3 0h.2M9 17h.2m3 0h.2m3 0h.2',
    laboratorio:'M8 2h8m-6 0v7L3 20q0 2 2 2h14q2 0 2-2L14 9V2M7 14h10',
    heart:'M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z',
    arrow:'M3 12h18m-7-7 7 7-7 7', down:'m5 9 7 7 7-7', next:'m9 5 7 7-7 7',
    search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6',
    batches:'M2 7 12 2l10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
    flour:'M8 6 6 2h12l-2 4 4 5 1 11H3l1-11 4-5h8M12 19V9m-3 2 3 3 3-3m-6 4 3 3 3-3',
    dough:'M2 3h20q-2 6-10 6T2 3ZM6 9h12l3 12H3Zm9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    pieces:'M12 17a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm10 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-15-5a5 5 0 1 1 10 0',
    cloud:'M7 20a5 5 0 0 1-1-10 7 7 0 0 1 14-1 6 6 0 0 1-2 11Zm2-7 2 2 5-5'
  };
  const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
  const pages = { inicio:'Inicio', recetario:'Recetario', calculadora:'Calculadora', laboratorio:'Laboratorio',
    ingredientes:'Ingredientes', cocina:'Modo cocina', nueva:'Nueva receta' };
  const modes = { batches:'Tandas', flour:'Harina', dough:'Peso de masa', pieces:'Piezas' };
  const root = location.pathname.replace(/index\.html$/, '');
  const key = 'miga:v2:' + root;
  const db = { active:'panDeCaja', sessions:{}, recent:[], favorites:[], custom:{} };
  const catalog = {...RECIPES};
  const blank = () => ({ mode:'batches', amount:'1', grams:'60', goal:'original', level:1,
    checked:[], step:0, minutes:10, timer:{left:600}, cooking:false });
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify(db));
      $('saveError').hidden = true;
    } catch { $('saveError').hidden = false; }
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved) {
        for (const [id, recipe] of Object.entries(saved.custom || {})) {
          if (/^local\d+$/.test(id) && recipe.sections?.[0].ingredients?.some(i => i.role === 'flour') && recipe.steps?.length) {
            db.custom[id] = catalog[id] = recipe;
          }
        }
        const valid = id => typeof id === 'string' && Object.hasOwn(catalog,id);
        if (valid(saved.active)) db.active = saved.active;
        for (const list of ['recent','favorites']) if (Array.isArray(saved[list])) db[list] = saved[list].filter(valid);
        for (const [id, session] of Object.entries(saved.sessions || {})) {
          if (valid(id) && Object.hasOwn(modes,session.mode) && Array.isArray(session.checked)
            && Object.hasOwn(GOALS,session.goal) && [1,2].includes(session.level)
            && !(id === 'donas' && session.goal === 'crisp') && (!db.custom[id] || session.goal === 'original')) {
            db.sessions[id] = {...blank(), ...session};
          }
        }
      } else {
        const old = JSON.parse(localStorage.getItem('miga:v1:' + root));
        if (old && Object.hasOwn(RECIPES,old.recipeKey) && BakingCalculator.parseBatches(old.batches)) {
          db.active = old.recipeKey;
          const goal = Object.hasOwn(GOALS,old.goal) && !(db.active==='donas' && old.goal==='crisp') ? old.goal : 'original';
          db.sessions[db.active] = {...blank(), amount:String(old.batches), goal, level:old.level===2?2:1,
            checked:Array.isArray(old.checked)?old.checked:[]};
          db.recent = [db.active];
        }
      }
    } catch { /* Invalid JSON or storage disabled. Keep the calculator usable. */ }
  }
  restore();
  const session = () => db.sessions[db.active] ??= blank();
  const base = () => catalog[db.active];
  const name = id => escape(catalog[id].shortName);
  const photo = id => Object.hasOwn(RECIPES,id) || id==='amasado' ? id : 'amasado';
  const picture = id => '<img alt="" src="'+photo(id)+'.jpg">';
  const pressed = value => 'aria-pressed="'+Boolean(value)+'"';
  const favorite = id => `<button class="favorite" aria-label="Favorita · ${name(id)}" data-fav="${id}" ${pressed(db.favorites.includes(id))}>${icon('heart')}</button>`;
  const next = (page,label) => `<button class="primary" data-go="${page}">${label} ${icon('arrow')}</button>`;
  const title = () => '<h1>'+pages[page]+'</h1>';
  const weight = n => format(n)+' g';
  const selector = () => `<button class="selector" data-go="recetario">${picture(db.active)}<strong>${name(db.active)}</strong>${icon('down')}</button>`;
  let page, filter='Todas', query='', draft, preview, wake;
  function calculate(s = session()) {
    const trial = formulate(base(),s.goal,s.level);
    const dough = estimateMass(trial.recipe.sections).dough;
    const factor = Kitchen.factor(s.mode,s.amount,s.grams,trial.after.flour,dough);
    if (factor === null) return null;
    const sections = scaleRecipe(trial.recipe,factor);
    const mass = estimateMass(sections);
    return {trial, factor, sections, mass, count:sections.flatMap(a => a.ingredients).length};
  }
  const batches = f => Number(f.toPrecision(10)) + (f===1?' tanda':' tandas');
  const variant = () => session().goal==='original' ? '' : ' · '+GOALS[session().goal].name;
  function progress(c) {
    const n = session().checked.length;
    return `<progress max="${c.count}" value="${n}" aria-label="Ingredientes listos"></progress><span role="status">${n} de ${c.count} listos</span>`;
  }

  function home() {
    const c = calculate(), s = session();
    const recent = db.recent.filter(id=>id!==db.active).slice(0,3);
    const suggestions = recent.length ? recent : ['conchas','roles','panDeCaja'].filter(id=>id!==db.active).slice(0,2);
    return `<div class="split"><section>
      <p class="eyebrow">${s.cooking || s.checked.length ? 'En preparación' : 'Tu receta'}</p>
      <div class="hero">${picture(db.active)}</div>
      <div class="row"><h1>${name(db.active)}</h1>${favorite(db.active)}</div>
      <p>${batches(c.factor)} · ${weight(c.mass.dough)} de masa${variant()}</p>
      <div class="progress">${progress(c)}</div>
      ${next(s.cooking?'cocina':'ingredientes',s.cooking || s.checked.length?'Continuar preparación':'Ver ingredientes')}
    </section><section><h2>${recent.length?'Recientes':'Para probar'}</h2>
      ${suggestions.map(id=>`<button class="recent" data-recipe="${id}">${picture(id)}${name(id)}${icon('next')}</button>`).join('')}
      <button class="text" data-go="recetario">Ver recetario ${icon('arrow')}</button>
    </section></div>`;
  }

  function gallery() {
    const list = filter==='Recientes'?db.recent:filter==='Favoritas'?db.favorites:Object.keys(catalog);
    const normal = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const matches = list.filter(id=>normal(catalog[id].name+' '+catalog[id].shortName).includes(normal(query.trim())));
    return matches.map(id=>`<article><button class="card" data-recipe="${id}">${picture(id)}${name(id)}</button>${favorite(id)}</article>`).join('')
      + (!matches.length?'<p>Sin recetas en esta selección.</p>':'')
      + '<button class="new" data-go="nueva"><span>＋</span>Nueva receta</button>';
  }
  function library() {
    return `${title()}<label class="search">${icon('search')}<input type="search" id="search" value="${escape(query)}" aria-label="Buscar receta" placeholder="Buscar receta"></label>
    <div class="pills">${['Todas','Favoritas','Recientes'].map(label=>`<button data-filter="${label}" ${pressed(filter===label)}>${label}</button>`).join('')}</div>
    <div id="gallery">${gallery()}</div>`;
  }

  function summary(c) {
    if (!c) return '<p role="alert">Usa cantidades positivas equivalentes a 0.01–100 tandas y piezas enteras.</p>';
    const extras = c.mass.breakdown.filter(a=>a.kind!=='dough');
    const yeast = c.sections.flatMap(a=>a.ingredients).find(i=>i.role==='yeast' && i.alternative);
    const diff = yeast ? yeast.alternative.amount-yeast.amount : 0;
    return `<div class="summary">
      <div class="row">Masa <b>${weight(c.mass.dough)}</b></div>
      ${extras.map(a=>`<div class="row">${a.title}<b>${weight(a.grams)}</b></div>`).join('')}
      <div class="row">Total <b>${weight(c.mass.total)}</b></div></div>
      <small>Peso aproximado antes de cocinar. Para líquidos se usa 1 ml ≈ 1 g.
      ${yeast?'Calculado con levadura seca. Con levadura fresca: '+weight(c.mass.dough+diff)+' de masa y '+weight(c.mass.total+diff)+' en total.':''}</small>`;
  }
  function calculator() {
    const s = session();
    const label = { batches:'Tandas', flour:'Harina de la masa (g)', dough:'Masa sin cobertura ni relleno (g)', pieces:'Piezas' }[s.mode];
    return `${title()}<div class="split"><section>${selector()}
      ${variant()?'<button class="text" data-go="laboratorio">'+GOALS[s.goal].name+'</button>':''}
      <h2>Calcular por</h2><div class="modes">${Object.entries(modes).map(([id,text])=>`<button data-mode="${id}" ${pressed(s.mode===id)}>${icon(id)}${text}</button>`).join('')}</div>
      <div class="stepper"><button data-add="-1" aria-label="Disminuir">−</button>
        <input inputmode="${s.mode==='pieces'?'numeric':'decimal'}" id="amount" value="${escape(s.amount)}" autocomplete="off" aria-label="${label}">
        <button data-add="1" aria-label="Aumentar">+</button>
        <label for="amount">${label}</label></div>
      ${s.mode==='pieces'?`<label class="row">Masa por pieza (g)<input id="grams" inputmode="decimal" value="${escape(s.grams)}"></label>`:''}
      <button class="text" id="reset">Restablecer a 1 tanda</button>
      </section><section><div id="summary" aria-live="polite">${summary(calculate())}</div>
      <button class="primary" id="showList" data-go="ingredientes">Ver ingredientes ${icon('arrow')}</button></section></div>`;
  }
  function commit(changes) {
    const s = session();
    const updated = {...s,...changes};
    const c = calculate(updated);
    if (!c) return null;
    if (s.goal!==updated.goal || s.level!==updated.level || Math.abs(c.factor-calculate().factor)>1e-10) {
      Object.assign(updated,{ checked:[], step:0, cooking:false, timer:{left:s.minutes*60} });
    }
    Object.assign(s,updated);
    persist();
    return c;
  }
  function adjust() {
    const changes = {amount:$('amount').value.trim()};
    if ($('grams')) changes.grams = $('grams').value.trim();
    const c = commit(changes);
    $('summary').innerHTML = summary(c);
    $('showList').disabled = !c;
    $('amount').setAttribute('aria-invalid', String(!c));
  }
  function chooseMode(mode) {
    if (mode===session().mode) return;
    const c = calculate();
    const amount = { batches:c.factor, flour:c.trial.after.flour*c.factor, dough:c.mass.dough, pieces:1 }[mode];
    const changes = {mode,amount:String(Number(amount.toPrecision(13)))};
    if (mode==='pieces') {
      changes.amount = String(Math.max(1,Math.round(c.mass.dough / Number(session().grams.replace(',','.')))));
      changes.grams = String(Number((c.mass.dough / changes.amount).toPrecision(13)));
    }
    if (!commit(changes)) commit({mode,amount:String(amount),grams:String(c.mass.dough)});
  }
  function equivalent(i) {
    return i.alternative ? `o ${format(i.alternative.amount)} ${i.alternative.unit} de ${i.alternative.name}`
      : i.pieces ? `≈ ${format(i.pieces)} ${i.pieces===1?'huevo':'huevos'} · pesar` : '';
  }
  function list() {
    const c = calculate(), s = session(), r = c.trial.recipe;
    let index=0;
    const groups = c.sections.map((section,k)=>{
      const rows=section.ingredients.map(i=>{
        const id=String(index++), extra=equivalent(i);
        const legacy=i.name+format(i.amount)+' '+i.unit+extra;
        const pos=s.checked.indexOf(legacy);
        if (pos>=0) s.checked[pos]=id;
        return `<label class="ingredient"><input type="checkbox" data-check="${id}" ${s.checked.includes(id)?'checked':''}>
          <span>${escape(i.name)}</span><b>${format(i.amount)} ${i.unit}${extra?'<small>'+extra+'</small>':''}</b></label>`;
      }).join('');
      return `<details class="group" ${!section.kind?'open':''}><summary>${section.title} <span>${weight(c.mass.breakdown[k].grams)}</span></summary>${rows}</details>`;
    }).join('');
    return `<div class="row">${title()}<button id="print" class="text">Imprimir</button></div>
      <button class="text" data-go="calculadora">${name(db.active)} · ${batches(c.factor)}${variant()} ${icon('down')}</button>
      <div class="split"><section><div id="progress" class="progress">${progress(c)}</div>${groups}
      ${next('cocina',s.cooking?'Continuar preparación':'Modo cocina')}</section>
      <section class="info">${summary(c)}
      ${r.note?'<p>'+r.note+'</p>':''}
      ${r.yield?'<p>Por tanda · '+r.yield+' · Molde de '+r.mold+' · '+r.oven+' · '+r.time+'</p>':''}
      ${c.trial.instructions.map(t=>'<p>'+t+'</p>').join('')}
      <details class="guide"><summary>Preparación</summary><ol>${Kitchen.steps(db.active,r).map(([t,p])=>'<li><b>'+escape(t)+'</b> '+escape(p)+'</li>').join('')}</ol>${r.source||''}</details>
      <button class="text" id="clear">Reiniciar preparación</button></section></div>`;
  }

  function lab() {
    if (db.custom[db.active]) return title()+selector()+'<p>Elige una receta de la casa para experimentar con sus proporciones.</p>';
    const {goal,level}=draft;
    const c=calculate({...session(),goal,level});
    if (!c) return title()+selector()+'<p>Ajusta la cantidad a menos de 100 tandas para esta variante.</p>'+next('calculadora','Ajustar');
    const t=c.trial;
    const buttons = {lessSweet:'Dulzor',fluffy:'Esponjosidad',tender:'Suavidad',volume:'Volumen',crisp:'Corteza'};
    if (db.active==='donas') delete buttons.crisp;
    return `${title()}<div class="split"><section>${selector()}<h2>¿Qué quieres ajustar?</h2>
      <div class="pills">${Object.entries(buttons).map(([id,label])=>`<button data-goal="${id}" ${pressed(id===goal)}>${label}</button>`).join('')}</div>
      <h2>${GOALS[goal].name}</h2>
      <div class="modes">${['Moderado','Marcado'].map((label,i)=>`<button data-level="${i+1}" ${pressed(level===i+1)}>${label}</button>`).join('')}</div>
      </section><section><div class="summary changes">
      ${t.changes.map(i=>`<div>${i.name} · ${i.section}<strong>${format(i.from*c.factor)} ${i.unit} → ${format(i.to*c.factor)} ${i.unit}</strong></div>`).join('') || 'La fórmula ya cumple este ajuste.'}
      ${goal==='lessSweet'?'<b>−'+(level===1?25:40)+' % de azúcar en la masa</b>':''}</div>
      <small>Comparación con la base para ${batches(c.factor)}. La cobertura y el relleno conservan sus proporciones.</small>
      <button class="primary" id="apply">Aplicar variante</button>
      <button class="text" id="original">Volver a la original</button>
      <details><summary>Fundamento y preparación</summary>
      ${[['Agua estimada','hydration'],['Azúcar','sugar'],['Grasas añadidas','addedFats']].map(([label,k])=>'<p>'+label+': '+format(t.before[k])+' % → '+format(t.after[k])+' %</p>').join('')}
      <small>Sobre harina de la masa. Agua estimada con leche al 87 %, huevo al 74 % y mantequilla al 16 %. Son ajustes experimentales.</small>
      ${[...t.explanations,...t.instructions,...t.notes].map(x=>'<p>'+x+'</p>').join('')}</details>
      ${$('sources').innerHTML}</section></div>`;
  }

  function cooking() {
    const s=session(), steps=Kitchen.steps(db.active,calculate().trial.recipe);
    s.step=Math.min(s.step,steps.length-1);
    s.cooking=true;
    const [heading,text]=steps[s.step];
    return `${title()}<p>${name(db.active)} · Paso ${s.step+1} de ${steps.length}</p>
      <div class="segments">${steps.map((_,i)=>'<i class="'+(i<=s.step?'done':'')+'"></i>').join('')}</div>
      <div class="split"><div class="hero">${picture(/amas|gluten/i.test(heading)?'amasado':db.active)}</div>
      <section><h2 class="big">${escape(heading)}</h2><p>${escape(text)}</p>
      <div class="clock"><output id="time" aria-live="off"></output><button id="pause"></button></div>
      <div class="row"><label>Minutos <input type="number" min="1" max="1440" id="minutes" required value="${escape(s.minutes)}"></label>
      <button class="text" id="setTimer">Ajustar reloj</button></div>
      <p id="alert" role="status"></p>
      <div class="actions"><button class="back" data-step="-1" aria-label="Paso anterior" ${s.step?'':'disabled'}>←</button>
      ${s.step===steps.length-1?'<button class="primary" id="finish">Finalizar</button>':'<button class="primary" data-step="1">Siguiente paso '+icon('arrow')+'</button>'}</div>
      <button class="text" data-go="ingredientes">Consultar ingredientes</button></section></div>`;
  }
  function tick() {
    if (page!=='cocina') return;
    const timer=session().timer;
    const left=Kitchen.seconds(timer);
    if (!left && timer.end) {
      session().timer={left:0};
      navigator.vibrate?.([250,100,250]);
      persist();
    }
    $('time').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
    $('pause').textContent=left && timer.end?'Ⅱ':'▶';
    $('pause').setAttribute('aria-label',left && timer.end?'Pausar':'Iniciar');
    $('alert').textContent=left?'':'Tiempo cumplido';
  }
  async function screenLock() {
    if (page!=='cocina' || document.hidden) { wake?.release(); wake=null; return; }
    if (!navigator.wakeLock || (wake && !wake.released)) return;
    try {
      wake=await navigator.wakeLock.request('screen');
      if (page!=='cocina') wake.release();
    } catch { /* Device power saving may prevent a lock. */ }
  }

  function newRecipe() {
    return title()+`<form id="create">
      <label>Nombre<input required maxlength="55" name="name" placeholder="Mi pan"></label>
      <label>Harina de la masa (g)<input required type="number" min=".01" step="any" name="flour"></label>
      <label>Otros ingredientes, uno por línea<textarea required name="items" rows="5" placeholder="Agua 320 ml&#10;Sal 10 g&#10;Levadura seca 5 g"></textarea></label>
      <label>Preparación, un paso por línea<textarea required name="steps" rows="5"></textarea></label>
      <p id="error" role="alert"></p>
      <button class="primary">Guardar receta</button></form>`;
  }
  view.addEventListener('submit',event=>{
    event.preventDefault();
    const form=new FormData(event.target);
    const lines=key=>form.get(key).split('\n').map(s=>s.trim()).filter(Boolean);
    const items=lines('items').map(line=>line.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(g|ml)$/i));
    const steps=lines('steps').map((text,i)=>({title:'Paso '+(i+1),text}));
    const label=form.get('name').trim();
    if (!label || !steps.length || !items.length || items.some(i=>!i || !(Number(i[2].replace(',','.'))>0))) {
      $('error').textContent='Completa los campos. Escribe cada ingrediente como «Agua 320 ml» o «Sal 10 g».';
      return;
    }
    const ingredients=[{name:'Harina',role:'flour',amount:Number(form.get('flour')),unit:'g'},
      ...items.map(([,name,n,u])=>({name,role:'other',amount:Number(n.replace(',','.')),unit:u.toLowerCase()}))];
    const id='local'+Date.now();
    db.custom[id]=catalog[id]={name:label,shortName:label,category:'Personal',sections:[{title:'Masa principal',ingredients}],steps};
    selectRecipe(id);
  });

  function render() {
    if (!calculate()) db.sessions[db.active]=blank();
    document.title=pages[page]+' · Miga';
    document.body.dataset.page=page;
    $('close').hidden=page!=='cocina';
    $('connection').hidden=page==='cocina';
    nav.hidden=page==='cocina';
    nav.innerHTML=Object.keys(pages).slice(0,4).map(id=>`<a href="#${id}" ${page===id?'aria-current="page"':''}>${icon(id)}${pages[id]}</a>`).join('');
    view.innerHTML=({inicio:home,recetario:library,calculadora:calculator,laboratorio:lab,ingredientes:list,cocina:cooking,nueva:newRecipe})[page]();
    tick();
    persist();
  }
  function route() {
    const hash=location.hash.slice(1);
    page=Object.hasOwn(pages,hash)?hash:'inicio';
    if (page!=='recetario') preview=null;
    if (page==='ingredientes' || page==='cocina') {
      db.recent=[db.active,...db.recent.filter(id=>id!==db.active)].slice(0,10);
    }
    const s=session();
    draft={goal:s.goal==='original'?'lessSweet':s.goal,level:s.level};
    render();
    screenLock();
    window.scrollTo(0,0);
    view.focus({preventScroll:true});
  }
  function go(id) {
    if (location.hash==='#'+id) route();
    else location.hash=id;
  }
  function selectRecipe(id) {
    db.active=id;
    db.recent=[id,...db.recent.filter(k=>k!==id)].slice(0,10);
    persist();
    go(preview || 'calculadora');
    preview=null;
  }
  view.addEventListener('input',({target})=>{
    if (target.id==='search') {query=target.value; $('gallery').innerHTML=gallery();}
    if (['amount','grams'].includes(target.id)) adjust();
  });
  view.addEventListener('change',({target})=>{
    const id=target.dataset.check;
    if (id===undefined) return;
    const s=session();
    s.checked=s.checked.filter(x=>x!==id);
    if (target.checked) s.checked.push(id);
    $('progress').innerHTML=progress(calculate());
    persist();
  });
  document.addEventListener('click', event=>{
    const button=event.target.closest('button');
    if (!button || button.closest('form')) return;
    const d=button.dataset, s=session();
    if (d.go) {
      preview=button.classList.contains('selector')?page:null;
      if (d.go==='recetario') {filter='Todas';query='';}
      go(d.go); return;
    }
    if (d.recipe) { selectRecipe(d.recipe); return; }
    if (d.fav) {
      db.favorites=db.favorites.includes(d.fav)?db.favorites.filter(x=>x!==d.fav):[d.fav,...db.favorites];
      button.setAttribute('aria-pressed',String(db.favorites.includes(d.fav)));
      if (page==='recetario' && filter==='Favoritas') $('gallery').innerHTML=gallery();
      persist(); return;
    }
    if (d.filter) filter=d.filter;
    else if (d.mode) chooseMode(d.mode);
    else if (d.add) {
      const delta={batches:.25,pieces:1,dough:10,flour:10}[s.mode];
      const input=$('amount');
      const current=Number(input.value.replace(',','.'))||Number(s.amount.replace(',','.'));
      let value=Math.max(s.mode==='pieces'?1:.01,current+Number(d.add)*delta);
      if (s.mode==='batches') value=Math.min(value,100);
      input.value=String(Number(value.toPrecision(13)));
      adjust(); return;
    }
    else if (d.goal) draft.goal=d.goal;
    else if (d.level) draft.level=Number(d.level);
    else if (d.step) s.step+=Number(d.step);
    else switch(button.id) {
      case 'print': window.print(); return;
      case 'reset': commit({amount:'1',mode:'batches'});break;
      case 'apply': case 'original':
        if (commit(button.id==='apply'?draft:{goal:'original',level:1})) go('ingredientes');
        else window.alert('Ajusta las cantidades antes de aplicar la variante.');
        return;
      case 'pause': {
        const left=Kitchen.seconds(s.timer)||s.minutes*60;
        s.timer=s.timer.end?{left}:{end:Date.now()+left*1000};
        tick();persist();return;
      }
      case 'setTimer':
        if (!$('minutes').reportValidity()) return;
        s.minutes=Number($('minutes').value);
        s.timer={left:s.minutes*60};
        tick();persist();return;
      case 'finish': case 'clear':
        Object.assign(s,{step:0,timer:{left:s.minutes*60},cooking:false,checked:[]});
        persist();go(button.id==='finish'?'inicio':'ingredientes');return;
      default:return;
    }
    render();
    if (d.step) window.scrollTo(0,0);
  });
  window.addEventListener('hashchange',route);
  let collapsed=[];
  window.addEventListener('beforeprint',()=>{
    collapsed=Array.from(view.querySelectorAll('details:not([open])'));
    collapsed.forEach(item=>item.open=true);
  });
  window.addEventListener('afterprint',()=>collapsed.forEach(item=>item.open=false));
  document.addEventListener('visibilitychange',screenLock);
  window.setInterval(tick,1000);
  route();
  if ('serviceWorker' in navigator && location.protocol!=='file:') {
    const status=()=>{ $('connection').innerHTML=icon('cloud')+(navigator.onLine?'Disponible sin conexión':'Sin conexión'); };
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
      status();
      window.addEventListener('online',status);
      window.addEventListener('offline',status);
    }).catch(()=>{ $('connection').textContent='Modo sin conexión no disponible'; });
  }
})();
