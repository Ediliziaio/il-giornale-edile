// Il Giornale Edile — miglioramenti progressivi, nessuna dipendenza
(function () {
  "use strict";

  // Data corrente nella testata (formato italiano)
  var dateEl = document.querySelector("[data-tb-date]");
  if (dateEl) {
    var fmt = new Intl.DateTimeFormat("it-IT", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    dateEl.textContent = fmt.format(new Date());
  }

  // Menu su telefono: la voce corrente è già in vista nella riga che scorre
  var menu = document.querySelector(".mainnav ul"), voce = menu && menu.querySelector("[aria-current], .qui");
  if (voce && menu.scrollWidth > menu.clientWidth) menu.scrollLeft = voce.offsetLeft - menu.clientWidth / 2 + voce.offsetWidth / 2;

  // Tabelle larghe: scorrono da sole, anche da tastiera, senza allargare la pagina
  [].forEach.call(document.querySelectorAll(".article-body table:not(.cmp):not(.cmp-table), .seo-guide table"), function (t) {
    if (t.closest(".tabella-scorre")) return;
    var giro = document.createElement("div"), testa = t.querySelector("caption, th");
    giro.className = "tabella-scorre";
    t.parentNode.insertBefore(giro, t);
    giro.appendChild(t);
    // Sul telefono una tabella con tre o più colonne si legge a schede: ogni
    // cella porta il nome della sua colonna.
    var nomi = [].map.call(t.querySelectorAll("thead tr:first-child > *"), function (c) { return c.textContent.trim(); });
    if (nomi.length > 2 && !t.querySelector("[colspan], [rowspan]")) {
      giro.classList.add("a-schede");
      [].forEach.call(t.querySelectorAll("tbody tr"), function (r) {
        [].forEach.call(r.children, function (c, i) { if (i && nomi[i]) c.setAttribute("data-voce", nomi[i]); });
      });
    }
    if (giro.scrollWidth <= giro.clientWidth) return;
    giro.tabIndex = 0;
    giro.setAttribute("role", "region");
    giro.setAttribute("aria-label", "Tabella: " + (testa ? testa.textContent.trim() : "dati"));
  });

  // Indice dell'articolo nella colonna di sinistra. Senza JavaScript l'articolo
  // si legge lo stesso.
  var corpo = document.querySelector(".seo-guide > [data-editorial-body], .article-layout > .article-body");
  var voci = [];
  if (corpo) {
    var titoli = [].filter.call(corpo.querySelectorAll("h2"), function (h) { return !h.closest("aside, nav, .key-takeaways, .toc, .answer-box"); });
    if (titoli.length > 2) {
      var nav = document.createElement("nav");
      nav.className = "indice";
      nav.setAttribute("aria-label", "Sommario dell’articolo");
      nav.innerHTML = '<div><p>In questo articolo</p><ol></ol></div>';
      var elenco = nav.querySelector("ol");
      titoli.forEach(function (h, i) {
        if (!h.id) h.id = "parte-" + (i + 1);
        var li = document.createElement("li"), a = document.createElement("a");
        a.href = "#" + h.id; a.textContent = h.textContent;
        li.appendChild(a); elenco.appendChild(li);
        voci.push({ titolo: h, link: a });
      });
      corpo.parentNode.insertBefore(nav, corpo);
      document.documentElement.classList.add("con-indice");
    }
  }

  // Avanzamento della lettura
  var progress = document.querySelector(".reading-progress");
  if (progress || voci.length) {
    var attesa = false;
    var aggiorna = function () {
      attesa = false;
      var doc = document.documentElement;
      var r = corpo ? corpo.getBoundingClientRect() : null;
      var letto = r ? (window.innerHeight * 0.6 - r.top) / r.height : window.scrollY / Math.max(1, doc.scrollHeight - window.innerHeight);
      var pct = Math.max(0, Math.min(1, letto)) * 100;
      if (progress) progress.style.width = pct + "%";
      var qui = -1;
      voci.forEach(function (v, i) { if (v.titolo.getBoundingClientRect().top < 160) qui = i; });
      voci.forEach(function (v, i) { v.link.classList.toggle("qui", i === qui); });
    };
    var onScroll = function () { if (!attesa) { attesa = true; window.requestAnimationFrame(aggiorna); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    aggiorna();
  }

  // Anno corrente nel piè di pagina
  var yearEl = document.querySelector("[data-year]");
  if (yearEl) { yearEl.textContent = new Date().getFullYear(); }
})();
