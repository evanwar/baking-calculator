const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const read = file => readFileSync(resolve(__dirname, '..', file), 'utf8');

test('offline cache covers both entry URLs and all local resources in a subdirectory', async () => {
  const scope = 'https://example.org/baking-calculator/';
  const events = {};
  const cache = new Map();
  const caches = {
    open: async () => ({
      addAll: async requests => {
        for (const request of requests) cache.set(request.url, read(request.url.slice(scope.length)));
      }
    }),
    match: async url => cache.get(url)
  };
  const self = { registration: { scope }, addEventListener: (key, fn) => events[key] = fn };
  vm.runInNewContext(read('sw.js'), { self, caches, URL, Request });
  let pending;
  events.install({ waitUntil: promise => pending = promise });
  await pending;
  const html = read('index.html');
  const urls = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(match => match[1]);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  urls.push('conchas.jpg', 'donas.jpg', 'roles.jpg', 'panDeCaja.jpg', 'bocadillo.jpg', 'amasado.jpg', manifest.start_url, 'index.html?test=1', ...manifest.icons.map(icon => icon.src));
  for (const path of urls) {
    const url = new URL(path, scope);
    if (url.origin !== new URL(scope).origin) continue;
    let response;
    events.fetch({ request: new Request(url), respondWith: promise => response = promise });
    assert.ok(await response, path);
    if (path === manifest.start_url || path.startsWith('index.html')) assert.equal(await response, html);
  }
});

const Kitchen = require('../kitchen.js');
const RECIPES = require('../recipes.js');
const BakingCalculator = require('../calculator.js');
const BakingExperiments = require('../experiments.js');

function memory() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

// Minimal event harness for the single-page router without a browser dependency.
function launch(storage, pathname='/miga/', hash='#inicio') {
  const elements = {};
  const stub = id => ({ id, dataset:{}, innerHTML:'', focus(){}, setAttribute(){},
    addEventListener(type,fn) {this[type]=fn;} });
  const element = id => elements[id] ??= stub(id);
  const document = {...stub(),body:stub(),querySelector:element,getElementById:element};
  const window = {...stub(),setInterval(){},scrollTo(){}};
  const location = {pathname,hash};
  const view = element('view');
  function route(id) {
    location.hash='#'+id.replace(/^#/,'');
    window.hashchange();
  }
  Object.defineProperty(view,'innerHTML',{
    set(html){
      this.html=html;
      delete elements.grams;
      for (const [,id,value] of html.matchAll(/id="(amount|grams)"[^>]*value="([^"]*)"/g)) element(id).value=value;
    },
    get(){return this.html;}
  });
  document.getElementById=id=>id==='grams'?elements.grams:element(id);
  vm.runInNewContext(read('app.js'), {
    document,window,location,FormData:Map,navigator:{},localStorage:storage, Kitchen, RECIPES,BakingCalculator,BakingExperiments
  });
  return {view,route,element,
    click(dataset,id='') {
      const old=location.hash;
      const button={dataset,id,closest:()=>null,classList:{contains:()=>false},setAttribute(){}};
      document.click({target:{closest:()=>button}});
      if (old!==location.hash) route(location.hash);
    },
    type(id,value){const target=element(id);target.value=value;view.input({target});}
  };
}

test('last valid calculation survives closing, invalid input and reopening via index.html', () => {
  const storage=memory();
  const app=launch(storage);
  app.route('recetario');
  app.click({recipe:'conchas'});
  app.type('amount','1,125');
  app.route('laboratorio');
  app.click({goal:'lessSweet'});
  app.click({level:'2'});
  app.click({},'apply');
  const ingredients=app.view.innerHTML;
  assert.match(ingredients,/1\.125 tandas/);
  assert.match(ingredients,/225 g/);
  assert.match(ingredients,/67.5 g/);
  app.route('calculadora');
  app.type('amount','');
  assert.equal(app.element('showList').disabled,true);
  const restored=launch(storage,'/miga/index.html','#ingredientes');
  assert.equal(restored.view.innerHTML,ingredients);
});

test('blocked storage leaves calculator functional',()=>{
  const app=launch({});
  assert.equal(app.element('saveError').hidden,false);
  assert.match(app.view.innerHTML,/Pan de caja/);
  assert.match(app.view.innerHTML,/970 g/);
});

test('fresh yeast weight replaces dry yeast without double counting the filling',()=>{
  const app=launch(memory());
  for (const [recipe,dough,total] of [['roles',1093,1203],['bocadillo',689,689]]) {
    app.click({recipe});
    const help=app.view.innerHTML.replaceAll(',','');
    assert.ok(help.includes(dough+' g') && help.includes(total+' g'));
  }
});

test('migrate original session and keep progress and favorites separately for each recipe',()=>{
  const storage=memory();
  storage.setItem('miga:v1:/miga/',JSON.stringify({recipeKey:'conchas',batches:2,checked:['Harina de trigo1,000 g']}));
  const app=launch(storage,'/miga/','#ingredientes');
  assert.match(app.view.innerHTML,/data-check="0" checked/);
  app.view.change({target:{dataset:{check:'1'},checked:true}});
  app.click({fav:'conchas'});
  app.click({recipe:'roles'});
  app.route('recetario');
  app.click({filter:'Favoritas'});
  assert.match(app.view.innerHTML,/conchas.jpg/);
  assert.doesNotMatch(app.view.innerHTML,/roles.jpg/);
  app.click({recipe:'conchas'});
  app.route('ingredientes');
  assert.match(app.view.innerHTML,/2 de 12 listos/);
});

test('pieces, dough and flour exclude fillings and include the roux',()=>{
  assert.equal(Kitchen.factor('pieces','40','60',600,1154),2400/1154);
  assert.equal(Kitchen.factor('pieces','1.5','60',600,1154),null);
  assert.equal(Kitchen.factor('flour','750','',500,1078),1.5);
  assert.equal(Kitchen.factor('dough','700','',500,970),700/970);
  const app=launch(memory());
  app.click({recipe:'donas'});
  app.click({mode:'pieces'});
  app.type('amount','40');
  app.type('grams','60');
  assert.match(app.element('summary').innerHTML,/2,400 g/);
  app.click({recipe:'roles'});
  app.click({mode:'flour'});
  app.type('amount','750');
  assert.match(app.element('summary').innerHTML,/1,617 g/);
});

test('all kitchen guides render and the current step survives a new session',()=>{
  const storage=memory();
  const app=launch(storage);
  for (const recipe of Object.keys(RECIPES)) {
    app.click({recipe});
    app.route('cocina');
    assert.match(app.view.innerHTML,/Paso 1 de/);
    app.click({step:'1'});
    assert.match(launch(storage,'/miga/','#cocina').view.innerHTML,/Paso 2 de/);
  }
  assert.equal(Kitchen.seconds({end:10000},5000),5);
  assert.equal(Kitchen.seconds({end:10000},11000),0);
  assert.equal(Kitchen.seconds({left:20},11000),20);
});

test('a personal recipe persists and cooking displays its own steps',()=>{
  const storage=memory();
  const app=launch(storage,'/miga/','#nueva');
  app.view.submit({preventDefault(){},target:[['name','Pan <casero>'],['flour','500'],['items','Agua 300 ml\nSal 9 g'],['steps','Mezcla\nAmasa']]});
  const reopened=launch(storage,'/miga/','#ingredientes');
  assert.match(reopened.view.innerHTML,/Pan &lt;casero&gt;/);
  assert.match(reopened.view.innerHTML,/809 g/);
  reopened.route('cocina');
  assert.match(reopened.view.innerHTML,/Paso 1 de 2/);
  assert.match(reopened.view.innerHTML,/Mezcla/);
});

test('timer retains the chosen minutes across steps and after reopening',()=>{
  const storage=memory();
  const app=launch(storage,'/miga/','#cocina');
  Object.assign(app.element('minutes'),{value:'18',reportValidity:()=>true});
  app.click({},'setTimer');
  app.click({step:'1'});
  const reopened=launch(storage,'/miga/','#cocina');
  assert.equal(reopened.element('time').textContent,'18:00');
  assert.match(reopened.view.innerHTML,/required value="18"/);
});
