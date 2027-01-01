// SPDX-License-Identifier: MIT
// Only public preset IDs and the explicit study mode belong in navigation URLs.
export function local(path) {
  const url = new URL(path, location.href);
  const qa = new URLSearchParams(location.search).get('pilot_qa');
  if (url.origin === location.origin && ['1', 'A', 'B'].includes(qa)) url.searchParams.set('pilot_qa', qa);
  return url.href;
}

export function linkQA() {
  for (const a of document.querySelectorAll('a[href]')) {
    if (a.origin === location.origin && !a.download && !a.hasAttribute('download')) a.href = local(a.href);
  }
}

export function element(tag, className = '', text = '') {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}

export function button(text, fn, cls = 'action') {
  const b = element('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}

export function link(title, path, cls = 'text-action') {
  return Object.assign(element('a', cls, title), { href: local(path) });
}

export function hasDraft() {
  try {
    const key = 'map-poster-studio-world:v1';
    return Boolean(sessionStorage.getItem(key) || localStorage.getItem(key));
  } catch { return false; }
}

export function bar() {
  const nav = element('nav', 'app-bar');
  nav.setAttribute('aria-label', 'Main');
  nav.append(link('Cartographication', 'gallery.html', 'brand'));
  return nav;
}
