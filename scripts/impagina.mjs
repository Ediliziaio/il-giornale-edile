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
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
// L'anno si scrive solo se non è quello dell'ultimo articolo uscito.
let annoCorrente = '';
const dataBreve = iso => { const [a, m, g] = iso.slice(0, 10).split('-'); return `${+g === 1 ? '1°' : +g} ${MESI[+m - 1]}${a === annoCorrente ? '' : ' ' + a}`; };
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
const spostati = new Set(JSON.parse(readFileSync(join(radice, 'vercel.json'), 'utf8')).redirects.map(r => r.source));
const articoli = new Map();
for (const f of readdirSync(join(radice, 'articoli')).filter(f => f.endsWith('.html'))) {
  const html = readFileSync(join(radice, 'articoli', f), 'utf8'), slug = f.slice(0, -5);
  if (/<meta\b[^>]*noindex/i.test(html) || spostati.has(`/articoli/${f}`)) continue;
  const main = html.match(/<main\b[\s\S]*<\/main>/i)?.[0].replace(/<!-- impagina:(lato|fra|altri) -->[\s\S]*?<!-- \/impagina:\1 -->/g, '') || '';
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
    azienda: (corpo.match(/\b(?:capannon|aziend|stabiliment|industrial)/gi) || []).length > 4,
    sponsor: /contenuto sponsorizzato/i.test(corpo.slice(0, 1500)),
  });
}
annoCorrente = [...articoli.values()].map(a => a.pubblicato).sort().at(-1).slice(0, 4);
const nomiSezione = Object.fromEntries(readdirSync(join(radice, 'categoria')).filter(f => f.endsWith('.html')).map(f => [f.slice(0, -5), testo(readFileSync(join(radice, 'categoria', f), 'utf8').match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])]));
const tema = a => (a.sezione === 'energia-rinnovabili' && !a.sponsor && dati.temi.find(t => new RegExp(t.slug).test(a.slug))?.nome) || '';
const etichetta = a => a.etichetta || tema(a) || dati.etichette[nomiSezione[a.sezione]] || nomiSezione[a.sezione] || '';
const fotoPulita = a => a.foto && a.foto !== '/' && !dati.copertineConTitolo.some(p => a.foto.startsWith(p));
const ritaglio = a => dati.ritagli[a.foto];
const scura = a => dati.fotoScure.some(p => a.foto.startsWith(p));
// Ciò che si può mostrare di un articolo in un elenco: la foto, oppure la parte
// della copertina senza il titolo stampato.
const immagine = a => fotoPulita(a) ? { src: a.foto, w: a.larghezza, h: a.altezza } : ritaglio(a) ? { src: ritaglio(a).file, w: ritaglio(a).w, h: ritaglio(a).h, ritaglio: true } : null;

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

// Le misure di un articolo in un elenco:
//   apertura, tessera  foto e colore accostati, senza spazio fra l'una e l'altro
//   grande             foto larga, titolo grande, riassunto
//   medio              foto e titolo
//   riga               foto piccola di fianco al titolo
//   breve              titolo e data; con il riassunto se c'è posto
let implicita = ''; // sezione già detta dal titolo: non si ripete
function cella(c, forma = 'breve', { piu = '', h = 'h3', estratto = ['apertura', 'grande'].includes(forma), subito = false } = {}) {
  const { a } = c, sezione = a.sponsor ? '' : etichetta(a), f = forma !== 'breve' && immagine(a);
  const classi = ['card', forma, f ? (f.ritaglio ? 'ritaglio' : '') : 'senza-foto', a.sponsor ? 'sponsor' : '', piu].filter(Boolean).join(' ');
  const foto = f ? `<a class="foto" href="${esc(c.href)}" tabindex="-1"><img src="${esc(f.src)}" alt="${esc(a.fotoAlt)}" width="${f.w}" height="${f.h}" ${subito ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}></a>\n` : '';
  const riga = [sezione && sezione !== implicita && `<span class="cat-mini">${esc(sezione)}</span>`, (a.pubblicato || a.data) && `<span>${a.pubblicato ? dataBreve(a.pubblicato) : a.data}</span>`, ['apertura', 'grande'].includes(forma) && c.minuti && `<span>${c.minuti} min</span>`, c.ia && '<span>Testo generato con IA</span>'].filter(Boolean).join('');
  return `<article class="${classi}"${c.extra ? ' ' + c.extra : ''}>
${foto}<div class="card-body">
${a.sponsor ? '<span class="cat-mini">Contenuto sponsorizzato</span>\n' : ''}<${h}><a href="${esc(c.href)}">${esc(c.titolo)}</a></${h}>
${estratto && c.sommario ? `<p class="card-excerpt">${esc(c.sommario)}</p>\n` : ''}<div class="card-meta">${riga}</div>
</div>
</article>`;
}
const celle = (l, forma, opzioni) => l.map(c => cella(c, forma, opzioni)).join('\n');
const dentro = (nome, fai) => { implicita = nome; const r = fai(); implicita = ''; return r; };
const fila = (contenuto, classe) => contenuto ? `<div class="card-grid ${classe}">\n${contenuto}\n</div>` : '';
const conFoto = c => !!immagine(c.a);
const conFotoGrande = c => fotoPulita(c.a);
// L'apertura: una foto larga col titolo sul blu, sotto due pezzi a tessere.
function tessere(capo, due, h = 'h2') {
  const giallo = due[0] ? cella(due[0], 'tessera', { piu: 'sole' }) : '', chiaro = due[1] ? cella(due[1], 'tessera', { piu: 'cielo' }) : '';
  return fila([cella(capo, 'apertura', { h, subito: true, piu: immagine(capo.a)?.ritaglio ? 'stretta' : '' }), giallo, chiaro].filter(Boolean).join('\n'), 'tessere');
}
// Elenco lungo in ordine di data: due larghe, quattro medie, quattro brevi, e
// da capo. Le foto si prendono dalle otto schede successive, così una scheda
// senza foto non lascia mai un buco.
function scorrimento(l) {
  const resto = [...l], out = []; let giro = 0;
  const pesca = (n, buona) => { const r = []; for (let i = 0; i < resto.length && i < 8 && r.length < n; i++) if (buona(resto[i])) { r.push(resto[i]); resto.splice(i--, 1); } if (r.length < n) { resto.unshift(...r); resto.sort((x, y) => y.a.pubblicato.localeCompare(x.a.pubblicato)); return null; } return r; };
  while (resto.length) {
    const tipo = ['quattro', 'brevi', 'due', 'brevi'][giro++ % 4];
    if (tipo === 'due') { const r = pesca(2, conFotoGrande); if (r) { out.push(fila(celle(r, 'grande'), 'due')); continue; } }
    if (tipo === 'quattro' || tipo === 'due') { const r = pesca(4, conFoto) || pesca(3, conFoto) || pesca(2, conFoto); if (r) { out.push(fila(celle(r, 'medio'), r.length === 4 ? 'quattro' : r.length === 3 ? 'tre' : 'due mezze')); continue; } }
    const r = pesca(4, c => !conFoto(c)) || resto.splice(0, resto.length === 5 ? 3 : 4);
    out.push(fila(celle(r, r.every(conFoto) ? 'riga' : 'breve', { estratto: !r.every(conFoto) }), `brevi n${r.length}`));
  }
  return out.filter(Boolean).join('\n');
}
const testaSezione = (id, titolo, link = '') => `<div class="section-head"><h2${id ? ` id="${id}"` : ''}>${esc(titolo)}</h2>${link}</div>`;
const vai = (href, nome) => `<a class="more" href="${href}">${nome}</a>`;

// ---------------------------------------------------------------- parti comuni
const VOCI = [['Home', 'index.html'], ['Energia', 'categoria/energia-rinnovabili.html'], ['Guide & Top 5', 'guide.html'], ['Comparatore', 'comparatore/index.html'], ['Bonus & Fisco', 'categoria/bonus-fiscali.html'], ['Normative', 'categoria/normative-cantieri.html'], ['Materiali & Tech', 'categoria/materiali-tecnologie.html'], ['Infissi', 'categoria/serramenti-infissi.html'], ['Mercato', 'categoria/mercato-immobiliare.html']];
const LENTE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
function testata(p) {
  const { pre, casa, iscriviti, file, sezione } = p;
  const voce = ([nome, href]) => {
    const qui = href === file, dentro = !qui && ((sezione && href === `categoria/${sezione}.html`) || (file.startsWith('comparatore/') && href.startsWith('comparatore/')));
    return `<li><a${qui ? ' aria-current="page"' : dentro ? ' class="qui"' : ''} href="${href === 'index.html' ? casa : pre + href}">${esc(nome)}</a></li>`;
  };
  return `<header class="masthead">
<div class="container">
<a aria-label="Il Giornale Edile - Home" class="logo" href="${casa}">Il Giornale Edile</a>
<p class="mh-tagline">Fotovoltaico, accumulo e comunità energetiche</p>
<div class="topbar">
<span class="tb-date" data-tb-date=""></span>
<nav aria-label="Link utili" class="tb-links">
<a href="${pre}chi-siamo.html">Chi siamo</a>
<a href="${pre}diventa-autore.html">Diventa autore</a>
<a href="${pre}contatti.html">Contatti</a>
<a href="${pre}pubblicita.html">Pubblicità</a>
<a href="${pre}feed.xml">RSS</a>
</nav>
</div>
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
  html = html.replace(/<meta\b[^>]*name="theme-color"[^>]*>/i, m => m.replace(/#C8102E|#0C2145/i, '#FFC629'));
  html = html.replace(/\n?<span class="curva"[^>]*><\/span>/g, ''); // il disegno della curva del giorno non c'è più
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
  // Gli articoli vengono dall'archivio, non da ciò che la pagina mostrava già:
  // uno appena uscito entra da solo. Le schede scritte a mano danno titolo e riassunto.
  for (const s of articoli.keys()) if (!schede.has(s)) aggiungi(schede, s, { href: `articoli/${s}.html` });
  const tutte = perData(schede.values()), usate = new Set();
  const prendi = (l, n = Infinity) => { const r = l.filter(c => !usate.has(c.slug)).slice(0, n); r.forEach(c => usate.add(c.slug)); return r; };
  const notizie = tutte.filter(c => !c.a.sponsor), campo = notizie.filter(c => tema(c.a));
  // Apertura: il pezzo più recente su fotovoltaico, accumulo o comunità
  // energetiche con una foto chiara, che stacchi dal blu.
  const [apertura] = prendi(campo.filter(c => fotoPulita(c.a) && !scura(c.a)), 1), sotto = prendi(notizie.filter(conFotoGrande), 2);
  const sette = prendi(notizie, 7), scala = sette.filter(conFotoGrande).slice(0, 3), ultime = sette.filter(c => !scala.includes(c));
  dati.homeDaConsultare.forEach(([s]) => usate.add(s));
  const diTema = nome => campo.filter(c => tema(c.a) === nome), sez = (...s) => notizie.filter(c => s.includes(c.a.sezione));
  const fv = diTema('Fotovoltaico');
  const conCapo = (l, n) => { const [capo] = prendi(l.filter(conFotoGrande), 1); return [capo, prendi(l, n)]; };
  const [azCapo, azienda] = conCapo(fv.filter(c => c.a.azienda && conFoto(c)), 3);
  const casa = prendi(fv.filter(c => !c.a.azienda && conFotoGrande(c)), 2), casaRighe = prendi(fv.filter(c => !c.a.azienda && conFoto(c)), 3);
  const [accCapo, acc] = conCapo(diTema('Accumulo'), 4), [cerCapo, cer] = conCapo(diTema('Comunità energetiche'), 3);
  const guide = prendi(notizie.filter(c => dati.homeGuide.includes(c.slug)));
  const [enCapo, energia] = conCapo(sez('energia-rinnovabili').filter(c => !tema(c.a)), 3);
  const [norCapo, norme] = conCapo(sez('normative-cantieri'), 9), norFoto = norme.filter(conFoto).slice(0, 4), norBrevi = norme.filter(c => !norFoto.includes(c));
  const sponsor = prendi(tutte.filter(c => c.a.sponsor), 6);
  const newsletter = trova(main, /<section\b[^>]*id="newsletter"/);
  const h1 = main.match(/<h1\b[\s\S]*?<\/h1>/i)[0], cmp = comparatori('');
  // Le altre sezioni, una riga per ciascuna: prima gli articoli con una foto.
  const riga = (id, nome, link, scritta, l) => { const tre = prendi([...l.filter(conFoto), ...l.filter(c => !conFoto(c))], 3); return tre.length ? `<section class="quadro" aria-labelledby="${id}">\n<div class="quadro-nome"><h2 id="${id}"><a href="${link}">${esc(nome)}</a></h2>${vai(link, scritta)}</div>\n${dentro(dati.etichette[nome] || nome, () => celle(tre, 'riga'))}\n</section>` : ''; };
  return html.replace(main, () => `<main id="contenuto">
${h1}
<section aria-label="Articolo di apertura" class="container blocco-apertura">
${tessere(apertura, sotto)}
</section>
<div class="container">${striscia(ads)}</div>
<section aria-labelledby="ultimi" class="section container">
<div class="scala">
${testaSezione('ultimi', 'Ultimi articoli')}
${celle(scala, 'medio')}
</div>
${fila(celle(ultime, 'breve', { estratto: true }), `brevi n${ultime.length}`)}
</section>
<div class="section container layout-main">
<section aria-labelledby="fotovoltaico">
${testaSezione('fotovoltaico', 'Fotovoltaico', vai('categoria/energia-rinnovabili.html', 'Tutti gli articoli'))}
${dentro('Fotovoltaico', () => `${azCapo ? `<h3 class="sotto">Sul tetto dell’azienda</h3>
${fila(cella(azCapo, 'grande', { piu: 'fianco' }), 'una')}
${fila(celle(azienda, 'medio'), 'tre')}` : ''}
${casa.length ? `<h3 class="sotto">Sul tetto di casa</h3>
${fila(celle(casa, 'grande'), 'due')}
${fila(celle(casaRighe, 'riga'), 'tre righe')}` : ''}`)}
</section>
<aside class="sidebar">
${ads['sidebar-halfpage'] || ''}
${newsletter}
<section aria-labelledby="piu-letti" class="widget">
<h3 class="w-title" id="piu-letti">Guide da consultare</h3>
<ul class="rank-list">
${dati.homeDaConsultare.filter(([s]) => articoli.has(s)).map(([s, t]) => `<li><a href="articoli/${s}.html">${esc(t)}</a></li>`).join('\n')}
<li><a href="guide.html">Tutte le guide e le Top 5</a></li>
</ul>
</section>
${ads['sidebar-rect'] || ''}
</aside>
</div>
<section aria-labelledby="accumulo" class="campo sole">
<div class="container">
${dentro('Accumulo', () => `<div class="accumulo-capo">
${testaSezione('accumulo', 'Accumulo')}
${accCapo ? cella(accCapo, 'grande') : ''}
</div>
${fila([celle(acc.filter(conFoto), 'medio'), celle(acc.filter(c => !conFoto(c)), 'breve', { estratto: true })].filter(Boolean).join('\n'), 'quattro')}`)}
</div>
</section>
<section aria-labelledby="comunita-energetiche" class="campo cielo">
<div class="container cer">
${dentro('Comunità energetiche', () => `<div class="cer-elenco">
${testaSezione('comunita-energetiche', 'Comunità energetiche')}
${celle(cer, 'breve', { estratto: true })}
</div>
${cerCapo ? cella(cerCapo, 'grande') : ''}`)}
</div>
</section>
<div class="section container coppia">
<section aria-labelledby="energia">
${testaSezione('energia', 'Energia & Rinnovabili', vai('categoria/energia-rinnovabili.html', 'Tutte le news'))}
${dentro('Energia', () => `${enCapo ? cella(enCapo, 'grande') : ''}
${fila(celle(energia.filter(conFoto), 'riga') + celle(energia.filter(c => !conFoto(c)), 'breve'), 'elenco-fitto')}`)}
</section>
<div class="coppia-lato">
<section aria-labelledby="comparatori" class="fascia">
<h2 id="comparatori">Comparatori</h2>
<ul>
${cmp.map(c => `<li><a href="${c.href}">${esc(c.nome)}</a><span>${esc(c.nota)}</span></li>`).join('\n')}
</ul>
<a class="fascia-tutti" href="comparatore/index.html">Tutti i comparatori</a>
</section>
${ads.infeed || ''}
</div>
</div>
<section aria-labelledby="normative" class="section container">
${testaSezione('normative', 'Normative & Cantieri', vai('categoria/normative-cantieri.html', 'Tutte le news'))}
${dentro('Normative', () => `<div class="norme">
${norCapo ? cella(norCapo, 'grande') : ''}
<div class="norme-foto">
${celle(norFoto, 'riga')}
</div>
<div class="norme-brevi">
${celle(norBrevi, 'breve')}
</div>
</div>`)}
</section>
<section aria-labelledby="sponsorizzati" class="campo crema">
<div class="container">
${testaSezione('sponsorizzati', 'Contenuti sponsorizzati')}
${fila(celle(sponsor, 'riga'), 'tre righe')}
</div>
</section>
<div class="section container quadri">
${riga('bonus', 'Bonus & Fisco', 'categoria/bonus-fiscali.html', 'Tutte le news', sez('bonus-fiscali'))}
${riga('materiali', 'Materiali & Tecnologie', 'categoria/materiali-tecnologie.html', 'Tutte le news', sez('materiali-tecnologie'))}
${riga('serramenti', 'Serramenti & Infissi', 'categoria/serramenti-infissi.html', 'Tutte le news', sez('serramenti-infissi'))}
${riga('mercato', 'Mercato & Immobiliare', 'categoria/mercato-immobiliare.html', 'Tutte le news', sez('mercato-immobiliare'))}
${guide.length ? `<section class="quadro" aria-labelledby="guide">
<div class="quadro-nome"><h2 id="guide"><a href="guide.html">Guide & Top 5</a></h2>${vai('guide.html', 'Tutte le guide')}</div>
${celle(guide.slice(0, 3), 'riga')}
</section>` : ''}
</div>
</main>`.replace('Guide & Top 5</a></h2>', 'Guide &amp; Top 5</a></h2>').replace(/\n{2,}/g, '\n'));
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
  const lista = perData(schede.values()), energia = p.file.includes('energia');
  const estrai = buona => { const i = lista.findIndex(c => !c.a.sponsor && buona(c)); return i < 0 ? null : lista.splice(i, 1)[0]; };
  const capo = estrai(c => conFotoGrande(c) && !scura(c.a) && (energia || !tema(c.a))) || estrai(conFoto) || lista.shift();
  const due = lista.filter(c => !c.a.sponsor && conFoto(c)).slice(0, 2); if (due.length < 2) due.length = 0;
  due.forEach(c => lista.splice(lista.indexOf(c), 1));
  const briciole = senza(trova(main, /<nav\b[^>]*class="breadcrumbs"|<nav\b[^>]*aria-label="Percorso di navigazione"/));
  const h1 = main.match(/<h1\b[\s\S]*?<\/h1>/i)[0], sommario = main.match(/<p class="standfirst">[\s\S]*?<\/p>/)?.[0] || '';
  const percorsi = main.match(/<!-- editorial-reading-paths:start -->[\s\S]*?<!-- editorial-reading-paths:end -->/)?.[0] || '';
  const guide = [...main.replace(percorsi, '').matchAll(/<section\b[^>]*class="cat-guide[^>]*>/gi)].map(m => senza(elemento(main.replace(percorsi, ''), m.index)));
  implicita = energia ? '' : dati.etichette[testo(h1)] || testo(h1);
  // La sezione dell'energia è la più grande: si legge per argomento.
  const gruppi = energia ? [...dati.temi.map(t => t.nome).reverse(), 'Pompe di calore e riscaldamento'].map(n => [n, lista.filter(c => !c.a.sponsor && (tema(c.a) || 'Pompe di calore e riscaldamento') === n)]).concat([['Contenuti sponsorizzati', lista.filter(c => c.a.sponsor)]]).filter(([, l]) => l.length) : [];
  const elenco = gruppi.length ? gruppi.map(([n, l], i) => `<section class="gruppo" aria-labelledby="gruppo-${i + 1}">\n${testaSezione(`gruppo-${i + 1}`, n)}\n${dentro(n, () => scorrimento(l))}\n</section>`).join('\n') : scorrimento(lista);
  const primo = elenco.indexOf('</section>') + 10, ad = striscia(ads);
  const nuovo = `<main id="contenuto" class="sezione">
<div class="testa-pagina">
<div class="container">
${briciole}
<header>
${h1}
${sommario}
</header>
</div>
</div>
<section aria-label="Articoli della categoria" class="container elenco">
${tessere(capo, due)}
${gruppi.length ? `${elenco.slice(0, primo)}\n${ad}\n${elenco.slice(primo)}` : elenco}
</section>
${gruppi.length ? '' : `<div class="container">${ad}</div>`}
<div class="container sezione-guida">
${percorsi}
${guide.join('\n')}
</div>
</main>`.replace(/\n{2,}/g, '\n');
  implicita = '';
  return html.replace(main, () => nuovo);
}
function creaGuide(html) {
  let main = trova(html, /<main\b/); const vecchio = main, ads = annunci(main), sparse = new Map();
  for (const pezzo of fuoriElenco(main, sparse)) main = main.replace(pezzo, () => '');
  const vecchiaStriscia = trova(main, /<div class="striscia-ad"/); if (vecchiaStriscia) main = main.replace(vecchiaStriscia, () => '');
  for (const id of ['top5', 'guidepr']) {
    const sez = trova(main, new RegExp(`<section\\b[^>]*aria-labelledby="${id}"`)); if (!sez) continue;
    const schede = leggiSchede(sez);
    if (id === 'guidepr') for (const [s, c] of sparse) schede.set(s, c);
    const l = perData(schede.values()), titolo = testo(sez.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)[1]);
    main = main.replace(sez, () => `<section class="section" aria-labelledby="${id}">\n${testaSezione(id, titolo)}\n${scorrimento(l)}\n</section>${id === 'top5' && striscia(ads) ? '\n' + striscia(ads) : ''}`);
  }
  main = main.replace(/\n\s*\n/g, '\n');
  main = main.replace(/<header class="article-head"[^>]*>([\s\S]*?)<\/header>/, (_, x) => `<header class="testa-pagina">${x.trimEnd()}\n</header>`).replace(/(<nav\b[^>]*class="breadcrumbs"[^>]*?)\sstyle="[^"]*"/, '$1');
  return html.replace(vecchio, () => main);
}
const scheda = (x, pre) => ({ a: x, slug: x.slug, href: `${pre}articoli/${x.slug}.html`, titolo: x.titolo, sommario: x.descrizione, minuti: x.minuti, extra: '' });
// Altri articoli, dai più vicini: stesso argomento, poi stessa sezione, poi i più recenti.
function vicini(a, gia, n, buono = () => true) {
  const t = tema(a), peso = x => (t && tema(x) === t ? 2 : 0) + (x.sezione === a.sezione ? 1 : 0);
  const r = [...articoli.values()].filter(x => x.slug !== a.slug && !x.sponsor && !gia.has(x.slug) && buono(x)).sort((x, y) => peso(y) - peso(x) || y.pubblicato.localeCompare(x.pubblicato)).slice(0, n);
  r.forEach(x => gia.add(x.slug));
  return r;
}
function lato(a, p, gia) {
  // Nelle sezioni piccole gli altri articoli sono già citati nella pagina: allora gli ultimi usciti.
  let l = vicini(a, new Set(gia), 5, x => x.sezione === a.sezione); const propria = l.length > 2;
  if (!propria) l = [...articoli.values()].filter(x => x.slug !== a.slug && !x.sponsor && !gia.has(x.slug)).sort((x, y) => y.pubblicato.localeCompare(x.pubblicato)).slice(0, 5);
  l.forEach(x => gia.add(x.slug));
  const i = l.findIndex(x => immagine(x));
  if (i > 0) l.unshift(...l.splice(i, 1));
  return `<!-- impagina:lato --><section class="widget altri" aria-label="${propria ? 'Altri articoli della sezione' : 'Ultimi articoli'}">
<p class="w-title">${propria ? `<a href="${p.pre}categoria/${a.sezione}.html">${esc(nomiSezione[a.sezione])}</a>` : 'Ultimi articoli'}</p>
<ul class="rank-list">
${l.map((x, k) => { const f = !k && immagine(x), href = `${p.pre}articoli/${x.slug}.html`; return `<li>${f ? `<a class="foto" href="${href}" tabindex="-1"><img src="${esc(f.src)}" alt="${esc(x.fotoAlt)}" width="${f.w}" height="${f.h}" loading="lazy" decoding="async"></a>` : ''}<a href="${href}">${esc(x.titolo)}</a><span class="rl-cat">${dataBreve(x.pubblicato)}</span></li>`; }).join('\n')}
</ul>
</section><!-- /impagina:lato -->`;
}
// Un rimando a metà lettura, prima del titolo di paragrafo più vicino al centro.
function conRimando(html, a, p, gia) {
  const apre = html.match(/<div\b[^>]*data-editorial-body[^>]*>/) || html.match(/<div class="article-body[^>]*>/); if (!apre) return html;
  const corpo = elemento(html, apre.index), interno = corpo.slice(apre[0].length), base = /^\s*<div\b[^>]*data-editorial-body/.test(interno) ? 1 : 0;
  const livello = i => { let n = 0; for (const m of interno.slice(0, i).matchAll(/<(\/?)(?:div|section|aside|nav|figure|ul|ol|table|article|details|blockquote)\b[^>]*>/g)) n += m[1] ? -1 : 1; return n; };
  const punti = [...interno.matchAll(/<h2\b/g)].map(m => m.index).filter(i => livello(i) === base).slice(2); if (!punti.length) return html;
  const [x] = vicini(a, gia, 1, y => immagine(y)); if (!x) return html;
  const qui = apre.index + apre[0].length + punti.reduce((u, v) => Math.abs(v - interno.length / 2) < Math.abs(u - interno.length / 2) ? v : u);
  const c = cella(scheda(x, p.pre), 'tessera', { h: 'p', piu: 'cielo' }).replace('<p><a ', '<p class="titolo"><a ');
  return `${html.slice(0, qui)}<!-- impagina:fra --><aside class="fra" aria-label="Leggi anche"><p class="fra-nome">Leggi anche</p>${c.replace(/\n/g, '')}</aside><!-- /impagina:fra -->${html.slice(qui)}`;
}
function creaArticolo(html, p) {
  const a = articoli.get(p.file.slice(9, -5)); if (!a) return html;
  html = html.replace(/<!-- impagina:(colonna|fra|altri) -->[\s\S]*?<!-- \/impagina:\1 -->\n?/g, '').replace(/<!-- impagina:lato -->[\s\S]*?<!-- \/impagina:lato -->\n?/g, '');
  const recente = /<article class="seo-guide/.test(html);
  // L'apertura: foto larga, oppure la parte della copertina senza il titolo,
  // oppure la copertina intera ma piccola. La figura sta nella testa dell'articolo.
  const zona = ritaglio(a), pulita = fotoPulita(a), aspetto = pulita ? 'ap-foto' : zona && a.foto.startsWith('/assets/covers/') && zona.w / zona.h < 1.4 ? 'ap-ritaglio' : a.foto && a.foto !== '/' ? 'ap-piccola' : 'ap-testo';
  html = html.replace(/<article\b(?=[^>]*(?:class="(?:seo-guide|ap-)|itemtype="[^"]*NewsArticle|>\s*<header class="article-head))[^>]*>/, tag => {
    const classi = attr(tag, 'class').split(/\s+/).filter(c => c && !c.startsWith('ap-')).concat(aspetto).join(' ');
    return /class="/.test(tag) ? tag.replace(/class="[^"]*"/, `class="${classi}"`) : tag.replace(/>$/, ` class="${classi}">`);
  });
  const testaArt = trova(html, /<header class="article-head/);
  if (testaArt) {
    const m = [...html.matchAll(/<figure\b[^>]*>/gi)].map(m => elemento(html, m.index)).find(f => f.includes('data-copertina') || (/<img\b/.test(f) && attr(f.match(/<img\b[^>]*>/)[0], 'src').replace(/^(\.\.\/)*\/?/, '/') === a.foto));
    if (m) {
      const figura = m.replace(/^<figure\b[^>]*>/, tag => tag.replace(/\s(?:data-copertina|style)="[^"]*"/g, '').replace(/>$/, ` data-copertina=""${aspetto === 'ap-ritaglio' ? ` style="--x:${zona.x};--l:${zona.l}"` : ''}>`));
      html = html.replace(m, () => '');
      const senza = trova(html, /<header class="article-head/);
      html = html.replace(senza, () => senza.replace(/\s*<\/header>$/, () => `\n${figura}\n</header>`));
    }
  }
  const gia = new Set([...html.slice(html.search(/<main\b/)).matchAll(/href="[^"]*?([\w-]+)\.html"/g)].map(m => m[1]));
  html = conRimando(html, a, p, gia);
  const cor = trova(html, /<section\b[^>]*class="related/);
  if (cor) {
    // I correlati si citano per nome di file; alcuni articoli sono passati ad
    // altre testate (reindirizzamenti in vercel.json): restano con i loro dati.
    // Prima quelli con una foto; ciò che manca per riempire le due file si
    // aggiunge fra commenti, così al giro dopo si ricalcola.
    const citati = [...cor.matchAll(/<article\b[^>]*>/gi)].map(m => {
      const pezzo = elemento(cor, m.index), link = pezzo.match(/<h[23]\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i), slug = link[1].match(/([\w-]+)\.html$/)?.[1] || '';
      const nome = testo(pezzo.match(/<span class="cat-mini">([\s\S]*?)<\/span>/)?.[1]), righe = testo(pezzo.match(/<div class="card-meta">([\s\S]*?)<\/div>/)?.[1]).replace(nome, '');
      const x = articoli.get(slug) || { slug, etichetta: dati.etichette[nome] || nome, data: righe.match(/\d+°? [a-z]{3,9}(?: \d{4})?/)?.[0] || '', foto: '' };
      return { a: x, slug, href: link[1], titolo: testo(link[2]), sommario: testo(pezzo.match(/<p class="card-excerpt">([\s\S]*?)<\/p>/)?.[1]), minuti: righe.match(/(\d+) min\b/)?.[1], extra: '' };
    });
    const grandi = citati.filter(conFoto).slice(0, 3), brevi = citati.filter(c => !grandi.includes(c));
    const altri = (n, forma, buono) => { const l = vicini(a, gia, n, buono); return l.length ? `<!-- impagina:altri -->${celle(l.map(x => scheda(x, p.pre)), forma, { estratto: true })}<!-- /impagina:altri -->` : ''; };
    const foto = celle(grandi, 'medio', { estratto: true }) + altri(3 - grandi.length, 'medio', x => immagine(x)), sotto = celle(brevi, 'breve', { estratto: true }) + altri(4 - brevi.length, 'breve');
    const inizio = cor.search(/<div class="card-grid/), griglie = [...cor.matchAll(/<div class="card-grid/g)].map(m => elemento(cor, m.index));
    if (citati.length) html = html.replace(cor, () => { let r = cor.slice(0, inizio) + '\0' + cor.slice(inizio); griglie.forEach(g => { r = r.replace(g, () => ''); }); return r.replace(/\0\s*/, () => `${fila(foto, 'tre')}\n${fila(sotto, 'brevi n4')}\n`); });
  } else {
    const tre = vicini(a, gia, 3, x => immagine(x)), altri = vicini(a, gia, 4);
    const sezione = `<!-- impagina:altri --><section class="related" aria-labelledby="leggi-anche">\n<h2 id="leggi-anche">Leggi anche</h2>\n${fila(celle(tre.map(x => scheda(x, p.pre)), 'medio'), 'tre')}\n${fila(celle(altri.map(x => scheda(x, p.pre)), 'breve'), `brevi n${altri.length}`)}\n</section><!-- /impagina:altri -->\n`;
    const art = trova(html, /<article\b[^>]*class="[^"]*\bap-/);
    html = html.replace(art, () => art.replace(/<\/article>$/, () => `${sezione}</article>`));
  }
  const extra = lato(a, p, gia);
  if (recente) {
    const art = trova(html, /<article class="seo-guide/), coda = art.search(/<!-- impagina:altri -->|<\/article>$/);
    html = html.replace(art, () => `${art.slice(0, coda)}<!-- impagina:colonna --><aside class="sidebar">${extra}</aside><!-- /impagina:colonna -->\n${art.slice(coda)}`);
  } else {
    const col = trova(html, /<aside\b[^>]*class="sidebar"/);
    // In cima gli altri articoli, poi la newsletter che segue la lettura, in
    // fondo l'ultima pubblicità: così due non si vedono mai insieme.
    if (col) html = html.replace(col, () => {
      const nl = trova(col, /<div class="segue">/) || trova(col, /<section\b[^>]*class="widget newsletter"/), rect = annunci(col)['sidebar-rect'] || '';
      const segue = nl.startsWith('<div class="segue">') ? nl : `<div class="segue">\n${nl}\n</div>`;
      return col.replace('>I più letti</h3>', '>Guide da consultare</h3>').replace(/<ol class="rank-list">([\s\S]*?)<\/ol>/, '<ul class="rank-list">$1</ul>')
        .replace(nl, '').replace(rect, '').replace(/^<aside\b[^>]*>/, m => m + extra).replace(/\s*<\/aside>$/, () => `\n${segue}\n${rect}\n</aside>`);
    });
  }
  return html;
}

// Sotto ogni comparatore gli articoli dello stesso argomento.
function creaComparatore(html, p) {
  html = html.replace(/<!-- impagina:altri -->[\s\S]*?<!-- \/impagina:altri -->\n?/g, '');
  const slug = p.file.slice(12, -5), [nome, vero] = dati.comparatoriLetture[slug] || dati.comparatoriLetture.index;
  const buono = x => tema(x) === nome || (x.sezione === nome && (!vero || new RegExp(vero, 'i').test(x.titolo))), gia = new Set();
  const prendi = (n, f) => { const r = [...articoli.values()].filter(x => !x.sponsor && !gia.has(x.slug) && f(x)).sort((x, y) => buono(y) - buono(x) || y.pubblicato.localeCompare(x.pubblicato)).slice(0, n); r.forEach(x => gia.add(x.slug)); return r.map(x => scheda(x, p.pre)); };
  const foto = prendi(4, x => immagine(x)), altri = prendi(4, () => true);
  return html.replace(/\s*<\/main>/, () => `\n<!-- impagina:altri --><section class="section container letture" aria-labelledby="letture">\n${testaSezione('letture', 'Prima di scegliere')}\n${fila(celle(foto, 'medio'), 'quattro')}\n${fila(celle(altri, 'breve'), 'brevi n4')}\n</section><!-- /impagina:altri -->\n</main>`);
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
  const da = html.search(/<!-- Topbar -->|<div class="topbar"|<header class="masthead"/), menu = html.search(/<nav\b[^>]*class="mainnav"/), aMenu = menu + elemento(html, menu).length, aMain = html.search(/<main\b/);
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
  else if (f.startsWith('comparatore/')) html = creaComparatore(html, p);
  for (const s of Object.keys(ads)) if (!annunci(html)[s]) throw new Error(`${f}: perso lo spazio pubblicitario ${s}`);
  if (html !== vecchio) { cambiati.push(f); if (!prova) writeFileSync(join(radice, f), html); }
}
console.log(`Impaginazione: ${file.length} pagine lette, ${cambiati.length} ${prova ? 'da aggiornare' : 'aggiornate'}${cambiati.length && cambiati.length < 8 ? ' (' + cambiati.join(', ') + ')' : ''}.`);
