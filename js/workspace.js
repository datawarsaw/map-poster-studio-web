// SPDX-License-Identifier: MIT
// Presentation only. Keep the existing form nodes, listeners, validation and renderer.
import { bar, link, element, button } from './navigation.js';

const $ = id => document.getElementById(id);
const products = new Map([
  ['place','City Maps'], ['transit','Transit Gallery'], ['city','Architecture'],
  ['line','My Line'], ['rail','Railway'], ['p19','Historical collections'],
  ['journey','Journey Posters'], ['vintage','Nordic Destination'], ['coach-atlas','Coach Atlas'],
  ['places','My Places'], ['story','Personal story'], ['route','Travel Stories'],
  ['topo','Terrain 3D'], ['outdoor','Outdoor'], ['memory','Memory Maps'],
]);

export function productOf(s) {
  if (s.histNet || s.rail?.historic) return 'p19';
  if (s.coachAtlas) return 'coach-atlas';
  for (const id of ['line','rail','journey','vintage','city','transit']) if (s[id]) return id;
  if (s.outdoor?.enabled) return 'outdoor';
  if (s.topo?.enabled) return 'topo';
  if (s.route || s.travel) return 'route';
  if (s.places?.length) return 'places';
  return s.story ? 'story' : 'place';
}

function dialog(id, title) {
  const box = element('dialog','studio-dialog');
  box.id = id;
  const header = element('header'), h = element('h2','',title);
  h.id = id + '-title';
  box.setAttribute('aria-labelledby',h.id);
  header.append(h,button('Close',()=>box.close(),'text-action'));
  box.append(header);
  document.body.append(box);
  return box;
}

function routePicker(current, apply) {
  const box = dialog('network-routes','Select routes');
  const group = element('div','route-list'), count = element('p','note');
  count.setAttribute('role','status');
  const commit = button('Apply selection',()=>{
    const routes = pool.filter((_,i)=>checks[i].checked);
    if (!routes.length) return;
    selected = apply(routes);
    box.close();
  },'action primary');
  const update = () => {
    const n = checks.filter(c=>c.checked).length;
    count.textContent = n + ' of ' + pool.length + ' selected';
    commit.disabled = n === 0;
  };
  const toggle = on => { for (const c of checks) c.checked = on; update(); };
  const buttons = element('div','pair');
  buttons.append(button('All',()=>toggle(true)),button('None',()=>toggle(false)));
  box.append(link('Choose a different network →','gallery.html#h-transit-gallery'),count,buttons,group,commit);
  let selected, pool, checks;
  return () => {
    const t = current().transit;
    if (selected !== t.routes) pool = t.routes;
    selected = t.routes;
    group.replaceChildren();
    checks = pool.map(r=>{
      const label = element('label','check'), c = element('input');
      c.type = 'checkbox';
      c.checked = selected.some(s=>s.id===r.id);
      c.onchange = update;
      label.append(c, element('span','',[r.name,r.longName].filter(Boolean).join(' · ')));
      group.append(label);
      return c;
    });
    update();
    box.showModal();
  };
}

export function mountWorkspace({ current, save, routes, imported, query, previous, recover, drawMinis }) {
  const studio = $('studio'), panel = $('panel'), form = $('controls'), stage = $('stage');
  studio.classList.add('workspace');
  // The actual print uses embedded outlines. A first visit without a worker
  // may lose the network before the optional lettering samples are fetched.
  const connection = () => studio.classList.toggle('offline-samples',
    !navigator.onLine && !navigator.serviceWorker?.controller);
  connection();
  window.addEventListener('offline', connection);
  window.addEventListener('online', connection);
  const nav = bar();
  const back = link('Choose','gallery.html','step');
  const personalise = button('Personalise',()=>showExport(false),'step');
  const forward = button('Export',()=>showExport(true),'step');
  const steps = element('div','flow-steps');
  steps.append(back,personalise,forward);
  const library = $('my-studio-open');
  const studioTools = element('div','pair');
  for (const [label,id] of [['Open project file…','project-open'],['Collections','collections']]) {
    studioTools.append(button(label,()=>{
      $('my-studio-modal').close();
      $(id).click();
    }));
  }
  $('my-studio-modal').querySelector('.studio-lib-toolbar').append(studioTools);
  library.className = 'text-action';
  const keep = button('Save to My Studio', async()=>{
    keep.disabled = true;
    try {
      const result = await save();
      if (result) $('status').textContent = 'Saved to My Studio on this device.';
      else if (!document.querySelector('dialog[open]')) library.click();
    } finally { keep.disabled = false; }
  });
  const narrow = matchMedia('(max-width: 56rem)');
  nav.append(steps,library,keep);
  studio.prepend(nav);
  const old = panel.querySelector('header');
  old.hidden = true;
  panel.querySelector('.colophon').append(old.querySelector('.byline'));
  const wall = $('print-studio');
  wall.className = 'action';
  wall.textContent = 'Preview on a wall';
  const top = element('div','stage-top');
  const collapse = button('Hide tools',()=>{
    const closed = studio.classList.toggle('collapsed');
    collapse.textContent = closed ? 'Show tools' : 'Hide tools';
    collapse.setAttribute('aria-expanded',String(!closed));
  },'text-action');
  collapse.setAttribute('aria-controls','panel');
  collapse.setAttribute('aria-expanded','true');
  top.append(link('← Gallery','gallery.html'),collapse);
  const move = element('details','move-menu');
  move.append(element('summary','','Move'),stage.querySelector('.tools'));
  top.append(move);
  stage.prepend(top);
  stage.append(wall);

  const scroll = element('div','panel-scroll');
  const heading = element('div','panel-title');
  const title = element('h1'), step = element('p','eyebrow'), subtitle = element('p');
  title.tabIndex = -1;
  heading.append(step,title,subtitle);
  const sections = new Map([...form.children].map(n=>[n.getAttribute('aria-labelledby').slice(2),n]));
  const bank = element('div');
  bank.hidden = true;
  panel.append(bank);
  bank.append(...sections.values());
  const search = dialog('find-place','Search city or coordinates');
  search.append($('picker'),$('home-tools'),$('go-home'));
  for (const id of ['go-home','place']) $(id).addEventListener(id==='place'?'change':'click',()=>search.close());
  const find = button('Search city or coordinates',()=>{
    search.showModal();
    search.querySelector('input:not([type=hidden])')?.focus();
  });
  $('h-place').after(find);
  const settings = element('select','mobile-section');
  settings.setAttribute('aria-label','Settings section');
  const mobile = element('div','mobile-tools');
  mobile.append(settings);
  const groups = Array.from({length:5},(_,i)=>{
    const part = element('div','setting');
    const body = element('div','setting-body');
    body.id = 'setting-'+i;
    const label = element('span'), hint = element('span','hint');
    const tab = button('',()=>activate(i),'setting-tab');
    tab.setAttribute('aria-controls',body.id);
    tab.append(label,hint);
    part.append(tab,body);
    form.append(part);
    settings.add(new Option('',String(i)));
    return { body,tab,label,hint };
  });
  function activate(i) {
    if (i===3) drawMinis();
    settings.value = String(i);
    groups.forEach(({body,tab},j)=>{
      body.hidden = i!==j;
      tab.setAttribute('aria-expanded', String(i===j));
    });
    scroll.scrollTop = 0;
    if (!narrow.matches && groups[i].tab === document.activeElement) {
      scroll.scrollTop = groups[i].tab.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 8;
    }
  }
  settings.onchange = ()=>activate(Number(settings.value));
  const tools = element('select');
  tools.setAttribute('aria-label','Other editing tools');
  tools.add(new Option('Open another tool…',''));
  for (const [k,v] of products) tools.add(new Option(v,k));
  tools.onchange = ()=>{ if (tools.value) { configure(tools.value); tools.value=''; settings.focus(); } };
  const advanced = groups[4].body;
  advanced.append(tools,$('marker').closest('label'),$('layers').closest('fieldset'),$('layers-note'),
    $('memory-templates-open'),sections.get('project'),$('reset'),panel.querySelector('.colophon'));
  const draft = previous();
  if (draft) sections.get('project').append(button('Restore previous gallery draft',()=>recover(draft)));
  groups[1].body.append(sections.get('colour'));
  groups[2].body.append(sections.get('words'), sections.get('typo'));
  const paper = sections.get('paper');
  groups[3].body.append(paper,sections.get('layout'));
  const drawing = $('transit-styles').closest('fieldset');
  groups[1].body.prepend(drawing);
  const change = link('Choose a network →','gallery.html#h-transit-gallery','action');
  const pick = button('Select routes',routePicker(current,routes));
  const network = element('div','network');
  bank.append(network);
  network.append(change,pick);
  const first = groups[0].body;
  const networkDetails = element('details','fold');
  bank.append(networkDetails);
  networkDetails.append(element('summary','','Network data & import'));
  let product, inferred, exporting = false;
  function configure(key) {
    product = products.has(key) ? key : 'place';
    const transit = product==='transit';
    const primary = product==='memory' ? 'places' : product;
    const names = [transit?'Network':primary==='place'?'Location':products.get(product),
      transit?'Transit style':'Map style','Title & caption','Paper & layout','Advanced settings'];
    groups.forEach(({label},i)=>{ label.textContent = names[i]; settings.options[i].text = names[i]; });
    for (const k of products.keys()) if (sections.has(k)) bank.append(sections.get(k));
    bank.append(network,networkDetails);
    if (!current().transit) { $('transit-select').hidden = true; }
    const section = sections.get(primary);
    drawing.hidden = !transit || !current().transit;
    if (transit) {
      networkDetails.append(section);
      first.append(network);
      advanced.prepend(networkDetails);
      if (current().transit) network.append($('transit-select'));
      if (!current().transit) { first.append(section); bank.append(networkDetails); }
    } else first.append(section);
    if (product==='memory') first.prepend($('memory-templates-open'));
    else advanced.insertBefore($('memory-templates-open'),sections.get('project'));
    activate(0);
    sync();
  }
  const exportView = element('div','export-view');
  panel.append(exportView);
  const formats = element('div','formats');
  const options = ['pdf','png','svg'];
  const download = button('',()=>$(format).click(),'action primary');
  let format='pdf';
  function selectFormat(id) {
    format = id;
    [...formats.children].forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(options[i]===id));
      b.classList.toggle('dark',options[i]===id);
    });
    $('dpi').parentElement.hidden = exporting && id!=='png';
    sync();
  }
  for (const id of options) formats.append(button(id.toUpperCase(),()=>selectFormat(id)));
  const edit = button('← Return to editing',()=>showExport(false),'text-action');
  const info = element('p','note','The poster includes map credits. The room and frame are only for preview.');
  exportView.append(element('strong','','File format'),formats,info,$('print'));
  const dock = element('div','action-dock');
  const next = button('Continue to export →',()=>showExport(true),'action primary');
  dock.append($('status'),next,download);
  scroll.append(heading,mobile,form,exportView);
  panel.append(scroll,dock,bank);
  panel.querySelector('.export').hidden = true;
  function showExport(on, focus=true) {
    exporting = on;
    studio.classList.remove('collapsed');
    collapse.textContent = 'Hide tools';
    collapse.setAttribute('aria-expanded','true');
    studio.classList.toggle('exporting',on);
    next.hidden = form.hidden = mobile.hidden = on;
    download.hidden = edit.hidden = exportView.hidden = !on;
    if (on) { heading.prepend(edit); info.before(paper); }
    else { groups[3].body.prepend(paper); if (!groups[3].body.hidden) drawMinis(); }
    for (const b of [personalise,forward]) b.removeAttribute('aria-current');
    (on ? forward : personalise).setAttribute('aria-current','step');
    selectFormat(format);
    scroll.scrollTop = 0;
    if (focus) title.focus({preventScroll:true});
  }
  function sync() {
    const s = current(), kind = productOf(s);
    if (kind!==inferred) { inferred = kind; configure(kind); return; }
    const lineName = s.line?.series === 'metro' ? 'Metro' : s.line?.series === 'tram' ? 'Tram' : 'My Line';
    title.textContent = exporting ? 'Export poster' : product==='line' ? lineName : products.get(product);
    step.textContent = exporting ? '03   /   Export' : '02   /   Personalise';
    subtitle.textContent = [s.title,s.subtitle].filter(Boolean).join(' · ');
    const count = s.transit?.routes.length;
    pick.hidden = !count || imported();
    change.hidden = narrow.matches && !pick.hidden;
    pick.textContent = 'Select routes · ' + (count || 0);
    drawing.hidden = product!=='transit' || !count;
    const values = ['',s.theme,s.title,s.size.toUpperCase()+(s.landscape?' landscape':' portrait'),''];
    groups.forEach(({hint},i)=>{ hint.textContent = values[i] || ''; });
    download.textContent = 'Download ' + s.size.toUpperCase() + ' ' + format.toUpperCase() + ' ↓';
    download.disabled = $(format).disabled;
    keep.textContent = narrow.matches?'Save':'Save to My Studio';
  }
  inferred = productOf(current());
  configure(query.get('collection') || (query.has('search')?'place':inferred));
  showExport(false,false);
  const compact = matchMedia('(max-width: 68rem)');
  function sizeTools() { move.open = !compact.matches; }
  sizeTools();
  compact.addEventListener('change',sizeTools);
  narrow.addEventListener('change',sync);
  if (query.has('studio')) library.click();
  if (query.get('collection')==='memory') $('memory-templates-open').click();
  if (query.has('search')) find.click();
  return { sync, closeSearch:()=>search.close(), configure };
}
