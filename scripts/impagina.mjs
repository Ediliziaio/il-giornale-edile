// Impaginazione delle pagine statiche: testata, menu, piè di pagina, prima
// pagina, sezioni e colonne laterali. Si può rilanciare quante volte si vuole:
// legge le schede già presenti nelle pagine (vecchie o nuove), le mette in
// ordine di data e le ridisegna. Non tocca mai il corpo degli articoli, i
// titoli, i meta, i dati strutturati, i moduli e i testi degli annunci.
//
//   node scripts/impagina.mjs          scrive le pagine
//   node scripts/impagina.mjs --prova  dice soltanto quali cambierebbero
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = dirname(dirname(fileURLToPath(import.meta.url)));
const dati = JSON.parse(readFileSync(join(radice, 'scripts/impagina.json'), 'utf8'));
const indice = JSON.parse(readFileSync(join(radice, 'scripts/editorial-navigation.json'), 'utf8'));
const prova = process.argv.includes('--prova');
const CARATTERE = '/assets/fonts/encode-sans-latin-wdth-5.3.1.woff2';

// ---------------------------------------------------------------- utilità
const decod = s => String(s ?? '').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|#x27);/gi, m => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ', '&#39;': "'", '&#x27;': "'" }[m.toLowerCase()])).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const testo = s => decod(String(s ?? '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = (tag, nome) => { const m = String(tag ?? '').match(new RegExp(`\\b${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')); return m ? decod(m[1] ?? m[2]) : ''; };
const slugDi = href => (String(href).match(/articoli\/([\w-]+)\.html/) || [])[1] || '';
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const dataBreve = iso => { const [a, m, g] = iso.slice(0, 10).split('-'); return `${+g} ${MESI[+m - 1]} ${a}`; };
// Dall'apertura di un elemento alla sua chiusura, contando quelli annidati.
function elemento(html, da) {
  const nome = html.slice(da).match(/^<([\w-]+)/)[1];
  const re = new RegExp(`<\\/?${nome}\\b[^>]*>`, 'gi'); re.lastIndex = da;
  for (let n = 0, m; (m = re.exec(html));) { n += m[0][1] === '/' ? -1 : 1; if (!n) return html.slice(da, re.lastIndex); }
  throw new Error(`Elemento non chiuso: ${html.slice(da, da + 80)}`);
}
const trova = (html, re) => { const m = re.exec(html); return m ? elemento(html, m.index) : ''; };

// ---------------------------------------------------------------- articoli
const DICHIARA = /(?:testo (?:di questo articolo )?(?:è stato )?generato con (?:l[’'])?(?:IA|intelligenza artificiale))/i;
const articoli = new Map();
for (const f of readdirSync(join(radice, 'articoli')).filter(f => f.endsWith('.html'))) {
  const html = readFileSync(join(radice, 'articoli', f), 'utf8'), slug = f.slice(0, -5);
  if (/<meta\b[^>]*noindex/i.test(html)) continue;
  const main = html.match(/<main\b[\s\S]*<\/main>/i)?.[0].replace(/<!-- impagina:lato -->[\s\S]*?<!-- \/impagina:lato -->/g, '') || '';
  const corpo = testo(main);
  const pubblicato = html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] || '';
  const foto = main.match(/<img\b[^>]*src="[^"]*(?:editorial-assets|assets\/covers)[^"]*"[^>]*>/i)?.[0] || '';
  // La sezione è quella dell'indice editoriale (stesse regole della build).
  const chiave = s => decod(s).toLowerCase().replace(/&|\be\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const nome = chiave(html.match(/"articleSection"\s*:\s*"([^"]+)"/)?.[1] || ''), via = `/articoli/${f}`;
  const hub = (nome && indice.hubs.find(h => (h.aliases || []).map(chiave).includes(nome))?.path) || indice.articleHubs?.[via] || '';
  const sezione = hub.match(/categoria\/([\w-]+)\.html/)?.[1] || main.match(/href="[^"]*categoria\/([\w-]+)\.html"/)?.[1] || '';
  const descrizione = decod(attr(html.match(/<meta\b[^>]*name="description"[^>]*>/i)?.[0], 'content'));
  articoli.set(slug, {
    slug, sezione, descrizione, pubblicato,
    titolo: testo(main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]),
    foto: attr(foto, 'src').replace(/^(\.\.\/)*\/?/, '/'), fotoAlt: attr(foto, 'alt'), larghezza: attr(foto, 'width') || '1200', altezza: attr(foto, 'height') || '630',
    minuti: corpo.match(/(\d+) min(?:uti)?\b/)?.[1] || '',
    dichiaraIA: DICHIARA.test(corpo),
    sponsor: /contenuto sponsorizzato/i.test(corpo.slice(0, 1500)),
  });
}
const nomiSezione = Object.fromEntries(readdirSync(join(radice, 'categoria')).filter(f => f.endsWith('.html')).map(f => [f.slice(0, -5), testo(readFileSync(join(radice, 'categoria', f), 'utf8').match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])]));
const tema = a => (a.sezione === 'energia-rinnovabili' && !a.sponsor && dati.temi.find(t => new RegExp(t.slug).test(a.slug))?.nome) || '';
const etichetta = a => a.etichetta || tema(a) || dati.etichette[nomiSezione[a.sezione]] || nomiSezione[a.sezione] || '';
const fotoPulita = a => a.foto && a.foto !== '/' && !dati.copertineConTitolo.some(p => a.foto.startsWith(p));

// ---------------------------------------------------------------- schede
function leggiSchede(html, base) {
  const trovate = new Map();
  for (const m of html.matchAll(/<article\b[^>]*>/gi)) {
    const pezzo = elemento(html, m.index);
    const link = pezzo.match(/<h[23]\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const slug = link && slugDi(link[1]);
    if (!slug || !articoli.has(slug)) continue;
    aggiungi(trovate, slug, { href: link[1], titolo: testo(link[2]), sommario: testo(pezzo.match(/<p class="(?:card-excerpt|standfirst)">([\s\S]*?)<\/p>/i)?.[1]), minuti: testo(pezzo).match(/(\d+) min\b/)?.[1], extra: m[0].replace(/^<article|>$|\bclass="[^"]*"/gi, '').trim(), scheda: /class="card/.test(m[0]), ia: DICHIARA.test(testo(pezzo)) });
  }
  return trovate;
}
function aggiungi(mappa, slug, s) {
  const a = articoli.get(slug), prima = mappa.get(slug);
  let sommario = s.sommario || '';
  const ia = s.ia || DICHIARA.test(sommario);
  if (!sommario || /…$/.test(sommario)) sommario = a.descrizione;
  // La dichiarazione sull'IA è una scritta di servizio: esce dal riassunto. Se
  // la pagina dell'articolo non la riporta, resta nella riga di servizio.
  sommario = sommario.replace(/^(?:Il )?testo (?:è stato )?generato con (?:l[’'])?(?:IA|intelligenza artificiale)\.\s*/i, '').replace(/^Contenuto sponsorizzato · [^.]+\.\s*/i, '');
  const nuovo = { a, slug, href: s.href, titolo: s.titolo || a.titolo, sommario, minuti: s.minuti || a.minuti, extra: s.extra || '', ia: ia && !a.dichiaraIA, scheda: s.scheda };
  if (!prima || (nuovo.scheda && !prima.scheda)) mappa.set(slug, { ...nuovo, extra: nuovo.extra || prima?.extra || '' });
}
const perData = l => [...l].sort((x, y) => y.a.pubblicato.localeCompare(x.a.pubblicato));

// span: colonne su 12 · modo: '' foto sopra, 'lato' foto a fianco, 'testo'
let implicita = ''; // etichetta già detta dal titolo della sezione: non si ripete
function cella(c, span, modo = 'testo', piu = '') {
  const { a } = c, nome = a.sponsor ? 'Contenuto sponsorizzato' : etichetta(a), conFoto = modo !== 'testo' && fotoPulita(a);
  const classi = ['card', `s-${span}`, conFoto ? (modo === 'lato' ? 'con-foto a-lato' : 'con-foto') : '', a.sponsor ? 'sponsor' : '', piu].filter(Boolean).join(' ');
  const h = piu.includes('apertura') ? 'h2' : 'h3';
  const foto = conFoto ? `<a class="foto" href="${esc(c.href)}" tabindex="-1"><img src="${esc(a.foto)}" alt="${esc(a.fotoAlt)}" width="${a.larghezza}" height="${a.altezza}" ${piu.includes('apertura') ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}></a>\n` : '';
  const riga = [a.pubblicato ? dataBreve(a.pubblicato) : a.data, c.minuti && `${c.minuti} min`, c.ia && 'Testo generato con IA'].filter(Boolean).map(x => `<span>${x}</span>`).join('');
  return `<article class="${classi}"${c.extra ? ' ' + c.extra : ''}>
${foto}<div class="card-body">
${nome && nome !== implicita ? `<span class="cat-mini">${esc(nome)}</span>\n` : ''}<${h}><a href="${esc(c.href)}">${esc(c.titolo)}</a></${h}>
<p class="card-excerpt">${esc(c.sommario)}</p>
<div class="card-meta">${riga}</div>
</div>
</article>`;
}
// Righe sempre piene: la griglia non lascia celle vuote.
function righe(n, max) {
  const r = Math.ceil(n / max), base = Math.floor(n / r), resto = n % r;
  return Array.from({ length: r }, (_, i) => base + (i < resto ? 1 : 0));
}
const inTesto = (l, max = 4, piu = '') => { let i = 0; return righe(l.length, max).flatMap(k => l.slice(i, (i += k)).map(c => cella(c, 12 / k, 'testo', piu))); };
// Elenco lungo in ordine di data: righe con foto di misure diverse alternate a
// righe di solo testo. Una riga ha le foto solo se le hanno tutte le sue celle.
function mosaico(l, larga = true) {
  const misure = larga ? [[5, 4, 3], [4, 4, 4], [3, 4, 5]] : [[6, 6], [4, 4, 4], [7, 5]], perRiga = larga ? 4 : 3;
  const out = []; let i = 0, giro = 0, conFoto = true;
  while (i < l.length) {
    const m = misure[giro % misure.length], tre = l.slice(i, i + m.length);
    if (conFoto && tre.length === m.length && tre.every(c => fotoPulita(c.a))) { tre.forEach((c, k) => out.push(cella(c, m[k], ''))); i += m.length; giro++; conFoto = false; continue; }
    let n = Math.min(perRiga, l.length - i);
    if (l.length - i - n === 1) n = l.length - i <= 5 ? Math.ceil((l.length - i) / 2) : n - 1;
    l.slice(i, i + n).forEach(c => out.push(cella(c, 12 / n))); i += n; conFoto = true;
  }
  return out;
}
const dentro = (nome, fai) => { implicita = nome; const r = fai(); implicita = ''; return r; };
const griglia = (celle, piu = '') => `<div class="card-grid${piu ? ' ' + piu : ''}">\n${celle.join('\n')}\n</div>`;
// Una foto alta a sinistra, il resto impilato a destra.
function conPilastro(l) {
  const i = Math.max(0, l.findIndex(c => fotoPulita(c.a))), capo = l[i], altri = l.filter((_, k) => k !== i);
  if (!fotoPulita(capo.a) || !altri.length) return griglia(inTesto(l));
  return `<div class="pilastro">\n${griglia([cella(capo, 12, '', 'grande')])}\n${griglia(inTesto(altri, altri.length > 3 ? 2 : 1))}\n</div>`;
}
const testaSezione = (id, titolo, ora, link = '') => `<div class="section-head"><h2${id ? ` id="${id}"` : ''}>${esc(titolo)}</h2>${link}<span class="curva" style="--ora:${ora}%" aria-hidden="true"></span></div>`;

// ---------------------------------------------------------------- parti comuni
const VOCI = [['Home', 'index.html'], ['Energia', 'categoria/energia-rinnovabili.html'], ['Guide & Top 5', 'guide.html'], ['Comparatore', 'comparatore/index.html'], ['Bonus & Fisco', 'categoria/bonus-fiscali.html'], ['Normative', 'categoria/normative-cantieri.html'], ['Materiali & Tech', 'categoria/materiali-tecnologie.html'], ['Infissi', 'categoria/serramenti-infissi.html'], ['Mercato', 'categoria/mercato-immobiliare.html']];
const LENTE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
function testata(p) {
  const { pre, casa, iscriviti, file, sezione } = p;
  const voce = ([nome, href]) => {
    const qui = href === file, dentro = !qui && ((sezione && href === `categoria/${sezione}.html`) || (file.startsWith('comparatore/') && href.startsWith('comparatore/')));
    return `<li><a${qui ? ' aria-current="page"' : dentro ? ' class="qui"' : ''} href="${href === 'index.html' ? casa : pre + href}">${esc(nome)}</a></li>`;
  };
  return `<div class="topbar">
<div class="container">
<span class="tb-date" data-tb-date=""></span>
<nav aria-label="Link utili" class="tb-links">
<a href="${pre}chi-siamo.html">Chi siamo</a>
<a href="${pre}diventa-autore.html">Diventa autore</a>
<a href="${pre}contatti.html">Contatti</a>
<a href="${pre}pubblicita.html">Pubblicità</a>
<a href="${pre}feed.xml">RSS</a>
</nav>
</div>
</div>
<header class="masthead">
<div class="container">
<a aria-label="Il Giornale Edile - Home" class="logo" href="${casa}">Il Giornale Edile</a>
<p class="mh-tagline">Fotovoltaico, accumulo e comunità energetiche</p>
<div class="mh-right">
<a class="btn" href="${iscriviti}">Iscriviti gratis</a>
<a class="lente" href="${pre}cerca.html" aria-label="Cerca nel sito">${LENTE}</a>
</div>
</div>
</header>
<nav aria-label="Navigazione principale" class="mainnav">
<div class="container">
<ul>
${VOCI.map(voce).join('\n')}
</ul>
${file === 'cerca.html' ? '' : `<form class="cerca-menu" action="/cerca.html" method="get"><label class="sr-only" for="q-menu">Cerca nel sito</label><input id="q-menu" name="q" type="search" placeholder="Cerca nel sito" autocomplete="off"><button type="submit" aria-label="Avvia la ricerca">${LENTE}</button></form>\n`}</div>
</nav>`;
}
function piede(p, vecchio) {
  const { pre, casa, iscriviti } = p;
  const inFondo = trova(vecchio, /<div class="footer-bottom"/);
  return `<footer class="site-footer">
<div class="container">
<div class="footer-grid">
<div>
<a class="f-logo" href="${casa}">Il Giornale Edile</a>
<p class="f-desc">${trova(vecchio, /<p class="f-desc"/).replace(/^<p[^>]*>|<\/p>$/g, '') || PRESENTAZIONE}</p>
</div>
<nav aria-label="Sezioni del sito">
<h4>Sezioni</h4>
<ul>
${[['Energia & Rinnovabili', 'energia-rinnovabili'], ['Bonus & Fisco', 'bonus-fiscali'], ['Normative & Cantieri', 'normative-cantieri'], ['Materiali & Tecnologie', 'materiali-tecnologie'], ['Mercato & Immobiliare', 'mercato-immobiliare'], ['Serramenti & Infissi', 'serramenti-infissi']].map(([n, h]) => `<li><a href="${pre}categoria/${h}.html">${esc(n)}</a></li>`).join('\n')}
</ul>
</nav>
<nav aria-label="Testata">
<h4>Testata</h4>
<ul>
${[['Chi siamo', 'chi-siamo.html'], ['Diventa autore', 'diventa-autore.html'], ['Contatti', 'contatti.html'], ['Pubblicità', 'pubblicita.html'], ['Feed RSS', 'feed.xml'], ['Mappa del sito', 'sitemap.html']].map(([n, h]) => `<li><a href="${pre}${h}">${n}</a></li>`).join('\n')}
</ul>
</nav>
<div>
<h4>Resta aggiornato</h4>
<p class="f-desc">Iscriviti alla newsletter: bonus, scadenze e norme spiegate in 5 minuti, ogni settimana.</p>
<a class="btn" href="${iscriviti}">Iscriviti gratis</a>
</div>
</div>
${inFondo}
</div>
</footer>`;
}
const PRESENTAZIONE = testo(trova(readFileSync(join(radice, 'index.html'), 'utf8'), /<p class="f-desc"/));

function testaPagina(html) {
  html = html.replace(/[ \t]*<link\b[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\n?/gi, '');
  html = html.replace(/<meta\b[^>]*name="theme-color"[^>]*>/i, m => m.replace(/#C8102E/i, '#0C2145'));
  // L'icona nuova ha un nome nuovo: /assets resta in memoria al browser per un anno.
  html = html.replace(/assets\/favicon\.svg/g, 'assets/favicon-sole.svg');
  // Gli articoli recenti portavano con sé un piccolo foglio di stile proprio.
  html = html.replace(/<style>\s*\.seo-guide\b[\s\S]*?<\/style>\n?/g, '');
  html = html.replace(/<style>\s*\.calc-card\b[\s\S]*?<\/style>\n?/g, ''); // ora in css/comparatore.css
  if (!html.includes(CARATTERE)) html = html.replace(/<link\b[^>]*href="[^"]*css\/style\.css"[^>]*>/i, m => `<link rel="preload" href="${CARATTERE}" as="font" type="font/woff2" crossorigin>\n${m}`);
  return html;
}
// Annunci: si spostano interi, con il loro codice.
function annunci(html) {
  const out = {};
  for (const m of html.matchAll(/<div\b[^>]*data-ad-slot="([^"]+)"[^>]*>/gi)) out[m[1]] ??= elemento(html, m.index);
  return out;
}
const striscia = ads => { const s = [ads['leaderboard-top'], ads['mobile-top']].filter(Boolean); return s.length ? `<div class="striscia-ad">\n${s.join('\n')}\n</div>` : ''; };

// ---------------------------------------------------------------- pagine
function comparatori(pre) {
  const hub = readFileSync(join(radice, 'comparatore/index.html'), 'utf8');
  return dati.comparatoriInEvidenza.map(s => {
    const m = hub.match(new RegExp(`<h3><a href="[^"]*${s}\\.html">([\\s\\S]*?)</a></h3>[\\s\\S]*?<span class="cmp-meta">([^<]*)</span>\\s*</article>`));
    return m && { href: `${pre}comparatore/${s}.html`, nome: testo(m[1]), nota: testo(m[2]) };
  }).filter(Boolean);
}
function creaHome(html, p) {
  const main = trova(html, /<main\b/), ads = annunci(html), schede = leggiSchede(main);
  for (const s of dati.homeSempre) if (!schede.has(s) && articoli.has(s)) aggiungi(schede, s, { href: `articoli/${s}.html` });
  // Un articolo appena uscito entra in prima pagina anche se nessuno ne ha scritto la scheda.
  const ultima = perData(schede.values())[0]?.a.pubblicato || '';
  for (const [s, a] of articoli) if (!schede.has(s) && a.pubblicato >= ultima) aggiungi(schede, s, { href: `articoli/${s}.html` });
  const tutte = perData(schede.values()), usate = new Set();
  const prendi = (l, n = Infinity) => { const r = l.filter(c => !usate.has(c.slug)).slice(0, n); r.forEach(c => usate.add(c.slug)); return r; };
  const campo = tutte.filter(c => tema(c.a));
  // Apertura: il pezzo più recente su fotovoltaico, accumulo o comunità
  // energetiche che abbia una foto senza titolo stampato dentro.
  const [apertura] = prendi(campo.filter(c => fotoPulita(c.a)), 1);
  const seconda = prendi(campo.filter(c => fotoPulita(c.a)), 3), terza = prendi(campo, 4);
  const gruppi = Object.fromEntries(dati.temi.map(t => [t.nome, prendi(campo.filter(c => tema(c.a) === t.nome))]));
  const guide = prendi(tutte.filter(c => dati.homeGuide.includes(c.slug) && !c.a.sponsor));
  const sponsor = prendi(tutte.filter(c => c.a.sponsor));
  const sez = (...s) => prendi(tutte.filter(c => s.includes(c.a.sezione)));
  const energia = sez('energia-rinnovabili'), normative = sez('normative-cantieri'), infissi = sez('serramenti-infissi'), altro = prendi(tutte);
  const newsletter = trova(main, /<section\b[^>]*id="newsletter"/);
  const h1 = main.match(/<h1\b[\s\S]*?<\/h1>/i)[0];
  const acc = gruppi['Accumulo'], cer = gruppi['Comunità energetiche'];
  // Accumulo: due foto e, nella terza colonna, le altre schede una sull'altra.
  const accumulo = dentro('Accumulo', () => {
    const foto = acc.filter(c => fotoPulita(c.a)).slice(0, 2), altri = acc.filter(c => !foto.includes(c));
    if (foto.length < 2 || !altri.length || altri.length > 4) return griglia(mosaico(acc));
    return `<div class="pilastro terzi">\n${griglia(foto.map(c => cella(c, 6, '')))}\n${griglia(inTesto(altri, 1))}\n</div>`;
  });
  const cmp = comparatori('');
  return html.replace(main, () => `<main id="contenuto">
${h1}
<section aria-label="Articolo di apertura" class="container blocco-apertura">
${griglia([cella(apertura, 12, 'lato', 'apertura')])}
</section>
<section aria-labelledby="ultimi" class="section container">
${testaSezione('ultimi', 'Ultimi articoli', 33)}
${griglia([...seconda.map((c, i) => cella(c, [5, 4, 3][i], '')), ...inTesto(terza)])}
</section>
<div class="container">${striscia(ads)}</div>
<div class="section container layout-main">
<div>
<section aria-labelledby="fotovoltaico">
${testaSezione('fotovoltaico', 'Fotovoltaico', 40)}
${dentro('Fotovoltaico', () => griglia(mosaico(gruppi['Fotovoltaico'], false)))}
</section>
</div>
<aside class="sidebar">
${ads['sidebar-halfpage'] || ''}
${newsletter}
<section aria-labelledby="piu-letti" class="widget">
<h3 class="w-title" id="piu-letti">Guide da consultare</h3>
<ul class="rank-list">
${dati.homeDaConsultare.filter(([s]) => articoli.has(s) && !usate.has(s)).map(([s, t]) => `<li><a href="articoli/${s}.html">${esc(t)}</a></li>`).join('\n')}
<li><a href="guide.html">Tutte le guide e le Top 5</a></li>
</ul>
</section>
${ads['sidebar-rect'] || ''}
</aside>
</div>
<section aria-labelledby="accumulo" class="section container">
${testaSezione('accumulo', 'Accumulo', 47)}
${accumulo}
</section>
<section aria-labelledby="comunita-energetiche" class="section container">
${testaSezione('comunita-energetiche', 'Comunità energetiche', 53)}
${dentro('Comunità energetiche', () => conPilastro(cer))}
</section>
<div class="container coppia">
${ads.infeed || ''}
<section aria-labelledby="comparatori" class="fascia">
<h2 id="comparatori">Comparatori</h2>
<ul>
${cmp.map(c => `<li><a href="${c.href}">${esc(c.nome)}</a><span>${esc(c.nota)}</span></li>`).join('\n')}
<li><a href="comparatore/index.html">Tutti i comparatori</a></li>
</ul>
</section>
</div>
<section aria-labelledby="energia" class="section container">
${testaSezione('energia', 'Energia & Rinnovabili', 59, '<a class="more" href="categoria/energia-rinnovabili.html">Tutte le news</a>')}
${dentro('Energia', () => conPilastro(energia))}
</section>
<section aria-labelledby="sponsorizzati" class="section container">
${testaSezione('sponsorizzati', 'Contenuti sponsorizzati', 65)}
${griglia(sponsor.map((c, i, l) => cella(c, l.length % 3 && i >= l.length - (l.length % 3) ? 12 / (l.length % 3) : 4, 'lato')))}
</section>
<section aria-labelledby="normative" class="section container">
${testaSezione('normative', 'Normative & Cantieri', 71, '<a class="more" href="categoria/normative-cantieri.html">Tutte le news</a>')}
${dentro('Normative', () => griglia([...normative.slice(0, 2).map(c => cella(c, 6, 'testo', 'grande')), ...inTesto(normative.slice(2), 3)]))}
</section>
<section aria-labelledby="casa" class="section container">
${testaSezione('casa', 'Bonus, materiali e mercato', 78)}
${griglia(inTesto(altro, 3))}
</section>
<div class="container due-colonne">
<section aria-labelledby="guide" class="section">
${testaSezione('guide', 'Guide & Top 5', 86, '<a class="more" href="guide.html">Tutte le guide</a>')}
${griglia(inTesto(guide, 1))}
</section>
<section aria-labelledby="serramenti" class="section">
${testaSezione('serramenti', 'Serramenti & Infissi', 100, '<a class="more" href="categoria/serramenti-infissi.html">Tutte le news</a>')}
${dentro('Infissi', () => griglia(inTesto(infissi, 1)))}
</section>
</div>
</main>`);
}
// «Nuovo approfondimento» e «Nuova guida pratica» erano schede fuori elenco.
function fuoriElenco(main, schede) {
  return [...main.matchAll(/<section class="container"[^>]*>/gi)].map(m => {
    const pezzo = elemento(main, m.index), link = pezzo.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/), slug = link && slugDi(link[1]);
    if (!slug || !articoli.has(slug)) return '';
    const invito = /^(Leggi|Scopri|Apri)\b/.test(testo(link[2]));
    if (!schede.has(slug)) aggiungi(schede, slug, { href: link[1], titolo: invito ? '' : testo(link[2]), sommario: testo([...pezzo.matchAll(/<p>([\s\S]*?)<\/p>/g)].filter(x => !x[1].includes('<a ')).at(-1)?.[1]) });
    return pezzo;
  }).filter(Boolean);
}
function creaSezione(html, p) {
  const main = trova(html, /<main\b/), ads = annunci(html), schede = leggiSchede(main);
  const senza = s => s.replace(/\sstyle="[^"]*"/g, '');
  fuoriElenco(main, schede);
  const lista = perData(schede.values()), i = lista.findIndex(c => fotoPulita(c.a) && !c.a.sponsor && (!tema(c.a) || p.file.includes('energia')));
  const [capo] = i >= 0 ? lista.splice(i, 1) : [];
  const briciole = senza(trova(main, /<nav\b[^>]*class="breadcrumbs"|<nav\b[^>]*aria-label="Percorso di navigazione"/));
  const h1 = main.match(/<h1\b[\s\S]*?<\/h1>/i)[0], sommario = main.match(/<p class="standfirst">[\s\S]*?<\/p>/)?.[0] || '';
  const percorsi = main.match(/<!-- editorial-reading-paths:start -->[\s\S]*?<!-- editorial-reading-paths:end -->/)?.[0] || '';
  const guide = [...main.replace(percorsi, '').matchAll(/<section\b[^>]*class="cat-guide[^>]*>/gi)].map(m => senza(elemento(main.replace(percorsi, ''), m.index)));
  const prime = capo ? [] : lista.splice(0, 2);
  implicita = p.file.includes('energia') ? '' : dati.etichette[testo(h1)] || testo(h1);
  const nuovo = `<main id="contenuto" class="container sezione">
${briciole}
<header class="testa-pagina">
${h1}
${sommario}
<span class="curva" aria-hidden="true"></span>
</header>
<section aria-label="Articoli della categoria" class="elenco">
${griglia([...(capo ? [cella(capo, 12, 'lato', 'apertura')] : prime.map(c => cella(c, 12 / prime.length, 'testo', 'grande'))), ...mosaico(lista)])}
</section>
${striscia(ads)}
<div class="sezione-guida">
${percorsi}
${guide.join('\n')}
</div>
</main>`;
  implicita = '';
  return html.replace(main, () => nuovo);
}
function creaGuide(html) {
  let main = trova(html, /<main\b/); const vecchio = main, ads = annunci(main), sparse = new Map();
  for (const pezzo of fuoriElenco(main, sparse)) main = main.replace(pezzo, () => '');
  const vecchiaStriscia = trova(main, /<div class="striscia-ad"/); if (vecchiaStriscia) main = main.replace(vecchiaStriscia, () => '');
  for (const [id, ora] of [['top5', 40], ['guidepr', 85]]) {
    const sez = trova(main, new RegExp(`<section\\b[^>]*aria-labelledby="${id}"`)); if (!sez) continue;
    const schede = leggiSchede(sez);
    if (id === 'guidepr') for (const [s, c] of sparse) schede.set(s, c);
    const l = perData(schede.values()), titolo = testo(sez.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)[1]);
    main = main.replace(sez, () => `<section class="section" aria-labelledby="${id}">\n${testaSezione(id, titolo, ora)}\n${griglia(mosaico(l))}\n</section>${id === 'top5' && striscia(ads) ? '\n' + striscia(ads) : ''}`);
  }
  main = main.replace(/\n\s*\n/g, '\n');
  main = main.replace(/<header class="article-head"[^>]*>([\s\S]*?)<\/header>/, (_, x) => `<header class="testa-pagina">${x.trimEnd()}\n<span class="curva" aria-hidden="true"></span>\n</header>`).replace(/(<nav\b[^>]*class="breadcrumbs"[^>]*?)\sstyle="[^"]*"/, '$1');
  return html.replace(vecchio, () => main);
}
function lato(a, p) {
  const stessi = [...articoli.values()].filter(x => x.slug !== a.slug && x.sezione === a.sezione && !x.sponsor).sort((x, y) => y.pubblicato.localeCompare(x.pubblicato));
  const t = tema(a), vicini = [...stessi.filter(x => t && tema(x) === t), ...stessi.filter(x => !t || tema(x) !== t)].slice(0, 6);
  const nome = nomiSezione[a.sezione];
  return `<!-- impagina:lato --><section class="widget altri" aria-label="Altri articoli della sezione">
<p class="w-title"><a href="${p.pre}categoria/${a.sezione}.html">${esc(nome)}</a></p>
<ul class="rank-list">
${vicini.map(x => `<li><a href="${p.pre}articoli/${x.slug}.html">${esc(x.titolo)}</a><span class="rl-cat">${dataBreve(x.pubblicato)}</span></li>`).join('\n')}
</ul>
</section><!-- /impagina:lato -->`;
}
function creaArticolo(html, p) {
  const a = articoli.get(p.file.slice(9, -5)); if (!a) return html;
  html = html.replace(/<!-- impagina:colonna -->[\s\S]*?<!-- \/impagina:colonna -->\n?/g, '').replace(/<!-- impagina:lato -->[\s\S]*?<!-- \/impagina:lato -->\n?/g, '');
  const recente = /<article class="seo-guide/.test(html), extra = lato(a, p);
  if (recente) {
    const art = trova(html, /<article class="seo-guide/);
    html = html.replace(art, () => art.replace(/<\/article>$/, () => `<!-- impagina:colonna --><aside class="sidebar">${extra}</aside><!-- /impagina:colonna -->\n</article>`));
  } else {
    const col = trova(html, /<aside\b[^>]*class="sidebar"/);
    if (col) html = html.replace(col, () => col.replace('>I più letti</h3>', '>Guide da consultare</h3>').replace(/<ol class="rank-list">([\s\S]*?)<\/ol>/, '<ul class="rank-list">$1</ul>').replace(/<\/aside>$/, () => `${extra}\n</aside>`));
  }
  const cor = trova(html, /<section\b[^>]*class="related/);
  if (cor) {
    // I correlati si citano per nome di file; alcuni articoli sono passati ad
    // altre testate (reindirizzamenti in vercel.json): restano con i loro dati.
    const vecchia = trova(cor, /<div class="card-grid/), l = [...cor.matchAll(/<article\b[^>]*>/gi)].map(m => {
      const pezzo = elemento(cor, m.index), link = pezzo.match(/<h[23]\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i), slug = link[1].match(/([\w-]+)\.html$/)?.[1] || '';
      const nome = testo(pezzo.match(/<span class="cat-mini">([\s\S]*?)<\/span>/)?.[1]), righe = testo(pezzo.match(/<div class="card-meta">([\s\S]*?)<\/div>/)?.[1]);
      const x = articoli.get(slug) || { slug, etichetta: dati.etichette[nome] || nome, data: righe.match(/\d+ [a-z]{3} \d{4}/)?.[0] || '', foto: '' };
      return { a: x, slug, href: link[1], titolo: testo(link[2]), sommario: testo(pezzo.match(/<p class="card-excerpt">([\s\S]*?)<\/p>/)?.[1]), minuti: righe.match(/(\d+) min\b/)?.[1], extra: '' };
    });
    if (vecchia && l.length) {
      const foto = l.every(c => fotoPulita(c.a)), nuova = griglia(l.map(c => cella(c, 12 / l.length, foto ? '' : 'testo')));
      html = html.replace(vecchia, () => nuova);
    }
  }
  return html;
}

// ---------------------------------------------------------------- giro
const file = ['', 'categoria', 'articoli', 'comparatore', 'autore'].flatMap(d => existsSync(join(radice, d)) ? readdirSync(join(radice, d)).filter(f => f.endsWith('.html')).map(f => (d ? d + '/' : '') + f) : []);
const cambiati = [];
for (const f of file) {
  const vecchio = readFileSync(join(radice, f), 'utf8');
  if (!vecchio.includes('class="mainnav"') || !vecchio.includes('class="site-footer"')) continue;
  const casa = attr(vecchio.match(/<a\b[^>]*class="logo"[^>]*>/)[0], 'href');
  const pre = casa.startsWith('/') ? '/' : casa.startsWith('../') ? '../' : '';
  const p = { file: f, casa, pre, iscriviti: f === 'index.html' ? '#newsletter' : casa === '/' ? '/#newsletter' : casa + '#newsletter', sezione: f.startsWith('articoli/') ? articoli.get(f.slice(9, -5))?.sezione : '' };
  let html = testaPagina(vecchio);
  // Testata, menu e tutto ciò che stava fra il menu e il contenuto.
  const da = html.search(/<!-- Topbar -->|<div class="topbar"/), menu = html.search(/<nav\b[^>]*class="mainnav"/), aMenu = menu + elemento(html, menu).length, aMain = html.search(/<main\b/);
  const ads = annunci(html), fra = html.slice(aMenu, aMain), sopra = annunci(fra);
  html = html.slice(0, da) + testata(p) + '\n' + html.slice(aMain);
  const vecchioPiede = trova(html, /<footer\b[^>]*class="site-footer"/);
  html = html.replace(vecchioPiede, () => piede(p, vecchioPiede));
  if (sopra['leaderboard-top'] || sopra['mobile-top']) {
    const s = striscia(sopra) + '\n';
    if (f === 'index.html' || f.startsWith('categoria/')) html = html.replace(/<\/main>/, () => s + '</main>'); // riprese qui sotto
    else if (/<div class="article-layout/.test(html)) html = html.replace(/<div class="article-layout/, m => s + m);
    else if (/<article class="seo-guide/.test(html)) html = html.replace(/<nav aria-label="Indice[^>]*>|<aside aria-label="In breve"[^>]*>|<div\b[^>]*data-editorial-body[^>]*>/, m => s + m);
    else if (/<p class="cmp-note"/.test(html)) html = html.replace(/<p class="cmp-note"/, m => s + m);
    else if (f === '404.html') html = html.replace(/<h2>/, m => s + m);
    else html = html.replace(/<\/main>/, () => s + '</main>');
  }
  if (f === 'index.html') html = creaHome(html, p);
  else if (f.startsWith('categoria/')) html = creaSezione(html, p);
  else if (f === 'guide.html') html = creaGuide(html);
  else if (f.startsWith('articoli/')) html = creaArticolo(html, p);
  for (const s of Object.keys(ads)) if (!annunci(html)[s]) throw new Error(`${f}: perso lo spazio pubblicitario ${s}`);
  if (html !== vecchio) { cambiati.push(f); if (!prova) writeFileSync(join(radice, f), html); }
}
console.log(`Impaginazione: ${file.length} pagine lette, ${cambiati.length} ${prova ? 'da aggiornare' : 'aggiornate'}${cambiati.length && cambiati.length < 8 ? ' (' + cambiati.join(', ') + ')' : ''}.`);
