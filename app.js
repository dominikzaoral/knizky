'use strict';
// Data jsou v knihy.json (popis polí je v README.md).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const bez = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DEMO = new URLSearchParams(location.search).has('ukazka');
const BARVY = [['#1d4e6b', '#fff'], ['#a63a50', '#fff'], ['#f0b429', '#12303f'], ['#2f6b4f', '#fff'], ['#e8e1cf', '#12303f'],
  ['#5b3f8c', '#fff'], ['#d9653b', '#12303f'], ['#22303a', '#fff'], ['#7fb7be', '#12303f'], ['#7a4a2b', '#fff']];
const MOTIVY = [
  '<circle cx="66" cy="34" r="20"/><path d="M0 100 34 50l18 24 14-16 34 42Z"/>',
  '<path fill-rule="evenodd" d="M50 6a44 44 0 1 0 .1 0Zm16 8a34 34 0 1 1-.1 0Z"/><path d="m24 20 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>',
  '<path d="M50 96C10 76 8 36 50 4c42 32 40 72 0 92Zm-2-74v66h4V22Z" fill-rule="evenodd"/>',
  '<path d="M0 46q12-14 25 0t25 0 25 0 25 0v12q-12 14-25 0t-25 0-25 0-25 0Zm0 28q12-14 25 0t25 0 25 0 25 0v26H0Z"/>',
  '<path d="m50 4 12 32 34 2-27 21 9 33-28-19-28 19 9-33L4 38l34-2Z"/>',
  '<path d="M12 100V44h10V32h8v12h12V24l8-14 8 14v20h12V32h8v12h10v56H60V76a10 10 0 0 0-20 0v24Z"/>'];
const VYSKA = {mala: 166, stredni: 190, velka: 216};
const STAV = {prectena: 'Přečtená', rozectena: 'Rozečtená', chci: 'Chceme přečíst'};
const DOMACNOSTI = ['Doma', 'Chalupa'];   // nabízejí se i prázdné, další se přidají samy podle knížek
const NEZARAZENE = 'Nezařazené';
const pref = {get(k) { try { return localStorage.getItem('knizky.' + k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('knizky.' + k) : localStorage.setItem('knizky.' + k, v); } catch {} }};

let knihy = [], vyber = [], videt = [], chyba = '';   // všechny záznamy, knihovna nebo přání podle pohledu, po filtrech
let pohled = ['police', 'karty', 'seznam', 'prani'].includes(pref.get('pohled')) ? pref.get('pohled') : 'police';
let dom = pref.get('domacnost') ?? DOMACNOSTI[0], knihovna = pref.get('knihovna') || '', jinde = 0;   // prázdné = všude, všechny knihovny
const nahledy = {};   // čerstvě nahrané fotky, než je GitHub Pages zveřejní

const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
const styl = k => { const [c, f] = BARVY[k.barva ? (k.barva - 1) % BARVY.length : hash(k.id) % BARVY.length] || BARVY[0]; return `--c:${c};--f:${f}`; };
const knizek = n => `${n} ${n === 1 ? 'knížka' : n > 1 && n < 5 ? 'knížky' : 'knížek'}`;
const prijmeni = k => String(k.autor || '').split(',')[0].trim().split(/\s+/).pop();
const dilu = k => k.serie ? `${k.serie}${k.dil ? `, ${k.dil}. díl` : ''}` : '';
const knihovnaK = k => (k.umisteni || '').split(', ')[0] || NEZARAZENE;   // „Pracovna, vyšší police, …“
const domacnosti = () => [...new Set([...DOMACNOSTI, ...knihy.map(k => k.domacnost).filter(Boolean).sort(cs)])];
const web = u => /^https:\/\//.test(u || '') ? u : '';
const stitky = k => `${k.pujceno ? '<span class="tag">Půjčená</span>' : ''}${k.stav === 'rozectena' ? '<span class="tag plain">Rozečtená</span>' : ''}`;

function obal(k) {
  const f = nahledy[k.foto] || (k.foto && /^fotky\/[\w.-]+$/.test(k.foto) ? k.foto : '');
  return `<span class="cover" style="${styl(k)}">${f ? `<img src="${esc(f)}" alt="" loading="lazy">`
    : `<svg viewBox="0 0 100 100" aria-hidden="true">${MOTIVY[hash(k.id + 'm') % MOTIVY.length]}</svg><b>${esc(k.nazev)}</b><i>${esc(k.autor)}</i>`}</span>`;
}

const cs = (a, b) => String(a || '').localeCompare(String(b || ''), 'cs', {numeric: true});
const podleAutora = (a, b) => !a.autor - !b.autor || cs(prijmeni(a), prijmeni(b)) || cs(a.autor, b.autor)
  || cs(a.serie || a.nazev, b.serie || b.nazev) || (a.dil || 0) - (b.dil || 0);
const RAZENI = {
  autor: podleAutora, nazev: () => 0,
  misto: (a, b) => !a.umisteni - !b.umisteni || cs(a.umisteni, b.umisteni) || podleAutora(a, b),
  hodnoceni: (a, b) => (b.hodnoceni || 0) - (a.hodnoceni || 0),
  stran: (a, b) => (a.stran || 99999) - (b.stran || 99999),
  rok: (a, b) => (b.rok || 0) - (a.rok || 0),
  pridano: (a, b) => cs(b.pridano, a.pridano)};

function filtruj() {
  const slova = bez($('f-text').value).split(/\s+/).filter(Boolean), z = $('f-zanr').value, v = +$('f-vek').value,
    c = pohled === 'prani' ? '' : $('f-stav').value, m = $('f-misto').value, r = RAZENI[$('f-razeni').value] || podleAutora;
  const sedi = k => {
    const text = bez([k.nazev, k.original, k.autor, k.ilustrator, k.serie, k.vydavatel, k.isbn, ...(k.zanr || [])].join(' '));
    return slova.every(s => text.includes(s)) && (!z || (k.zanr || []).includes(z)) && (!v || k.vek <= v)
      && (!c || (c === 'ne' ? k.stav !== 'prectena' : k.stav === c));
  };
  videt = vyber.filter(k => sedi(k) && (!m || (k.umisteni || '').split(', ')[1] === m)).sort((a, b) => r(a, b) || cs(a.nazev, b.nazev));
  jinde = slova.length && pohled !== 'prani' ? knihy.filter(k => !k.prani && !videt.includes(k) && sedi(k)).length : 0;
  $('zrus').hidden = !(slova.length || z || v || c || m);
}

const police = () => `<div class="shelf">${videt.map(k => {
  const v = (VYSKA[k.velikost] || VYSKA.stredni) + hash(k.id) % 14, t = Math.round(Math.min(74, 28 + (k.stran || 200) / 18));
  return `<button class="spine s${hash(k.id + 's') % 4}${k.pujceno ? ' off' : ''}" data-id="${esc(k.id)}" title="${esc(k.nazev)}" style="${styl(k)};--v:${v}px;--t:${t}px"><span><b>${esc(k.nazev)}</b><small>${k.pujceno ? 'půjčená' : esc(prijmeni(k))}</small></span></button>`;
}).join('')}</div>`;
const karty = () => `<div class="cards">${videt.map(k => `<button class="card" data-id="${esc(k.id)}">${obal(k)}<h3>${esc(k.nazev)}</h3>
  <p>${esc(k.autor)}${k.serie ? `<br>${esc(dilu(k))}` : ''}</p>${stitky(k)}</button>`).join('')}</div>`;
const seznam = () => `<table><thead><tr><th>Knížka</th><th>Autor</th><th class="opt">Série</th><th class="opt">Žánr</th><th class="opt">Stran</th><th class="opt">Čtení</th></tr></thead>
  <tbody>${videt.map(k => `<tr data-id="${esc(k.id)}"><td><button data-id="${esc(k.id)}">${esc(k.nazev)}</button>${k.pujceno ? ' <span class="tag">Půjčená</span>' : ''}</td><td>${esc(k.autor)}</td>
  <td class="opt">${esc(dilu(k))}</td><td class="opt">${esc((k.zanr || []).join(', '))}</td><td class="opt num">${k.stran ? +k.stran : ''}</td><td class="opt">${STAV[k.stav] || ''}</td></tr>`).join('')}</tbody></table>`;

// Přání: odkaz a poznámka jsou vidět rovnou, ať se podle seznamu dá vybírat dárek.
const prani = () => `<div class="prani">${videt.map(k => `<article data-id="${esc(k.id)}">${obal(k)}<div><button data-id="${esc(k.id)}"><h3>${esc(k.nazev)}</h3></button>
  <p>${esc(k.autor)}${k.serie ? `<br>${esc(dilu(k))}` : ''}</p>${k.poznamka || k.popis ? `<p class="pre">${esc(k.poznamka || k.popis)}</p>` : ''}
  ${web(k.odkaz) ? `<a href="${esc(web(k.odkaz))}" target="_blank" rel="noopener">Odkaz na knížku</a>` : ''}</div></article>`).join('')}</div>`;

function kresli() {
  const jePrani = pohled === 'prani';
  filtruj();
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === pohled));
  $('pocet').textContent = chyba ? '' : videt.length !== vyber.length ? `${videt.length} z ${vyber.length}` : jePrani ? `${vyber.length} přání` : knizek(vyber.length);
  $('losuj').disabled = !videt.length; $('losuj').hidden = $('f-stav').closest('label').hidden = jePrani;
  $('nova').textContent = jePrani ? 'Přidat přání' : 'Přidat knížku';
  $('obsah').innerHTML = chyba ? `<div class="empty"><h2>Katalog se nenačetl</h2><p>${esc(chyba)}</p></div>`
    : !vyber.length && jePrani ? `<div class="empty"><h2>Zatím si nic nepřejeme</h2><p>Až nás nějaká knížka zaujme, objeví se tady.${window.sprava?.zapnuta ? ' Přidáš ji tlačítkem Přidat přání dole na stránce.' : ''}</p></div>`
    : !vyber.length && knihy.some(k => !k.prani) ? `${hledejVsude()}<div class="empty"><h2>${esc(dom)}: zatím žádná knížka</h2><p>Knížky se sem přidávají ve Správě katalogu dole na stránce.</p></div>`
    : !vyber.length ? `<div class="empty"><h2>Knihovna zatím čeká na první knížku</h2><p>Knížky se přidávají ve Správě katalogu dole na stránce. Jak bude katalog vypadat plný, ukazuje <a href="?ukazka">ukázková knihovna</a>.</p></div>`
    : !videt.length ? `${hledejVsude()}<div class="empty"><h2>Tomuhle nic neodpovídá</h2><p>Zkus jiný žánr nebo kratší hledaný text, případně zrušit filtry.</p></div>`
    : hledejVsude() + {police, karty, seznam, prani}[pohled]();
}
const hledejVsude = () => jinde ? `<p class="jinde">Jinde odpovídá ještě ${knizek(jinde)}. <button data-vsude>Hledat všude</button></p>` : '';
const prepinac = (typ, je, h) => h.map(([v, t, n]) => `<button data-${typ}="${esc(v)}" aria-pressed="${v === je}">${esc(t)}${n === undefined ? '' : ` <small>${n}</small>`}</button>`).join('');
function moznosti(select, vse, hodnoty) {
  const byla = select.value, h = [...new Set(hodnoty.filter(Boolean))].sort(cs);
  select.innerHTML = `<option value="">${vse}</option>` + h.map(x => `<option>${esc(x)}</option>`).join('');
  select.value = h.includes(byla) ? byla : '';
  select.closest('label').hidden = !h.length;
}
function nastav(data) {
  knihy = data.filter(k => k && k.id && k.nazev); chyba = '';
  prepni(pohled);
}
function prepni(p) {
  pohled = p;
  const jePrani = p === 'prani', d = domacnosti();
  if (dom && !d.includes(dom)) dom = DOMACNOSTI[0];
  const tady = knihy.filter(k => !k.prani && (!dom || k.domacnost === dom)), mist = dom ? [...new Set(tady.map(knihovnaK))].sort((a, b) => (a === NEZARAZENE) - (b === NEZARAZENE) || cs(a, b)) : [];
  if (!mist.includes(knihovna)) knihovna = '';
  // Přání jsou společná pro všechny domácnosti, žádná proto není vybraná.
  $('domacnosti').innerHTML = prepinac('dom', jePrani ? null : dom, [...d.map(x => [x, x]), ['', 'Všude']]);
  $('knihovny').hidden = jePrani || !mist.some(x => x !== NEZARAZENE);
  $('knihovny').innerHTML = prepinac('knihovna', knihovna, [['', 'Všechny knihovny', tady.length], ...mist.map(x => [x, x, tady.filter(k => knihovnaK(k) === x).length])]);
  const v = vyber = jePrani ? knihy.filter(k => k.prani) : tady.filter(k => !knihovna || knihovnaK(k) === knihovna);
  moznosti($('f-zanr'), 'Všechny', v.flatMap(k => k.zanr || []));
  moznosti($('f-misto'), 'Všechny', knihovna && !jePrani ? v.map(k => (k.umisteni || '').split(', ')[1]) : []);
  kresli();
}

function vyberMisto(d, k = '') {
  dom = d; knihovna = k; pref.set('domacnost', dom); pref.set('knihovna', knihovna);
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (pohled === 'prani') pref.set('pohled', pohled = 'police');
  prepni(pohled);
}

function detail(id) {
  const d = $('detail'), k = knihy.find(x => x.id === id);
  if (!k) { if (d.open) d.close(); return; }
  const i = videt.indexOf(k), serie = k.serie ? knihy.filter(x => x.serie === k.serie).sort((a, b) => (a.dil || 0) - (b.dil || 0)) : [];
  const radky = [['Domácnost', k.domacnost], ['Kde stojí', k.umisteni], ['Čtení', STAV[k.stav]], ['Naše hodnocení', k.hodnoceni && `${k.hodnoceni} z 10`], ['Žánr', (k.zanr || []).join(', ')], ['Věk', k.vek && `od ${k.vek} let`],
    ['Počet stran', k.stran], ['Ilustrace', k.ilustrator], ['Vydavatel', k.vydavatel], ['Rok vydání', k.rok], ['Jazyk', k.jazyk], ['ISBN', k.isbn]].filter(r => r[1]);
  d.innerHTML = `<div class="bar"><button data-jdi="${esc(videt[i - 1]?.id)}" ${i > 0 ? '' : 'disabled'}>Předchozí</button><button data-jdi="${esc(videt[i + 1]?.id)}" ${i >= 0 && i < videt.length - 1 ? '' : 'disabled'}>Další</button>
    ${window.sprava?.zapnuta ? `${k.prani ? `<button class="main" data-mame="${esc(k.id)}">Už ji máme</button>` : ''}<button data-uprav="${esc(k.id)}">Upravit</button>` : ''}<button class="end" data-zavri>Zavřít</button></div>
  <div class="det"><div>${obal(k)}</div><div>
    <div><h2 id="d-nazev">${esc(k.nazev)}</h2>${k.autor ? `<p class="aut">${esc(k.autor)}</p>` : ''}${k.original && k.original !== k.nazev ? `<p class="sub">V originále ${esc(k.original)}</p>` : ''}${k.prani ? '<p class="sub"><span class="tag">Na seznamu přání</span></p>' : k.pujceno ? '<p class="sub"><span class="tag">Teď je půjčená</span></p>' : ''}</div>
    ${k.popis ? `<p class="pre">${esc(k.popis)}</p>` : ''}
    <dl>${radky.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
    ${serie.length ? `<div><h3>${esc(k.serie)}</h3><ul class="serie">${serie.map(x => `<li>${x === k ? `<b>${x.dil ? +x.dil + '. ' : ''}${esc(x.nazev)}</b>` : `<a href="#${esc(x.id)}">${x.dil ? +x.dil + '. ' : ''}${esc(x.nazev)}</a>`}${x.prani ? ' (přejeme si)' : x.domacnost && x.domacnost !== k.domacnost ? ` (${esc(x.domacnost)})` : ''}</li>`).join('')}</ul></div>` : ''}
    ${k.poznamka ? `<div><h3>Poznámka</h3><p class="pre">${esc(k.poznamka)}</p></div>` : ''}
    ${web(k.odkaz) ? `<p><a href="${esc(web(k.odkaz))}" target="_blank" rel="noopener">Víc o knížce</a></p>` : ''}
  </div></div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
const zHashe = () => {
  if (location.hash === '#prani') prepni('prani');   // odkaz přímo na seznam přání
  detail(decodeURIComponent(location.hash.slice(1)));
};
const jdi = id => { location.hash = id; };

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { pref.set('pohled', b.dataset.view); if (location.hash) history.replaceState(null, '', location.pathname + location.search); prepni(b.dataset.view); });
// Po překreslení se tlačítko vrátí do fokusu, aby šlo přepínat i klávesnicí.
for (const [i, klic, akce] of [['domacnosti', 'dom', v => vyberMisto(v)], ['knihovny', 'knihovna', v => vyberMisto(dom, v)]]) $(i).onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  akce(b.dataset[klic]); $(i).querySelector('[aria-pressed=true]')?.focus();
};
$('filtry').addEventListener('input', kresli);
$('filtry').addEventListener('reset', () => setTimeout(kresli));
$('filtry').addEventListener('submit', e => e.preventDefault());
$('obsah').addEventListener('click', e => { if (e.target.closest('a')) return; if (e.target.closest('[data-vsude]')) return vyberMisto(''); const x = e.target.closest('[data-id]'); if (x) jdi(x.dataset.id); });
// Přednost mají knížky, které jsou doma a ještě nejsou přečtené.
$('losuj').onclick = () => {
  const doma = videt.filter(k => !k.pujceno), nove = doma.filter(k => k.stav !== 'prectena'), z = [nove, doma, videt].find(x => x.length);
  jdi(z[Math.floor(Math.random() * z.length)].id);
};
$('detail').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (e.target === $('detail') || b?.hasAttribute('data-zavri')) $('detail').close();
  else if (b?.dataset.jdi) jdi(b.dataset.jdi);
  else if (b?.dataset.mame) { const id = b.dataset.mame; $('detail').close(); window.sprava.mame(id); }
  else if (b?.dataset.uprav) { const id = b.dataset.uprav; $('detail').close(); window.sprava.formular(id); }
});
$('detail').addEventListener('close', () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); });
$('detail').addEventListener('keydown', e => { const i = {ArrowLeft: 0, ArrowRight: 1}[e.key]; if (i !== undefined) $('detail').querySelectorAll('[data-jdi]')[i].click(); });
addEventListener('hashchange', zHashe);
$('kopie').onclick = async () => {
  const t = videt.map(k => `${k.autor ? k.autor + ': ' : ''}${k.nazev}${k.serie ? ` (${dilu(k)})` : ''}`).join('\n');
  try { await navigator.clipboard.writeText(t); $('stav').textContent = `Zkopírováno: ${knizek(videt.length)}`; }
  catch { $('stav').textContent = 'Kopírování prohlížeč nepovolil.'; }
};

$('ukazka').hidden = !DEMO; $('sprava').hidden = DEMO;
const nacteno = fetch(DEMO ? 'ukazka.json' : 'knihy.json', {cache: 'no-cache'})
  .then(r => { if (!r.ok) throw new Error(`Server odpověděl ${r.status}.`); return r.json(); })
  .then(d => { nastav(d); if (location.hash) zHashe(); })
  .catch(e => { chyba = `Zkus stránku načíst znovu. ${e.message}`; kresli(); });
