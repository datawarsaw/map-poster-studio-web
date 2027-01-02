// SPDX-License-Identifier: MIT
import { bar, link, element, button, hasDraft, linkQA, local } from './navigation.js';
import { PRESETS } from '../gallery/presets.js';
import { TRANSIT_PRESETS } from '../gallery/transit-presets.js';

const collections = [
  ['Metro', '#series-metro'], ['Tram', '#series-tram'], ['My Line', '#my-line'],
  ['Railway', 'rail'], ['Journey Posters', '#intercity-journeys'], ['Memory Maps', 'memory'],
  ['Legendary Railways', '#legendary-railways'], ['Historical Networks', '#p19-historical-network'],
  ['Nordic Destination', '#nordic-destination'], ['Coach Atlas', 'coach-atlas'],
  ['Architecture', 'city'], ['Terrain 3D', 'topo'], ['Outdoor', 'outdoor'],
  ['Travel Stories', 'route'], ['My Places', 'places'], ['Personal story', 'story'], ['Import transit data', 'transit'],
];
function collection([name, value]) {
  const path = value.startsWith('#') ? 'gallery.html' + value : './?collection=' + value;
  return link(name, path, 'collection');
}
const nav = bar();
const main = document.querySelector('.gallery-page') || element('main');
if (!main.isConnected) document.body.prepend(main);
main.classList.add('catalogue');
main.id = 'gallery';
const view = element('div', 'gallery-view');
main.prepend(view);
const skip = link('Skip to posters', '#gallery', 'skip-link');
skip.onclick = e => { e.preventDefault(); main.focus(); };
main.tabIndex = -1;
main.before(skip, nav);
const home = link('Gallery', 'gallery.html', 'nav-main');
const more = link('More collections', 'gallery.html#more', 'nav-main');
nav.append(home, more, link('My Studio', './?studio=1', 'action'));
function artwork(src, label) {
  const img = element('img', 'print-art');
  img.alt = label;
  img.src = src;
  return img;
}
function landing() {
  const grid = element('div', 'products');
  view.append(element('h1', '', 'Choose your poster'), element('p', 'lead', 'Start with a transport network or a street map. Make it yours and download it for free.'), grid);
  for (const [type, name, desc, cta, prints] of [
    ['transit','Transit Gallery','Explore a city’s transport network.','Explore transit →',['transit-warsaw']],
    ['city','City Maps','Find a place or start with a city print.','Choose a city →',['paris','tokyo']],
  ]) {
    const card = link('', 'gallery.html#h-' + type + '-gallery', 'product-link ' + type);
    const art = element('div','print-mat');
    for (const id of prints) art.append(artwork('gallery/thumbs/' + id + '.webp',''));
    const words = element('div','product-copy');
    words.append(element('h2','',name),element('p','',desc),element('span','action',cta));
    card.append(art,words);
    grid.append(card);
  }
  const other = element('div','other');
  other.append(link('More collections →','gallery.html#more'),...collections.slice(0,6).map(collection));
  view.append(other);
  if (!main.querySelector('footer')) view.append(link('About, printing tips and licences','about.html','credit'),element('span','',' · '),link('Warsaw Digital Studio','https://wds.quest/cartographication/','credit'));
}
function choose(transit) {
  const presets = transit ? TRANSIT_PRESETS : PRESETS;
  const list = element('div','choices'), side = element('div','choice-side');
  const search = element('input');
  search.type = 'search';
  search.placeholder = transit ? 'Search networks' : 'Find a featured city';
  search.setAttribute('aria-label',search.placeholder);
  const title = element('h1','',transit ? 'Transit Gallery' : 'City Maps');
  side.append(link('← Gallery','gallery.html'), title, element('p','lead',transit ? 'Choose a network to preview the full poster.' : 'Start with a popular city or search for a place.'), search);
  if (!transit) side.append(link('Search any city or coordinates →','./?edit=1&search=1'));
  const box = element('div','choice-layout');
  const card = element('div','chosen ' + (transit ? 'transit':'city'));
  const img = artwork(presets[0].thumb || 'gallery/thumbs/warsaw.webp','');
  const caption = element('div','caption');
  caption.setAttribute('aria-live','polite');
  const open = link('Personalise →','./?edit=1','action primary');
  card.append(img,caption,open);
  box.append(side,card,list);
  view.append(box);
  const match = s => s.toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/\p{M}/gu,'');
  const rows = presets.map(p => {
    const name = p.city + ' · ' + (transit ? p.subtitle : p.country);
    const row = button(name, () => select(p), 'choice');
    row.dataset.search = match([p.id,p.city,p.country,p.subtitle,p.id==='warsaw'?'Warsaw':''].join(' '));
    list.append(row);
    return row;
  });
  const none = element('p','note','No matches. Try another city or clear the search.');
  list.append(none);
  none.hidden = true;
  function select(p) {
    rows.forEach((b,i)=>b.setAttribute('aria-pressed',String(presets[i]===p)));
    img.src = p.thumb || 'gallery/thumbs/' + p.id + '.webp';
    img.alt = p.city + ' · ' + p.subtitle;
    caption.replaceChildren(element('strong','',rows[presets.indexOf(p)].textContent),
      element('p','',transit ? p.routeCount + ' routes · ' + p.span + ' · ' + p.attribution : p.subtitle + ' · ' + p.lat.toFixed(2) + '°, ' + p.lon.toFixed(2) + '°'));
    open.href = local('./?' + (transit ? 'transit=' : 'city=') + p.id);
  }
  select(presets[0]);
  search.oninput = () => {
    const q = match(search.value.trim());
    for (const row of rows) row.hidden = !row.dataset.search.includes(q);
    const first = rows.findIndex(b=>!b.hidden);
    none.hidden = first >= 0;
    card.hidden = first < 0;
    if (first >= 0) select(presets[first]);
  };
}
const extras = [...main.querySelectorAll(':scope > section')];
function render() {
  const key = location.hash.slice(1);
  const target = document.getElementById(key);
  const section = extras.find(s=>s===target || s.contains(target));
  extras.forEach(s=>s.hidden = s!==section);
  view.replaceChildren();
  for (const a of [home,more]) a.removeAttribute('aria-current');
  (key==='more' || section ? more : home).setAttribute('aria-current','page');
  if (hasDraft()) view.append(link('Resume editing →','./?edit=1','resume text-action'));
  if (key==='more') {
    const group = element('div','collection-grid');
    group.append(...collections.map(collection));
    view.append(link('← Gallery','gallery.html'),element('h1','','More collections'),group);
  } else if (['h-city-gallery','h-transit-gallery'].includes(key)) {
    choose(key==='h-transit-gallery');
  } else if (section) {
    view.append(link('← More collections','gallery.html#more'), element('h1','','Poster collections'));
    if (section.id==='metro-tram' || section.id==='my-line') import('./gallery-lines.js');
    else if (section.id==='legendary-railways') import('./gallery-p19.js');
    else import('./gallery.js');
    if (section!==target) requestAnimationFrame(()=>target.scrollIntoView());
  } else landing();
  document.title = view.querySelector('h1').textContent + ' · Cartographication';
  linkQA();
}
render();
window.addEventListener('pageshow',event=>{
  if (event.persisted && hasDraft() && !view.querySelector('.resume')) view.prepend(link('Resume editing →','./?edit=1','resume text-action'));
});
window.addEventListener('hashchange',()=>{ render(); main.focus({preventScroll:true}); scrollTo(0,0); });
