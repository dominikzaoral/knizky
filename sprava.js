'use strict';
// Úpravy přímo na stránce: ukládají se jako commit do repozitáře přes GitHub API.
// Klíč zadává správce ve svém prohlížeči, v kódu ani v repozitáři není.
{
  const REPO = 'dominikzaoral/knizky', API = `https://api.github.com/repos/${REPO}/contents/`;
  // Bez tohoto by GitHub k úpravě veřejně připsal skutečný e-mail z účtu.
  const KDO = {name: 'dominikzaoral', email: '277665516+dominikzaoral@users.noreply.github.com'}, PODPIS = {author: KDO, committer: KDO};
  let klic = pref.get('klic') || '', docasny = '';
  const u = $('uprava');
  const s = window.sprava = {zapnuta: false, formular};

  async function api(cesta, volby = {}) {
    let r;
    try { r = await fetch(API + cesta, {cache: 'no-store', ...volby, headers: {Accept: 'application/vnd.github+json', Authorization: `Bearer ${docasny || klic}`}}); }
    catch { throw new Error('Nejde se spojit s GitHubem. Zkontroluj připojení.'); }
    if (r.ok) return r.json();
    const e = new Error({401: 'Klíč neplatí nebo vypršel.', 403: 'Klíč nemá právo zapisovat do repozitáře.', 404: 'Klíč nevidí repozitář s katalogem.'}[r.status] || `GitHub odpověděl chybou ${r.status}.`);
    e.status = r.status; throw e;
  }
  const doB64 = t => { let x = ''; for (const c of new TextEncoder().encode(t)) x += String.fromCharCode(c); return btoa(x); };
  const zB64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
  async function cti() { const f = await api('knihy.json?ref=main'); return {sha: f.sha, data: JSON.parse(zB64(f.content))}; }

  // Změna se vždy aplikuje na čerstvý stav, aby nepřepsala úpravu z jiného zařízení.
  async function uloz(zmena, zprava) {
    for (let pokus = 0; ; pokus++) {
      const {sha, data} = await cti(), nova = zmena(data);
      try {
        await api('knihy.json', {method: 'PUT', body: JSON.stringify({message: zprava, sha, branch: 'main', ...PODPIS, content: doB64(JSON.stringify(nova, null, 1) + '\n')})});
        return nastav(nova);
      } catch (e) { if (e.status !== 409 || pokus) throw e; }
    }
  }

  function zapni(data) { s.zapnuta = true; $('nova').hidden = false; $('sprava').textContent = 'Ukončit správu'; if (data) nastav(data); }
  function vypni() { s.zapnuta = false; klic = docasny = ''; pref.set('klic', null); $('nova').hidden = true; $('sprava').textContent = 'Správa katalogu'; $('stav').textContent = 'Klíč je z prohlížeče smazaný.'; }

  function prihlaseni(chyba = '') {
    u.innerHTML = `<form class="form" id="p-form"><h2 id="u-nadpis">Správa katalogu</h2>
      <p>Upravovat může jen ten, kdo má klíč k repozitáři na GitHubu.</p>
      <ol><li>Na GitHubu otevři <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">nový fine-grained token</a>.</li>
      <li>Repository access: Only select repositories, vyber ${REPO.split('/')[1]}.</li><li>Permissions: Contents, Read and write.</li><li>Token zkopíruj sem.</li></ol>
      <label>Klíč (token)<input id="p-klic" type="password" autocomplete="off" required></label>
      <label class="check"><input id="p-pamatuj" type="checkbox"> Zapamatovat na tomto zařízení</label>
      <p class="err" role="alert">${esc(chyba)}</p>
      <div class="foot"><button class="main">Zapnout správu</button><button type="button" data-zrus>Zrušit</button></div></form>`;
    if (!u.open) u.showModal();
    $('p-form').onsubmit = async e => {
      e.preventDefault();
      const b = e.submitter || u.querySelector('.main'), pamatuj = $('p-pamatuj').checked;
      docasny = $('p-klic').value.trim(); b.disabled = true;
      try { const {data} = await cti(); klic = docasny; docasny = ''; pref.set('klic', pamatuj ? klic : null); u.close(); zapni(data); $('stav').textContent = 'Správa je zapnutá.'; }
      catch (x) { docasny = ''; u.querySelector('.err').textContent = x.message; b.disabled = false; }
    };
  }

  const pole = (id, popis, h, typ = 'text', dalsi = '') => `<label>${popis}<input id="u-${id}" type="${typ}" value="${esc(Array.isArray(h[id]) ? h[id].join(', ') : h[id])}" ${dalsi}></label>`;
  const cislo = (id, popis, h, min, max) => pole(id, popis, h, 'number', `min="${min}" max="${max}" inputmode="numeric"`);
  const slug = t => bez(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kniha';
  const dnes = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

  // Open Library: volně dostupná databáze, české knihy zná jen některé.
  async function podleIsbn(isbn) {
    if (!/^(\d{9}[\dXx]|\d{13})$/.test(isbn)) throw new Error('ISBN má 10 nebo 13 číslic.');
    let d;
    try { d = await (await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`)).json(); }
    catch { throw new Error('Databáze knih neodpovídá, vyplň údaje ručně.'); }
    const k = d[`ISBN:${isbn}`];
    if (!k) throw new Error('Tuhle knížku databáze nezná, vyplň údaje ručně.');
    return {nazev: k.title, autor: (k.authors || []).map(a => a.name.replace(/\.(?=\p{L})/gu, '. ')).join(', '), vydavatel: (k.publishers || []).map(p => p.name).join(', '),
      rok: (k.publish_date || '').match(/\d{4}/)?.[0], stran: k.number_of_pages || (k.pagination || '').match(/\d+/)?.[0]};
  }

  function formular(id) {
    const k = knihy.find(x => x.id === id) || {}, nova = !k.id;
    const vyber = (id, popis, moznosti, je) => `<label>${popis}<select id="u-${id}">${moznosti.map(([v, t]) => `<option value="${v}" ${je === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    u.innerHTML = `<form class="form" id="u-form"><h2 id="u-nadpis">${nova ? 'Nová knížka' : esc(k.nazev)}</h2>
      <div class="isbn">${pole('isbn', 'ISBN (číslo u čárového kódu)', k, 'text', 'inputmode="numeric"')}<button type="button" id="u-nacti">Doplnit údaje</button></div>
      <p id="u-info" role="status"></p>
      <div class="grid">${pole('nazev', 'Název', k, 'text', 'required')}${pole('autor', 'Autor (víc oddělit čárkou)', k)}${pole('original', 'Původní název', k)}</div>
      <div class="grid">${pole('serie', 'Série', k)}${cislo('dil', 'Díl', k, 1, 999)}${pole('zanr', 'Žánr (oddělené čárkou)', k)}${cislo('vek', 'Věk od', k, 1, 99)}</div>
      <div class="grid">${pole('vydavatel', 'Vydavatel', k)}${cislo('rok', 'Rok vydání', k, 0, 2100)}${cislo('stran', 'Počet stran', k, 1, 9999)}${pole('jazyk', 'Jazyk', k)}${pole('ilustrator', 'Ilustrace', k)}</div>
      <div class="grid">${vyber('stav', 'Čtení', [['', 'Neuvedeno'], ...Object.entries(STAV)], k.stav || '')}${cislo('hodnoceni', 'Hodnocení 1–10', k, 1, 10)}
      ${vyber('velikost', 'Výška knížky', [['mala', 'Malá'], ['stredni', 'Střední'], ['velka', 'Velká']], k.velikost || 'stredni')}${pole('domacnost', 'Domácnost', nova ? {domacnost: dom || DOMACNOSTI[0]} : k, 'text', 'list="u-domy"')}<datalist id="u-domy">${domacnosti().map(x => `<option value="${esc(x)}">`).join('')}</datalist>${pole('umisteni', 'Knihovna, police', k, 'text', 'list="u-mista" placeholder="Pracovna, vyšší police"')}<datalist id="u-mista">${[...new Set(knihy.map(x => x.umisteni).filter(Boolean))].sort(cs).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <label>Popis<textarea id="u-popis" rows="4">${esc(k.popis)}</textarea></label>
      <label>Poznámka (uvidí ji každý)<textarea id="u-poznamka" rows="2">${esc(k.poznamka)}</textarea></label>
      <div class="grid">${pole('odkaz', 'Odkaz na stránku knížky', k, 'url', 'placeholder="https://" pattern="https://.*"')}<label>Fotka obálky<input id="u-soubor" type="file" accept="image/*"></label></div>
      <label class="check"><input id="u-prani" type="checkbox" ${(nova ? pohled === 'prani' : k.prani) ? 'checked' : ''}> Je na seznamu přání, zatím ji nemáme</label>
      <label class="check"><input id="u-pujceno" type="checkbox" ${k.pujceno ? 'checked' : ''}> Knížka je teď půjčená</label>
      <p class="err" role="alert"></p>
      <div class="foot"><button class="main">Uložit</button><button type="button" data-zrus>Zrušit</button>${nova ? '' : '<button type="button" class="del" id="u-smaz">Smazat knížku</button>'}</div></form>`;
    if (!u.open) u.showModal();
    u.scrollTop = 0;
    const cisteIsbn = () => $('u-isbn').value.replace(/[\s-]/g, '').toUpperCase();
    $('u-nacti').onclick = async e => {
      const b = e.target; b.disabled = true; $('u-info').textContent = 'Hledám…';
      try {
        const d = await podleIsbn(cisteIsbn()); let n = 0;
        for (const i in d) if (d[i] && !$('u-' + i).value) { $('u-' + i).value = d[i]; n++; }
        $('u-info').textContent = n ? 'Prázdná pole jsou doplněná, zkontroluj je.' : 'Nic nového k doplnění.';
      } catch (x) { $('u-info').textContent = x.message; }
      b.disabled = false;
    };
    const tlacitka = v => u.querySelectorAll('button').forEach(b => { b.disabled = v; });
    const proved = async akce => {
      const err = u.querySelector('.err'); err.textContent = ''; tlacitka(true); $('stav').textContent = 'Ukládám…';
      try { await akce(); u.close(); $('stav').textContent = 'Uloženo. Ostatním se změna ukáže asi za minutu.'; }
      catch (x) { err.textContent = `Neuloženo. ${x.message}`; $('stav').textContent = ''; tlacitka(false); }
    };
    $('u-form').onsubmit = e => { e.preventDefault(); proved(async () => {
      const v = i => $('u-' + i).value.trim(), z = {isbn: cisteIsbn()};
      for (const i of ['nazev', 'autor', 'original', 'serie', 'vydavatel', 'jazyk', 'ilustrator', 'stav', 'velikost', 'domacnost', 'umisteni', 'popis', 'poznamka', 'odkaz']) z[i] = v(i);
      for (const i of ['dil', 'vek', 'rok', 'stran', 'hodnoceni']) z[i] = v(i) ? +v(i) : '';
      z.zanr = v('zanr').split(',').map(x => x.trim()).filter(Boolean);
      z.prani = $('u-prani').checked;
      z.pujceno = !z.prani && $('u-pujceno').checked;
      if (z.prani) z.domacnost = z.umisteni = ''; else z.domacnost ||= DOMACNOSTI[0];
      const soubor = $('u-soubor').files[0];
      if (soubor) z.foto = await nahrajFotku(soubor, slug(z.nazev));
      await uloz(data => {
        const i = nova ? -1 : data.findIndex(x => x.id === k.id);
        if (!nova && i < 0) throw new Error('Knížku mezitím někdo smazal.');
        let cil = nova ? {id: slug(z.nazev), pridano: dnes()} : {...data[i]};
        for (let n = 2; nova && data.some(x => x.id === cil.id); n++) cil.id = `${slug(z.nazev)}-${n}`;
        if (cil.prani && !z.prani) cil.pridano = dnes();
        Object.assign(cil, z);
        for (const p in cil) if (cil[p] === '' || cil[p] === false || (Array.isArray(cil[p]) && !cil[p].length)) delete cil[p];
        return nova ? [...data, cil] : data.map((x, j) => j === i ? cil : x);
      }, `${nova ? 'Přidána' : 'Upravena'} knížka: ${z.nazev}`);
      // Nová knížka má být po uložení vidět, i když patří jinam, než je zrovna vybráno.
      if (nova && z.prani) prepni('prani');
      else if (nova) vyberMisto(dom && z.domacnost, knihovna === knihovnaK(z) ? knihovna : '');
    }); };
    if (!nova) $('u-smaz').onclick = e => {
      if (!e.target.dataset.jiste) { e.target.dataset.jiste = 1; e.target.textContent = 'Opravdu smazat?'; return; }
      proved(() => uloz(data => data.filter(x => x.id !== k.id), `Smazána knížka: ${k.nazev}`));
    };
  }

  // Z přání do knihovny na jedno kliknutí.
  s.mame = async id => {
    const nazev = knihy.find(k => k.id === id)?.nazev; $('stav').textContent = 'Ukládám…';
    try {
      await uloz(data => data.map(k => { if (k.id !== id) return k; const {prani, ...x} = k; return {...x, domacnost: dom || DOMACNOSTI[0], pridano: dnes()}; }), `Do knihovny: ${nazev}`);
      $('stav').textContent = `${nazev} je v knihovně. Ostatním se změna ukáže asi za minutu.`;
    } catch (x) { $('stav').textContent = `Neuloženo. ${x.message}`; }
  };

  // Zmenšení přes canvas zároveň odstraní údaje o místě a přístroji z fotky.
  async function nahrajFotku(soubor, jmeno) {
    let o;
    try { o = await createImageBitmap(soubor); } catch { throw new Error('Fotku nejde přečíst, zkus JPG nebo PNG.'); }
    const m = Math.min(1, 900 / Math.max(o.width, o.height)), c = document.createElement('canvas');
    c.width = Math.round(o.width * m); c.height = Math.round(o.height * m);
    c.getContext('2d').drawImage(o, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', .82), cesta = `fotky/${jmeno}-${Date.now().toString(36)}.jpg`;
    await api(cesta, {method: 'PUT', body: JSON.stringify({message: `Fotka: ${jmeno}`, branch: 'main', ...PODPIS, content: data.split(',')[1]})});
    nahledy[cesta] = data;
    return cesta;
  }

  u.addEventListener('click', e => { if (e.target.closest('[data-zrus]')) u.close(); });
  $('sprava').onclick = () => s.zapnuta ? vypni() : prihlaseni();
  $('nova').onclick = () => formular();
  if (klic && !DEMO) nacteno.then(cti).then(({data}) => zapni(data)).catch(e => { if (e.status === 401) { klic = ''; pref.set('klic', null); } $('stav').textContent = `Správa se nezapnula. ${e.message}`; });
}
