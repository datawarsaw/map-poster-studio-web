// SPDX-License-Identifier: MIT
// P17.3: the invitation to the study, laid out before the page is first painted so that nothing jumps.
// A classic script on purpose; js/pilot-ui.js brings it to life and takes it away when the study is off.
(() => {
  // only where answers can be counted: the site with the counting side, and a developer's machine
  if (!['posters.wds.quest', 'localhost', '127.0.0.1'].includes(location.hostname)) return;
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  for (const slot of document.querySelectorAll('[data-pilot-slot]:empty')) {
    const surface = slot.dataset.pilotSlot, id = `premium-h-${surface}`;
    const summary = el('summary', { id, textContent: 'Optional research study' });
    const body = el('div', { className: 'premium-body' },
      el('p', { className: 'premium-eyebrow', textContent: 'Research study · nothing is for sale' }),
      el(surface === 'gallery' ? 'h2' : 'h3', { textContent: 'A paid poster set: would you want one?' }),
      el('p', { textContent: 'We are testing an idea before building it. Nothing can be bought here, and everything free stays free.' }),
      el('div', { className: 'premium-actions' },
        el('button', { type: 'button', className: 'primary', textContent: 'Show me, and count my answer' }),
        el('button', { type: 'button', textContent: 'Show me without counting' })),
      el('details', {},
        el('summary', { textContent: 'What is counted' }),
        el('ul', {},
          el('li', { textContent: 'Only if you choose to be counted: that you opened the idea, which of two offers you saw, whether you said you are interested, and whether a new My Line poster was saved within 3 minutes.' }),
          el('li', { textContent: 'With a random number made for this visit, kept in this browser and expiring after 30 minutes without use.' }),
          el('li', { textContent: 'No name, email or internet address is stored, and no lines, stops, words or files.' }))));
    const invitation = el('details', { className: 'premium-invitation' }, summary, body);
    const card = el('div', { className: 'premium-card pending' }, invitation,
      el('p', { className: 'note premium-counting', role: 'status' }));
    card.setAttribute('role', 'group');
    card.setAttribute('aria-labelledby', id);
    slot.append(card);
  }
})();
