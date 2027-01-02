// SPDX-License-Identifier: MIT
// Supplementary collections use the same validated data and renderer as exports.
// Load individual journeys only when they approach the viewport.
import { element, link } from './navigation.js';
import { JOURNEY_PRESETS } from '../gallery/journey.js';
import { validateJourney, journeyBox } from './journey.js';
import { VINTAGE_PRESETS, validateVintage } from './vintage.js';
import { validateRoute } from './route.js';
import { canvasPen, draw, frameFor, layout, REGIONAL_MAX_HALF, LAYERS, THEMES } from './scene.js';
import { loadBasemap } from './rail-base.js';

let face;
async function json(path) {
  const response = await fetch(new URL('../' + path, import.meta.url));
  if (!response.ok) throw new Error('Missing poster data');
  return response.json();
}

async function paint(canvas, preset, vintage) {
  const type = await (face ||= json('data/type.json').catch(error=>{ face = null; throw error; }));
  const state = {
    title:preset.title, subtitle:preset.subtitle, theme:preset.theme, lettering:preset.lettering,
    landscape: Boolean(preset.landscape), layout:'gallery', size:'a3', dpi:300, border:true,
    places:[], hidden:[], cx:0, cy:0, half:3000,
  };
  let view = preset;
  if (vintage) state.vintage = validateVintage(preset, {strict:true});
  else {
    const [data] = await Promise.all([json(preset.file), loadBasemap(new URL('../maps/basemap.json', import.meta.url))]);
    state.journey = validateJourney(data, {strict:true});
    state.route = validateRoute(data.route, {strict:true});
    state.title = data.title || preset.title;
    state.subtitle = data.subtitle || preset.subtitle;
    view = frameFor(state, journeyBox(state.journey,state.route), REGIONAL_MAX_HALF);
    state.half = view.half;
  }
  const { lat, lon } = view;
  const origin = { lat, lon, mPerLat:111195.08, mPerLon:111195.08 * Math.cos(lat * Math.PI / 180) };
  const meta = { regional:true, origin, half:REGIONAL_MAX_HALF, credit:{text:'',url:'',links:[]} };
  const { w, h } = layout(state), scale = Math.min(canvas.width/w,canvas.height/h);
  const sheet = element('canvas');
  sheet.width = Math.round(w*scale);
  sheet.height = Math.round(h*scale);
  draw({...canvasPen(sheet.getContext('2d',{alpha:false}),scale),px:1/scale},state,{type,layers:Object.fromEntries(LAYERS.map(name=>[name,[]])),meta});
  canvas.getContext('2d').drawImage(sheet, Math.round((canvas.width-sheet.width)/2),Math.round((canvas.height-sheet.height)/2));
  canvas.dataset.drawn = 'true';
}

const observer = new IntersectionObserver(entries=>{
  for (const {target, isIntersecting} of entries) if (isIntersecting) {
    observer.unobserve(target);
    const vintage = target.dataset.kind === 'vintage';
    const preset = (vintage ? VINTAGE_PRESETS : JOURNEY_PRESETS).find(p=>p.id===target.dataset.preset);
    paint(target,preset,vintage).catch(()=>{
      target.replaceWith(element('p','note','Preview unavailable. Open the poster to try again.'));
    });
  }
},{rootMargin:'350px'});

for (const [kind,presets] of [['journey',JOURNEY_PRESETS],['vintage',VINTAGE_PRESETS]]) {
  const grid = document.getElementById(kind+'-gallery-grid');
  for (const p of presets) {
    const card = element('div','gallery-card');
    card.setAttribute('role','listitem');
    card.dataset.preset = p.id;
    const canvas = element('canvas');
    canvas.width = 480;
    canvas.height = 679;
    canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.dataset,{ kind, preset:p.id });
    const body = element('div','gallery-card-body');
    const info = kind==='vintage' ? [p.country,p.subtitle] : [p.distance,p.duration,p.stops+' stops',THEMES[p.theme].name];
    body.append(element('h3','gallery-card-city',p.title),element('p','gallery-card-meta',info.join(' · ')));
    const actions = element('div','gallery-card-actions');
    const open = link('Personalise →','./?'+kind+'='+p.id,'action dark');
    open.setAttribute('aria-label','Personalise '+p.title);
    actions.append(open);
    card.append(canvas,body,actions);
    grid.append(card);
    observer.observe(canvas);
  }
}
document.getElementById('journey-credits').textContent = 'Fintraffic, CC BY 4.0 · PKP PLK and mkuran.pl · ÖBB · Route geometry © OpenStreetMap contributors, ODbL. Full sources on each poster.';
document.getElementById('vintage-credits').textContent = 'City coordinates from Natural Earth and OpenStreetMap contributors (ODbL). Original studio illustrations.';
