/* Oberfläche der Kundenverwaltung. Läuft vollständig auf dem Gerät, ohne Netzwerkzugriffe. */
(function () {
  'use strict';

  var APP_VERSION = '9.1.2.0';
  var ARTEN = ['Wimpernlifting', 'Augenbrauenlifting', 'Hautanalyse', 'Make-up'];
  var MERKMALE = ['normal', 'fein', 'gerade', 'gebogen', 'matt', 'glänzend/fettig', 'gekräuselt', 'sonstiges'];
  var ZONEN = ['Innen', 'Mitte', 'Außen'];
  var FOTO_KATEGORIEN = ['Vorher', 'Nachher', 'Sonstiges'];
  /* Hautanalyse: Auswahllisten in der Reihenfolge des Beratungsablaufs */
  var HAUT = {
    gefuehl: ['Weich', 'Uneben / Rau', 'Schuppig'],
    kollagen: ['eher schnell', 'eher langsam'],
    poren: ['feinporig', 'gemischtporig', 'großporig'],
    veraenderungen: ['Mitesser', 'Pickel / Unreinheiten', 'Trockenheit / Spannungsgefühl', 'Ölige / Fettige Haut', 'Augenschatten',
      'Tränensäcke / Schwellungen', 'Starke Rötungen', 'Pigmentflecken', 'Falten / Antiaging', 'Schlupflider'],
    einkauf: ['Supermarkt / Drogerie', 'Apotheke / Arzt / Kosmetikstudio', 'Online'],
    /* [Schlüssel, Bezeichnung, Auswahl – letzter Eintrag schließt die anderen aus] */
    routine: [
      ['reinigung', 'Gesichtsreinigung', ['morgens', 'abends', 'keine']],
      ['gesichtswasser', 'Gesichtswasser', ['morgens', 'abends', 'keines']],
      ['serum', 'Serum', ['morgens', 'abends', 'keines']],
      ['pflege', 'Pflege', ['Tagespflege', 'Nachtpflege', '24h Pflege', 'Keine']],
      ['augenpflege', 'Augenpflege', ['morgens', 'abends', 'keine']]
    ],
    prioritaeten: ['Faltenreduktion', 'straffere Haut', 'Poren verfeinern', 'Rötungen / Couperose', 'Verbesserung von Pickeln / Entzündungen',
      'mehr Glow', 'Narben', 'Schuppenflechte', 'Mitesser reduzieren', 'Fettigkeit reduzieren', 'Trockenheit reduzieren', 'Schlupflider',
      'Tränensäcke', 'Nasolabialfalte']
  };
  /* Karteikartenfotos der Hautanalyse – immer erlaubt (F33) */
  var GESICHT = [['Gesicht links', 'Linke Seite'], ['Gesicht vorne', 'Vorne'], ['Gesicht rechts', 'Rechte Seite']];
  var KAMERA_SVG = '<svg class="kamera-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  function istGesichtsfoto(kat) { return GESICHT.some(function (g) { return g[0] === kat; }); }
  var SICHERUNG_TAGE = 180;
  var DEMO_STAND = 6; // bei Änderung der Beispieldaten erhöhen – Vorschau lädt sie dann neu

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var inhalt, seq = 0, objektUrls = [];

  /* ---------- Hilfsfunktionen ---------- */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
  function heute() { return isoDate(new Date()); }
  function addDays(s, n) { var d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); }
  function fmt(s) { var d = parseISO(s); return d ? pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() : ''; }
  function fmtZeit(iso) { var d = new Date(iso); return isNaN(d) ? '' : fmt(isoDate(d)) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' Uhr'; }
  function tageZwischen(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
  function wochentag(s) { return ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][parseISO(s).getDay()]; }
  function alter(geb) {
    var g = parseISO(geb), h = new Date(); if (!g) return '';
    var a = h.getFullYear() - g.getFullYear();
    if (h.getMonth() < g.getMonth() || (h.getMonth() === g.getMonth() && h.getDate() < g.getDate())) a--;
    return a;
  }
  function zahl(s) {
    s = String(s == null ? '' : s).trim().replace(',', '.');
    if (s === '') return null;
    var n = Number(s); return isNaN(n) ? NaN : n;
  }
  function zeigeZahl(n) { return n == null || n === '' ? '' : String(n).replace('.', ','); }
  function name(k) { return k ? (k.vorname + ' ' + k.nachname) : 'Unbekannt'; }
  function initialen(k) { return ((k.vorname || ' ')[0] + (k.nachname || ' ')[0]).toUpperCase(); }
  function url(blob) { var u = URL.createObjectURL(blob); objektUrls.push(u); return u; }

  /* Nächster Geburtstag, falls er heute oder in den nächsten 14 Tagen liegt (F31, unabhängig von Terminen). Gibt das Datum zurück. */
  var GEBURTSTAG_TAGE = 14;
  function geburtstagBald(geb) {
    var g = parseISO(geb), h = heute(); if (!g) return null;
    var jahr = parseISO(h).getFullYear();
    for (var j = jahr; j <= jahr + 1; j++) {
      var tag = g.getDate();
      if (g.getMonth() === 1 && tag === 29 && new Date(j, 1, 29).getMonth() !== 1) tag = 28;
      var b = isoDate(new Date(j, g.getMonth(), tag));
      var diff = tageZwischen(h, b);
      if (diff >= 0 && diff <= GEBURTSTAG_TAGE) return b;
    }
    return null;
  }
  function istNeukundin(behandlungen) {
    var h = heute();
    return !behandlungen.some(function (b) { return b.datum < h; });
  }
  function fotoErlaubt(ew) { return !!(ew && ew.fotoDokumentation === 'ja' && !ew.widerrufenAm); }

  function toast(text) {
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600);
  }
  function fehler(e) { console.error(e); toast('Fehler: ' + (e && e.message ? e.message : e)); }
  function gehe(hash) { location.hash = hash; }
  function ersetze(hash) { location.replace(location.pathname + location.search + '#' + hash); }

  function einstellungen() { return DB.get('einstellungen', 'app').then(function (e) { return e || { key: 'app' }; }); }

  /* ---------- Formular-Bausteine ---------- */
  function labelHtml(text, o) {
    return esc(text) + (o.pflicht ? ' <span class="pflicht" aria-label="Pflichtfeld">★</span>' : '') +
      (o.vorl ? ' <span class="vorl">⚠️ vorläufig</span>' : '');
  }
  function fText(n, text, wert, o) {
    o = o || {};
    var attr = o.zahl ? ' inputmode="decimal" data-zahl' : '';
    if (o.ph) attr += ' placeholder="' + esc(o.ph) + '"';
    return '<div class="feld"' + (o.pflicht ? ' data-pflicht' : '') + '><label for="f-' + n + '">' + labelHtml(text, o) + '</label>' +
      '<input type="' + (o.typ || 'text') + '" id="f-' + n + '" name="' + n + '" value="' + esc(wert == null ? '' : wert) + '"' + attr +
      (o.typ === 'text' || !o.typ ? ' autocomplete="off"' : '') + '>' + (o.hilfe ? '<div class="leise">' + esc(o.hilfe) + '</div>' : '') + '</div>';
  }
  function fDatum(n, text, wert, o) { o = o || {}; o.typ = 'date'; return fText(n, text, wert, o); }
  function fArea(n, text, wert, o) {
    o = o || {};
    return '<div class="feld"' + (o.pflicht ? ' data-pflicht' : '') + '><label for="f-' + n + '">' + labelHtml(text, o) + '</label>' +
      '<textarea id="f-' + n + '" name="' + n + '">' + esc(wert || '') + '</textarea></div>';
  }
  /* Auswahl als Chips: mehrfach = Checkboxen, sonst Radio */
  function fWahl(n, text, optionen, wert, o) {
    o = o || {};
    var typ = o.mehrfach ? 'checkbox' : 'radio';
    var werte = o.mehrfach ? (wert || []) : [wert];
    var chips = optionen.map(function (op) {
      var v = Array.isArray(op) ? op[0] : op, l = Array.isArray(op) ? op[1] : op;
      return '<label><input type="' + typ + '" name="' + n + '" value="' + esc(v) + '"' + (werte.indexOf(v) >= 0 ? ' checked' : '') +
        (o.gesperrt && o.gesperrt.indexOf(v) >= 0 ? ' disabled' : '') + '><span>' + esc(l) + '</span></label>';
    }).join('');
    return '<div class="feld"' + (o.pflicht ? ' data-pflicht' : '') + '><div class="label" id="l-' + n + '">' + labelHtml(text, o) + '</div>' +
      '<div class="chips" role="' + (o.mehrfach ? 'group' : 'radiogroup') + '" aria-labelledby="l-' + n + '">' + chips + '</div>' +
      (o.hilfe ? '<div class="leise" style="margin-top:6px">' + esc(o.hilfe) + '</div>' : '') + '</div>';
  }
  function fJaNein(n, text, wert, o) { return fWahl(n, text, [['ja', 'Ja'], ['nein', 'Nein']], wert, o); }

  function wert(form, n) { var el = form.elements[n]; return el ? String(el.value || '').trim() : ''; }
  function werte(form, n) { return $$('input[name="' + n + '"]:checked', form).map(function (i) { return i.value; }); }

  function pruefen(form) {
    var erstes = null;
    $$('.feld', form).forEach(function (f) { f.classList.remove('ungueltig'); var e = $('.fehlertext.auto', f); if (e) e.remove(); });
    function markiere(f, text) {
      f.classList.add('ungueltig');
      f.insertAdjacentHTML('beforeend', '<div class="fehlertext auto">' + esc(text) + '</div>');
      erstes = erstes || f;
    }
    $$('.feld[data-pflicht]', form).forEach(function (f) {
      if (f.closest('.hidden')) return;
      var radios = $$('input[type=radio],input[type=checkbox]', f), ok;
      if (radios.length) ok = radios.some(function (r) { return r.checked; });
      else ok = $$('input,select,textarea', f).every(function (i) { return i.value.trim() !== ''; });
      if (!ok) markiere(f, 'Bitte ausfüllen.');
    });
    $$('input[data-zahl]', form).forEach(function (i) {
      var f = i.closest('.feld');
      if (!f.closest('.hidden') && !f.classList.contains('ungueltig') && isNaN(zahl(i.value))) markiere(f, 'Bitte eine Zahl eingeben (z. B. 9,5).');
    });
    if (erstes) {
      erstes.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Bitte die markierten Felder prüfen.');
      return false;
    }
    return true;
  }

  /* ---------- Rahmen ---------- */
  function kopf(titel, zurueck, aktion) {
    $('#kopf-titel').textContent = titel;
    document.title = titel + ' · Kundenverwaltung';
    var z = $('#kopf-zurueck');
    z.classList.toggle('hidden', !zurueck);
    z.onclick = function () { gehe(zurueck); };
    $('#kopf-aktion').innerHTML = aktion || '';
  }
  function navAktiv(tab) {
    $$('.nav a').forEach(function (a) { a.classList.toggle('aktiv', a.getAttribute('data-tab') === tab); });
  }

  var ROUTEN = [
    [/^\/?$/, 'start', function () { return viewStart(); }],
    [/^\/kundinnen$/, 'kundinnen', function () { return viewKundinnen(); }],
    [/^\/kundin\/neu$/, 'kundinnen', function () { return viewKundinForm(null); }],
    [/^\/kundin\/([^/]+)\/bearbeiten$/, 'kundinnen', function (m) { return viewKundinForm(m[1]); }],
    [/^\/kundin\/([^/]+)\/anamnese\/neu$/, 'kundinnen', function (m) { return viewAnamnese(m[1], null); }],
    [/^\/anamnese\/([^/]+)$/, 'kundinnen', function (m) { return viewAnamnese(null, m[1]); }],
    [/^\/kundin\/([^/]+)\/einwilligungen$/, 'kundinnen', function (m) { return viewEinwilligungen(m[1]); }],
    [/^\/kundin\/([^/]+)\/befund$/, 'kundinnen', function (m) { return viewBefund(m[1]); }],
    [/^\/kundin\/([^/]+)\/behandlung\/neu$/, 'kundinnen', function (m) { return viewBehandlung(m[1], null); }],
    [/^\/termin\/neu$/, 'termine', function () { return viewBehandlung(null, null); }],
    [/^\/behandlung\/([^/]+)$/, 'kundinnen', function (m) { return viewBehandlung(null, m[1]); }],
    [/^\/kundin\/([^/]+)$/, 'kundinnen', function (m) { return viewKundin(m[1]); }],
    [/^\/termine$/, 'termine', function () { return viewTermine(); }],
    [/^\/einstellungen$/, 'einstellungen', function () { return viewEinstellungen(); }]
  ];

  function render() {
    var pfad = decodeURIComponent((location.hash || '#/').slice(1)) || '/';
    var meinSeq = ++seq;
    objektUrls.forEach(function (u) { URL.revokeObjectURL(u); }); objektUrls = [];
    var ov = $('.overlay'); if (ov) ov.remove();
    for (var i = 0; i < ROUTEN.length; i++) {
      var m = ROUTEN[i][0].exec(pfad);
      if (m) {
        navAktiv(ROUTEN[i][1]);
        return Promise.resolve(ROUTEN[i][2](m)).then(function (r) {
          if (meinSeq !== seq || !r) return;
          kopf(r.titel, r.zurueck, r.aktion);
          inhalt.innerHTML = r.html;
          window.scrollTo(0, 0);
          if (r.nach) r.nach(inhalt);
        }).catch(fehler);
      }
    }
    ersetze('/');
  }

  /* ---------- Übersicht ---------- */
  /* Termine = dokumentierte (vergangene oder heutige) Behandlungen, neueste zuerst */
  function termineMitKundin() {
    return Promise.all([DB.all('behandlungen'), DB.all('kundinnen')]).then(function (r) {
      var km = {}; r[1].forEach(function (k) { km[k.id] = k; });
      var termine = r[0].slice()
        .sort(function (a, b) { return a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0; })
        .map(function (b) { var k = km[b.kundinId]; return { b: b, k: k }; });
      return { termine: termine, kundinnen: r[1], behandlungen: r[0] };
    });
  }

  function terminZeile(t) {
    var tage = tageZwischen(t.b.datum, heute());
    var wann = tage <= 0 ? 'heute' : tage === 1 ? 'gestern' : tage <= 31 ? 'vor ' + tage + ' Tagen' : '';
    return '<li><a href="#/behandlung/' + esc(t.b.id) + '"><div class="avatar">' + esc(t.k ? initialen(t.k) : '?') + '</div>' +
      '<div class="mitte"><div class="titel">' + esc(name(t.k)) + '</div>' +
      '<div class="unter">' + esc(wochentag(t.b.datum) + ', ' + fmt(t.b.datum) + (wann ? ' · ' + wann : '') + ' · ' + t.b.art) + '</div></div>' +
      '<span class="pfeil">›</span></a></li>';
  }

  /* Kundinnen mit Geburtstag heute oder in den nächsten 14 Tagen, nächster Geburtstag zuerst */
  function geburtstageBald(kundinnen) {
    return kundinnen.map(function (k) { return { k: k, geb: geburtstagBald(k.geburtsdatum) }; })
      .filter(function (x) { return x.geb; })
      .sort(function (a, b) { return a.geb < b.geb ? -1 : 1; });
  }

  function markeHtml(e) {
    var logo = e.logo ? url(e.logo) : 'assets/platzhalter/logo.svg';
    var kugel = e.discokugel ? url(e.discokugel) : 'assets/platzhalter/discokugel.svg';
    return '<div class="marke"><div class="bilder"><img src="' + esc(logo) + '" alt="Logo"><img src="' + esc(kugel) + '" alt="" style="max-height:56px"></div>' +
      '<div class="name">' + esc(e.studioName || 'Kundenverwaltung') + '</div>' +
      (e.claim ? '<div class="akzent">' + esc(e.claim) + '</div>' : '') + '</div>';
  }

  function viewStart() {
    return Promise.all([einstellungen(), termineMitKundin()]).then(function (r) {
      var e = r[0], d = r[1], html = markeHtml(e);

      html += '<a class="knopf voll" href="#/termin/neu" style="margin-bottom:16px">+ Termin erfassen</a>';

      if (d.kundinnen.length) {
        var tage = e.letzteSicherungAm ? tageZwischen(isoDate(new Date(e.letzteSicherungAm)), heute()) : null;
        if (tage == null || tage >= SICHERUNG_TAGE) {
          html += '<div class="karte hinweis warn"><h3>Sicherung</h3><p>' +
            (tage == null ? 'Es wurde noch keine Sicherung erstellt.' : 'Die letzte Sicherung ist ' + tage + ' Tage alt.') +
            ' Bitte eine Sicherung erstellen und in „Dateien“ ablegen.</p><a class="knopf zweit" href="#/einstellungen">Zur Sicherung</a></div>';
        }
      }

      var geb = geburtstageBald(d.kundinnen);
      if (geb.length) {
        html += '<div class="karte hinweis"><h2>🎂 Anstehende Geburtstage</h2><ul class="liste">' + geb.map(function (x) {
          var in_ = tageZwischen(heute(), x.geb);
          return '<li><a href="#/kundin/' + esc(x.k.id) + '"><div class="avatar">' + esc(initialen(x.k)) + '</div><div class="mitte">' +
            '<div class="titel">' + esc(name(x.k)) + '</div><div class="unter">' + esc(wochentag(x.geb) + ', ' + fmt(x.geb)) + ' · ' +
            (in_ === 0 ? 'heute' : in_ === 1 ? 'morgen' : 'in ' + in_ + ' Tagen') + ' · wird ' + (parseISO(x.geb).getFullYear() - parseISO(x.k.geburtsdatum).getFullYear()) +
            '</div></div><span class="pfeil">›</span></a></li>';
        }).join('') + '</ul></div>';
      }

      html += '<div class="karte"><div class="abschnitt-kopf"><h2>Letzte Termine</h2><a href="#/termine">Alle</a></div><ul class="liste">' +
        (d.termine.length ? d.termine.slice(0, 5).map(terminZeile).join('') : '<li class="leer">Noch keine Termine erfasst.</li>') + '</ul></div>';

      html += '<div class="knopfreihe"><a class="knopf zweit" href="#/kundin/neu">+ Neue Kundin</a><a class="knopf zweit" href="#/kundinnen">Kundinnen (' + d.kundinnen.length + ')</a></div>';
      return { titel: 'Übersicht', html: html };
    });
  }

  /* ---------- Kundinnen ---------- */
  function viewKundinnen() {
    return Promise.all([DB.all('kundinnen'), DB.all('behandlungen')]).then(function (r) {
      var letzte = {}, h = heute();
      r[1].forEach(function (b) { if (b.datum <= h && (!letzte[b.kundinId] || b.datum > letzte[b.kundinId])) letzte[b.kundinId] = b.datum; });
      var ks = r[0].sort(function (a, b) { return (a.nachname + ' ' + a.vorname).localeCompare(b.nachname + ' ' + b.vorname, 'de'); });
      var html = '<div class="suche"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
        '<input type="search" id="suche" placeholder="Name suchen" aria-label="Name suchen" autocomplete="off"></div>' +
        '<div class="karte"><ul class="liste" id="kliste">' + (ks.length ? ks.map(function (k) {
          return '<li data-suche="' + esc((k.vorname + ' ' + k.nachname + ' ' + k.nachname + ' ' + k.vorname).toLowerCase()) + '"><a href="#/kundin/' + esc(k.id) + '">' +
            '<div class="avatar">' + esc(initialen(k)) + '</div><div class="mitte"><div class="titel">' + esc(k.nachname + ', ' + k.vorname) + '</div>' +
            '<div class="unter">geb. ' + esc(fmt(k.geburtsdatum)) + (letzte[k.id] ? ' · zuletzt ' + esc(fmt(letzte[k.id])) : ' · noch keine Behandlung') + '</div></div>' +
            '<span class="pfeil">›</span></a></li>';
        }).join('') : '<li class="leer">Noch keine Kundinnen angelegt.</li>') + '<li class="leer hidden" id="keintreffer">Keine Treffer.</li></ul></div>' +
        '<a class="knopf voll" href="#/kundin/neu">+ Neue Kundin</a>';
      return {
        titel: 'Kundinnen', html: html, aktion: '<a class="aktion" href="#/kundin/neu" aria-label="Neue Kundin">+</a>',
        nach: function (el) {
          $('#suche', el).addEventListener('input', function () {
            var q = this.value.trim().toLowerCase(), n = 0;
            $$('#kliste li[data-suche]', el).forEach(function (li) {
              var ok = li.getAttribute('data-suche').indexOf(q) >= 0; li.classList.toggle('hidden', !ok); if (ok) n++;
            });
            $('#keintreffer', el).classList.toggle('hidden', n > 0 || !ks.length);
          });
        }
      };
    });
  }

  function viewKundinForm(id) {
    return (id ? DB.get('kundinnen', id) : Promise.resolve(null)).then(function (k) {
      if (id && !k) { ersetze('/kundinnen'); return null; }
      k = k || {};
      var html = '<form id="form" novalidate><div class="karte">' +
        fText('vorname', 'Vorname', k.vorname, { pflicht: true }) +
        fText('nachname', 'Nachname', k.nachname, { pflicht: true }) +
        fDatum('geburtsdatum', 'Geburtsdatum', k.geburtsdatum, { pflicht: true }) +
        fArea('notizen', 'Notizen', k.notizen) +
        '</div><button class="knopf voll" type="submit">Speichern</button>' +
        (id ? '<div class="knopfreihe"><button class="knopf gefahr" type="button" id="loeschen">Kundin löschen</button></div>' : '') + '</form>';
      return {
        titel: id ? 'Kundin bearbeiten' : 'Neue Kundin', zurueck: id ? '/kundin/' + id : '/kundinnen', html: html,
        nach: function (el) {
          var f = $('#form', el);
          f.addEventListener('submit', function (ev) {
            ev.preventDefault(); if (!pruefen(f)) return;
            var neu = {
              id: k.id || uid(), vorname: wert(f, 'vorname'), nachname: wert(f, 'nachname'),
              geburtsdatum: wert(f, 'geburtsdatum'), notizen: wert(f, 'notizen'), angelegtAm: k.angelegtAm || new Date().toISOString()
            };
            DB.put('kundinnen', neu).then(function () { toast('Gespeichert.'); ersetze('/kundin/' + neu.id); }).catch(fehler);
          });
          var l = $('#loeschen', el);
          if (l) l.addEventListener('click', function () {
            if (!confirm('Kundin „' + name(k) + '“ mit allen Anamnesen, Terminen und Fotos endgültig löschen?')) return;
            DB.deleteKundin(k.id).then(function () { toast('Gelöscht.'); ersetze('/kundinnen'); }).catch(fehler);
          });
        }
      };
    });
  }

  function viewKundin(id) {
    return Promise.all([
      DB.get('kundinnen', id), DB.by('anamnesen', 'kundinId', id), DB.get('einwilligungen', id),
      DB.get('befunde', id), DB.by('behandlungen', 'kundinId', id), DB.by('fotos', 'kundinId', id)
    ]).then(function (r) {
      var k = r[0]; if (!k) { ersetze('/kundinnen'); return null; }
      var an = r[1].sort(function (a, b) { return a.datum < b.datum ? 1 : -1; });
      var ew = r[2], bef = r[3], h = heute();
      var beh = r[4].sort(function (a, b) { return a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0; });
      var fotoAnzahl = {}; r[5].forEach(function (f) { fotoAnzahl[f.behandlungId] = (fotoAnzahl[f.behandlungId] || 0) + 1; });
      var neu = istNeukundin(beh);

      var html = '<div class="karte"><h2>' + esc(name(k)) + '</h2>' +
        (neu ? '<span class="badge">Neukundin</span> ' : '') +
        (geburtstagBald(k.geburtsdatum) ? '<span class="badge warn">🎂 Geburtstag am ' + esc(fmt(geburtstagBald(k.geburtsdatum))) + '</span>' : '') +
        '<dl class="daten" style="margin-top:10px"><dt>Geburtsdatum</dt><dd>' + esc(fmt(k.geburtsdatum)) + ' (' + esc(alter(k.geburtsdatum)) + ' Jahre)</dd>' +
        (k.notizen ? '<dt>Notizen</dt><dd>' + esc(k.notizen).replace(/\n/g, '<br>') + '</dd>' : '') + '</dl></div>';

      // Termine (dokumentierte Behandlungen)
      html += '<div class="karte"><div class="abschnitt-kopf"><h2>Termine</h2><a href="#/kundin/' + esc(id) + '/behandlung/neu">+ Erfassen</a></div><ul class="liste">' +
        (beh.length ? beh.map(function (b) {
          return '<li><a href="#/behandlung/' + esc(b.id) + '"><div class="mitte"><div class="titel">' + esc(b.art) +
            '</div><div class="unter">' + esc(fmt(b.datum)) +
            (fotoAnzahl[b.id] ? ' · ' + fotoAnzahl[b.id] + ' Foto(s)' : '') + (b.ergebnisAnmerkung ? ' · ' + esc(b.ergebnisAnmerkung.slice(0, 40)) : '') +
            '</div></div><span class="pfeil">›</span></a></li>';
        }).join('') : '<li class="leer">Noch keine Termine erfasst.</li>') + '</ul></div>';

      // Einwilligungen
      var ewHtml;
      if (!ew) ewHtml = '<p class="leise">Noch nicht erfasst.</p>';
      else ewHtml = '<dl class="daten"><dt>Foto-Dokumentation</dt><dd>' + esc(jn(ew.fotoDokumentation)) + '</dd>' +
        '<dt>Veröffentlichung</dt><dd>' + esc(jn(ew.veroeffentlichung)) + (ew.instagramName ? ' (' + esc(ew.instagramName) + ')' : '') + '</dd>' +
        (ew.widerrufenAm ? '<dt>Widerrufen am</dt><dd><span class="badge warn">' + esc(fmt(ew.widerrufenAm)) + '</span></dd>' : '') +
        '<dt>Datenschutz</dt><dd>' + esc(fmt(ew.datenschutzUnterschriebenAm) || '–') + '</dd>' +
        '<dt>Einverständnis</dt><dd>' + esc(fmt(ew.einverstaendnisUnterschriebenAm) || '–') + '</dd>' +
        '<dt>Storno</dt><dd>' + esc(fmt(ew.stornoUnterschriebenAm) || '–') + '</dd></dl>';
      html += '<div class="karte' + (ew ? '' : ' hinweis warn') + '"><div class="abschnitt-kopf"><h2>Einwilligungen</h2><a href="#/kundin/' + esc(id) + '/einwilligungen">' + (ew ? 'Bearbeiten' : '+ Erfassen') + '</a></div>' + ewHtml + '</div>';

      // Anamnesen
      html += '<div class="karte"><div class="abschnitt-kopf"><h2>Anamnese</h2><a href="#/kundin/' + esc(id) + '/anamnese/neu">+ Neu</a></div><ul class="liste">' +
        (an.length ? an.map(function (a) {
          return '<li><a href="#/anamnese/' + esc(a.id) + '"><div class="mitte"><div class="titel">' + esc(fmt(a.datum)) + '</div><div class="unter">Allergien: ' +
            esc(jn(a.allergien)) + (a.allergienText ? ' (' + esc(a.allergienText) + ')' : '') + ' · Kreislauf u. a.: ' + esc(jn(a.kreislaufEpilepsieDiabetesPanik)) +
            '</div></div><span class="pfeil">›</span></a></li>';
        }).join('') : '<li class="leer">Noch keine Anamnese.</li>') + '</ul></div>';

      // Naturwimpernbefund
      html += '<div class="karte"><div class="abschnitt-kopf"><h2>Naturwimpern</h2><a href="#/kundin/' + esc(id) + '/befund">' + (bef ? 'Bearbeiten' : '+ Erfassen') + '</a></div>' +
        (bef ? '<dl class="daten"><dt>Datum</dt><dd>' + esc(fmt(bef.datum)) + '</dd><dt>Länge (mm)</dt><dd>innen ' + esc(zeigeZahl(bef.laengeInnen) || '–') +
          ' · mitte ' + esc(zeigeZahl(bef.laengeMitte) || '–') + ' · außen ' + esc(zeigeZahl(bef.laengeAussen) || '–') + '</dd>' +
          ((bef.merkmale || []).length ? '<dt>Merkmale</dt><dd>' + esc(bef.merkmale.join(', ')) + (bef.sonstiges ? ' (' + esc(bef.sonstiges) + ')' : '') + '</dd>' : '') +
          (bef.augenform ? '<dt>Augenform</dt><dd>' + esc(bef.augenform) + '</dd>' : '') + '</dl>'
          : '<p class="leise">Wird vor der Erstbehandlung erfasst.</p>') + '</div>';

      return {
        titel: k.vorname, zurueck: '/kundinnen', html: html,
        aktion: '<a class="aktion" href="#/kundin/' + esc(id) + '/bearbeiten">Bearbeiten</a>'
      };
    });
  }
  function jn(v) { return v === 'ja' ? 'Ja' : v === 'nein' ? 'Nein' : '–'; }

  /* ---------- Anamnese ---------- */
  function viewAnamnese(kundinId, id) {
    return (id ? DB.get('anamnesen', id) : Promise.resolve(null)).then(function (a) {
      if (id && !a) { ersetze('/kundinnen'); return null; }
      a = a || {}; kundinId = kundinId || a.kundinId;
      return Promise.all([DB.get('kundinnen', kundinId), DB.by('behandlungen', 'kundinId', kundinId)]).then(function (r) {
        var k = r[0]; if (!k) { ersetze('/kundinnen'); return null; }
        var blau = istNeukundin(r[1]) || a.vorherWimpernlifting || a.vorherBrauenlifting;
        var html = '<form id="form" novalidate><div class="karte"><p class="leise">' + esc(name(k)) + '</p>' +
          fDatum('datum', 'Datum', a.datum || heute(), { pflicht: true }) +
          (blau ? '<h3>Nur bei Neukundinnen</h3>' +
            fJaNein('vorherWimpernlifting', 'Schon einmal Wimpernlifting gehabt?', a.vorherWimpernlifting) +
            fJaNein('vorherBrauenlifting', 'Schon einmal Augenbrauenlifting gehabt?', a.vorherBrauenlifting) : '') +
          '<h3>Gesundheit</h3>' +
          fJaNein('allergien', 'Allergien bekannt?', a.allergien, { pflicht: true }) +
          '<div id="allergieText" class="' + (a.allergien === 'ja' ? '' : 'hidden') + '">' + fText('allergienText', 'Welche Allergien?', a.allergienText) + '</div>' +
          fJaNein('kreislaufEpilepsieDiabetesPanik', 'Kreislaufprobleme, Epilepsie, Diabetes oder Panikattacken?', a.kreislaufEpilepsieDiabetesPanik, { pflicht: true }) +
          '</div><button class="knopf voll" type="submit">Speichern</button>' +
          (id ? '<div class="knopfreihe"><button class="knopf gefahr" type="button" id="loeschen">Anamnese löschen</button></div>' : '') + '</form>';
        return {
          titel: id ? 'Anamnese' : 'Neue Anamnese', zurueck: '/kundin/' + kundinId, html: html,
          nach: function (el) {
            var f = $('#form', el);
            $$('input[name=allergien]', f).forEach(function (i) {
              i.addEventListener('change', function () { $('#allergieText', f).classList.toggle('hidden', wert(f, 'allergien') !== 'ja'); });
            });
            f.addEventListener('submit', function (ev) {
              ev.preventDefault(); if (!pruefen(f)) return;
              var neu = {
                id: a.id || uid(), kundinId: kundinId, datum: wert(f, 'datum'),
                vorherWimpernlifting: blau ? wert(f, 'vorherWimpernlifting') : (a.vorherWimpernlifting || ''),
                vorherBrauenlifting: blau ? wert(f, 'vorherBrauenlifting') : (a.vorherBrauenlifting || ''),
                allergien: wert(f, 'allergien'), allergienText: wert(f, 'allergien') === 'ja' ? wert(f, 'allergienText') : '',
                kreislaufEpilepsieDiabetesPanik: wert(f, 'kreislaufEpilepsieDiabetesPanik')
              };
              DB.put('anamnesen', neu).then(function () { toast('Gespeichert.'); ersetze('/kundin/' + kundinId); }).catch(fehler);
            });
            var l = $('#loeschen', el);
            if (l) l.addEventListener('click', function () {
              if (!confirm('Diese Anamnese löschen?')) return;
              DB.del('anamnesen', a.id).then(function () { toast('Gelöscht.'); ersetze('/kundin/' + kundinId); }).catch(fehler);
            });
          }
        };
      });
    });
  }

  /* ---------- Einwilligungen ---------- */
  function viewEinwilligungen(kundinId) {
    return Promise.all([DB.get('kundinnen', kundinId), DB.get('einwilligungen', kundinId)]).then(function (r) {
      var k = r[0]; if (!k) { ersetze('/kundinnen'); return null; }
      var e = r[1] || {};
      var html = '<form id="form" novalidate><div class="karte"><p class="leise">' + esc(name(k)) + ' · Angaben laut unterschriebenem Papierformular.</p>' +
        fJaNein('fotoDokumentation', 'Foto-Dokumentation erlaubt?', e.fotoDokumentation, { pflicht: true }) +
        fJaNein('veroeffentlichung', 'Veröffentlichung erlaubt?', e.veroeffentlichung, { pflicht: true }) +
        '<div id="insta" class="' + (e.veroeffentlichung === 'ja' ? '' : 'hidden') + '">' + fText('instagramName', 'Instagram-Name', e.instagramName, { ph: '@name' }) + '</div>' +
        fDatum('widerrufenAm', 'Widerrufen am', e.widerrufenAm, { hilfe: 'Nur ausfüllen, wenn eine Einwilligung widerrufen wurde.' }) +
        '</div><div class="karte"><h3>Papierformulare unterschrieben am</h3>' +
        fDatum('datenschutzUnterschriebenAm', 'Datenschutz', e.datenschutzUnterschriebenAm) +
        fDatum('einverstaendnisUnterschriebenAm', 'Einverständnis', e.einverstaendnisUnterschriebenAm) +
        fDatum('stornoUnterschriebenAm', 'Storno', e.stornoUnterschriebenAm) +
        '<button class="knopf zweit" type="button" id="alleHeute">Alle drei auf heute setzen</button>' +
        '</div><button class="knopf voll" type="submit">Speichern</button></form>';
      return {
        titel: 'Einwilligungen', zurueck: '/kundin/' + kundinId, html: html,
        nach: function (el) {
          var f = $('#form', el);
          $$('input[name=veroeffentlichung]', f).forEach(function (i) {
            i.addEventListener('change', function () { $('#insta', f).classList.toggle('hidden', wert(f, 'veroeffentlichung') !== 'ja'); });
          });
          $('#alleHeute', f).addEventListener('click', function () {
            ['datenschutzUnterschriebenAm', 'einverstaendnisUnterschriebenAm', 'stornoUnterschriebenAm'].forEach(function (n) { f.elements[n].value = heute(); });
          });
          f.addEventListener('submit', function (ev) {
            ev.preventDefault(); if (!pruefen(f)) return;
            var neu = {
              kundinId: kundinId, fotoDokumentation: wert(f, 'fotoDokumentation'), veroeffentlichung: wert(f, 'veroeffentlichung'),
              instagramName: wert(f, 'veroeffentlichung') === 'ja' ? wert(f, 'instagramName') : '',
              widerrufenAm: wert(f, 'widerrufenAm'),
              datenschutzUnterschriebenAm: wert(f, 'datenschutzUnterschriebenAm'),
              einverstaendnisUnterschriebenAm: wert(f, 'einverstaendnisUnterschriebenAm'),
              stornoUnterschriebenAm: wert(f, 'stornoUnterschriebenAm')
            };
            DB.put('einwilligungen', neu).then(function () { toast('Gespeichert.'); ersetze('/kundin/' + kundinId); }).catch(fehler);
          });
        }
      };
    });
  }

  /* ---------- Naturwimpernbefund ---------- */
  function viewBefund(kundinId) {
    return Promise.all([DB.get('kundinnen', kundinId), DB.get('befunde', kundinId)]).then(function (r) {
      var k = r[0]; if (!k) { ersetze('/kundinnen'); return null; }
      var b = r[1] || {};
      var html = '<form id="form" novalidate><div class="karte"><p class="leise">' + esc(name(k)) + '</p>' +
        fDatum('datum', 'Datum', b.datum || heute(), { pflicht: true }) +
        '<h3>Länge in mm</h3><div class="zwei">' +
        fText('laengeInnen', 'Innen', zeigeZahl(b.laengeInnen), { zahl: true }) +
        fText('laengeMitte', 'Mitte', zeigeZahl(b.laengeMitte), { zahl: true }) + '</div>' +
        '<div class="zwei">' + fText('laengeAussen', 'Außen', zeigeZahl(b.laengeAussen), { zahl: true }) + '<div></div></div>' +
        fWahl('merkmale', 'Merkmale', MERKMALE, b.merkmale, { mehrfach: true }) +
        fText('sonstiges', 'Sonstiges', b.sonstiges) +
        fText('augenform', 'Augenform', b.augenform) +
        '</div><button class="knopf voll" type="submit">Speichern</button>' +
        (r[1] ? '<div class="knopfreihe"><button class="knopf gefahr" type="button" id="loeschen">Befund löschen</button></div>' : '') + '</form>';
      return {
        titel: 'Naturwimpern', zurueck: '/kundin/' + kundinId, html: html,
        nach: function (el) {
          var f = $('#form', el);
          f.addEventListener('submit', function (ev) {
            ev.preventDefault(); if (!pruefen(f)) return;
            var neu = {
              kundinId: kundinId, datum: wert(f, 'datum'),
              laengeInnen: zahl(wert(f, 'laengeInnen')), laengeMitte: zahl(wert(f, 'laengeMitte')), laengeAussen: zahl(wert(f, 'laengeAussen')),
              merkmale: werte(f, 'merkmale'), sonstiges: wert(f, 'sonstiges'), augenform: wert(f, 'augenform')
            };
            DB.put('befunde', neu).then(function () { toast('Gespeichert.'); ersetze('/kundin/' + kundinId); }).catch(fehler);
          });
          var l = $('#loeschen', el);
          if (l) l.addEventListener('click', function () {
            if (!confirm('Naturwimpernbefund löschen?')) return;
            DB.del('befunde', kundinId).then(function () { toast('Gelöscht.'); ersetze('/kundin/' + kundinId); }).catch(fehler);
          });
        }
      };
    });
  }

  /* ---------- Behandlung (inkl. Termin und Fotos) ---------- */
  function verkleinern(file, max, typ, qualitaet) {
    var u = URL.createObjectURL(file);
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Das Bild konnte nicht gelesen werden.')); };
      img.src = u;
    }).then(function (img) {
      var w = img.naturalWidth, h = img.naturalHeight, f = Math.min(1, max / Math.max(w, h));
      w = Math.max(1, Math.round(w * f)); h = Math.max(1, Math.round(h * f));
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d');
      if (typ === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
      g.drawImage(img, 0, 0, w, h);
      return new Promise(function (resolve, reject) {
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('Das Bild konnte nicht verkleinert werden.')); }, typ, qualitaet);
      });
    }).then(function (b) { URL.revokeObjectURL(u); return b; }, function (e) { URL.revokeObjectURL(u); throw e; });
  }

  function fotoOverlay(foto, onLoeschen) {
    var ov = document.createElement('div'); ov.className = 'overlay';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Foto');
    ov.innerHTML = '<div class="leiste"><button type="button" data-zu>Schließen</button><span>' + esc(foto.kategorie) + ' · ' + esc(fmt(foto.datum)) +
      '</span><button type="button" data-weg>Löschen</button></div><div class="bild"><img alt="' + esc(foto.kategorie) + '"></div>';
    var u = URL.createObjectURL(foto.bild);
    $('img', ov).src = u;
    function zu() { URL.revokeObjectURL(u); ov.remove(); }
    $('[data-zu]', ov).onclick = zu;
    $('[data-weg]', ov).onclick = function () { if (confirm('Dieses Foto löschen?')) { zu(); onLoeschen(); } };
    document.body.appendChild(ov);
  }

  /* ---------- Hautanalyse: geführter Ablauf in 7 Schritten ----------
     Gesprächsleitfaden in eigenen, neutralen Worten (ohne Produkt-, Firmen- oder Personennamen).
     Platzhalter: <span data-ph="name"> = Vorname der Kundin, <span data-ph="prio"> = gewählte Prioritäten. */
  var HAUT_SCHRITTE = ['Begrüßung', 'Hauttest', 'Gesichtspflege', 'Prioritäten & Fotos', 'Verwöhnprogramm', 'Produktempfehlung', 'Abschluss'];
  var PH_NAME = '<span data-ph="name"></span>', PH_PRIO = '<span data-ph="prio">deine Wünsche</span>';
  function sag(t) { return '<div class="sag"><span class="sag-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg></span><p>' + t + '</p></div>'; }
  function tun(t) { return '<label class="tun"><input type="checkbox"><span>' + t + '</span></label>'; }
  function zwischen(t) { return '<div class="zwischen">' + esc(t) + '</div>'; }
  function ablaufKopfHtml() {
    return '<div class="ablauf-kopf"><div class="balken" role="tablist" aria-label="Schritte der Hautanalyse">' +
      HAUT_SCHRITTE.map(function (s, i) { return '<button type="button" data-zu-schritt="' + (i + 1) + '" aria-label="Schritt ' + (i + 1) + ': ' + esc(s) + '"></button>'; }).join('') +
      '</div><div class="ablauf-titel"><div><span class="leise" id="ablaufNr"></span><h2 id="ablaufName"></h2></div>' +
      '<label class="schalter"><input type="checkbox" id="leitfadenAn"><span>Leitfaden</span></label></div></div>';
  }
  function hautSchritteHtml(h) {
    function prio(nr) {
      var n = 'h_prio' + nr, w = h['prio' + nr] || '';
      return '<div class="feld"><label for="f-' + n + '">Priorität ' + nr + '</label><select id="f-' + n + '" name="' + n + '"><option value="">– bitte wählen –</option>' +
        HAUT.prioritaeten.map(function (p) { return '<option' + (p === w ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select></div>';
    }
    function schritt(nr, inhaltHtml) { return '<div class="karte schritt" data-s="' + nr + '">' + inhaltHtml + '</div>'; }
    return schritt(1,
        sag('Schön, dass du da bist, ' + PH_NAME + '! Nicht wundern, wenn ich zwischendurch ablese – so vergesse ich nichts.') +
        sag('Kurz zum Ablauf: Zuerst stelle ich dir ein paar Fragen zu deinen Gewohnheiten und deiner Pflegeroutine. Danach machen wir gemeinsam einige Hauttests. Als kleines Dankeschön gibt es anschließend ein Verwöhnprogramm – wie klingt das für dich?') +
        sag('Und jetzt noch kurz zum Formellen:') +
        tun('Einwilligung zu Datenschutz und Bildrechten auf Papier unterschreiben lassen.') +
        fJaNein('h_einwilligung', 'Einwilligung Datenschutz & Bildrechte', h.einwilligung) +
        tun('Bei starkem Make-up: mit Gesichtswasser und Wattepad abreinigen.') +
        fJaNein('h_abgeschminkt', 'Abgeschminkt / abgereinigt', h.abgeschminkt)) +
      schritt(2,
        sag('Jetzt kommen wir zu deinem Gesicht und ein paar Hauttests.') +
        zwischen('Verhornungstest') +
        sag('Verhornungen sind abgestorbene Hautschüppchen, die auf der Haut liegen bleiben und oft Hautprobleme verursachen. Schließ bitte die Augen und streich mit den Fingern ganz sanft über deine Haut. Wie fühlt sie sich an?') +
        fWahl('h_gefuehl', 'Hautgefühl', HAUT.gefuehl, h.gefuehl, { mehrfach: true }) +
        fText('h_gefuehlNotiz', 'Notiz', h.gefuehlNotiz) +
        tun('Spiegel in die Hand geben.') +
        zwischen('Kollagen- und Feuchtigkeitstest') +
        sag('Je schneller deine Haut nach dem Test in ihre ursprüngliche Form zurückspringt, desto besser ist sie mit Kollagen und Feuchtigkeit versorgt. Kollagen ist das Spannungsgerüst deiner Haut.') +
        sag('Heb mit Daumen und Zeigefinger vorsichtig die Haut am Unterlid an und halte sie leicht gespannt. Wir zählen: 21, 22, 23 – und loslassen.') +
        fWahl('h_kollagen', 'Die Haut springt zurück …', HAUT.kollagen, h.kollagen) +
        fText('h_kollagenSekunden', 'Sekunden, bis die Haut wieder glatt ist', zeigeZahl(h.kollagenSekunden), { zahl: true }) +
        zwischen('Poren') +
        sag('Es gibt drei Porentypen: feinporig – man sieht kaum Poren; gemischt – vor allem in der T-Zone vergrößert; großporig – überall große Poren. Welcher Typ bist du am ehesten?') +
        fWahl('h_poren', 'Porentyp', HAUT.poren, h.poren) +
        zwischen('Hautveränderungen') +
        sag('Welche Hautveränderungen hast du im Gesicht?') +
        fWahl('h_veraenderungen', 'Hautveränderungen', HAUT.veraenderungen, h.veraenderungen, { mehrfach: true }) +
        fText('h_veraenderungenNotiz', 'Notiz', h.veraenderungenNotiz)) +
      schritt(3,
        sag('Jetzt zu deiner bisherigen Gesichtspflege.') +
        sag('Wo kaufst du deine Hautpflegeprodukte?') +
        fWahl('h_einkauf', 'Einkauf', HAUT.einkauf, h.einkauf, { mehrfach: true }) +
        sag('Was verwendest du wann?') +
        HAUT.routine.map(function (r) {
          return zwischen(r[1]) + fWahl('h_' + r[0], r[1], r[2], h[r[0]], { mehrfach: true }) + fText('h_' + r[0] + 'Notiz', 'Notiz', h[r[0] + 'Notiz']);
        }).join('') +
        zwischen('Peeling & Masken') +
        fJaNein('h_peeling', 'Peeling', h.peeling) + fText('h_peelingNotiz', 'Notiz Peeling', h.peelingNotiz) +
        fJaNein('h_masken', 'Masken', h.masken) + fText('h_maskenNotiz', 'Notiz Masken', h.maskenNotiz)) +
      schritt(4,
        sag('Wenn du in den Spiegel schaust: Was würdest du an deinem Hautbild gern verbessern? Was ist deine Priorität Nr. 1 und was deine Nr. 2?') +
        prio(1) + prio(2) +
        zwischen('Karteikartenfotos') +
        sag('Damit die Erfassung vollständig ist, machen wir jetzt noch Karteikartenfotos. Stell dich bitte kurz hin – für gute Qualität brauchen wir Licht von vorne.') +
        tun('Immer gleicher Ort, gleiche Belichtung, gleiches Format, neutraler Gesichtsausdruck ohne Mimik. Kamera auf 2-fach-Zoom.') +
        '<div class="gesicht" id="gesicht"></div><input type="file" id="gesichtDatei" accept="image/*" capture="environment" class="hidden">' +
        '<button type="button" class="knopf zweit voll" id="vergleichen" style="margin-top:12px">Mit vorheriger Hautanalyse vergleichen</button>' +
        '<div id="vergleich" style="margin-top:12px"></div>') +
      schritt(5,
        sag('Jetzt wird es angenehm: dein Verwöhnprogramm – abgestimmt auf ' + PH_PRIO + '.') +
        tun('Reinigungsgerät und Reinigung bereitlegen, Hände desinfizieren.') +
        tun('Eine Gesichtshälfte behandeln, dabei nicht sprechen, damit die Kundin entspannen kann.') +
        sag('Jetzt ist eine Seite fertig. Fühl mal mit beiden Händen – was bemerkst du?') +
        tun('Spiegel geben und erklären lassen, was sie sieht.') +
        sag('Welchen Unterschied siehst du zwischen rechts und links?') +
        tun('Gerät mit frischem Wasser und Mikrofasertuch vorbereiten.') +
        sag('Jetzt darfst du die zweite Seite selbst machen.') +
        tun('Bei der zweiten Seite zur richtigen Anwendung anleiten.') +
        sag('Darf ich dich noch mit etwas Pflege verwöhnen?') +
        tun('Passende Pflege je nach Hauttyp auftragen, etwa haselnussgroße Menge.')) +
      schritt(6,
        sag('Vielen Dank für deine Zeit! Grundsätzlich sind wir mit der Beratung jetzt fertig. Du hast mir erzählt, dass du gern an ' + PH_PRIO + ' arbeiten möchtest. Wenn ich dir dabei helfen kann – wärst du offen für eine Produktempfehlung?') +
        tun('Bei „Nein“: freundlich bedanken und das kleine Dankeschön überreichen.') +
        sag('Super, ich nehme mir kurz Zeit für deine Empfehlung. In der Zwischenzeit darfst du dir gern meine Vorher-Nachher-Mappe ansehen.') +
        tun('In Ruhe die passenden Produkte heraussuchen. Danach langsam und mit Blickkontakt vorstellen.') +
        sag('Ich habe dir zwei Möglichkeiten zusammengestellt: eine optimale Variante, die intensiv auf ' + PH_PRIO + ' eingeht, und eine Basisvariante, die eine gute Grundlage schafft. Welche spricht dich mehr an?') +
        tun('Gewählte Variante (optimal, Basis oder keine) unten in den Notizen festhalten.') +
        sag('Ich gratuliere dir zu deiner Entscheidung! Wollen wir die Bestellung gleich gemeinsam machen?') +
        tun('Bestellung Schritt für Schritt gemeinsam durchgehen.') +
        zwischen('Notizen') +
        '<div id="notizenPlatz"></div>') +
      schritt(7,
        sag('Als Nächstes begleite ich dich bei der Anwendung: Wir telefonieren per Video, du bist in deinem Badezimmer und wir wenden deine Produkte Schritt für Schritt gemeinsam an.') +
        sag('Wann passt es dir?') +
        zwischen('Folgetermin (Vermerk)') +
        '<p class="leise">Nur zur Information – erscheint nicht in der Terminliste.</p><div class="zwei">' +
        fText('h_folgeTyp', 'Termintyp', h.folgeTyp, { ph: 'z. B. Produktanwendung' }) + fDatum('h_folgeDatum', 'Datum', h.folgeDatum) + '</div>' +
        sag('Vielen Dank, dass du heute bei mir warst und ich dich weiter begleiten darf!') +
        zwischen('Ohne Kauf') +
        sag('Danke, dass du heute dabei warst! Als kleines Dankeschön schenke ich dir Proben für ein paar Tage, damit du die Produkte selbst erleben kannst. Ich zeige dir in einem kurzen Anruf, wie du sie anwendest – passt es dir morgen früh oder abends?'));
  }
  function hautLesen(f) {
    var h = {};
    ['einwilligung', 'abgeschminkt', 'kollagen', 'poren', 'peeling', 'masken', 'prio1', 'prio2'].forEach(function (k) { h[k] = wert(f, 'h_' + k); });
    ['gefuehl', 'veraenderungen', 'einkauf'].concat(HAUT.routine.map(function (r) { return r[0]; })).forEach(function (k) { h[k] = werte(f, 'h_' + k); });
    ['gefuehlNotiz', 'veraenderungenNotiz', 'peelingNotiz', 'maskenNotiz', 'folgeTyp', 'folgeDatum']
      .concat(HAUT.routine.map(function (r) { return r[0] + 'Notiz'; })).forEach(function (k) { h[k] = wert(f, 'h_' + k); });
    h.kollagenSekunden = zahl(wert(f, 'h_kollagenSekunden'));
    if (h.prio2 && h.prio2 === h.prio1) h.prio2 = '';
    return h;
  }

  /* Termin erfassen bzw. bearbeiten. Termine dokumentieren durchgeführte Behandlungen (Datum heute oder früher).
     Ohne kundinId und id (Aufruf über „Termin erfassen“) wird die Kundin im Formular gewählt. */
  function viewBehandlung(kundinId, id) {
    return (id ? DB.get('behandlungen', id) : Promise.resolve(null)).then(function (b) {
      if (id && !b) { ersetze('/termine'); return null; }
      b = b || {}; kundinId = kundinId || b.kundinId || null;
      var waehlen = !kundinId;
      var bid = b.id || uid();
      return Promise.all([
        waehlen ? DB.all('kundinnen') : DB.get('kundinnen', kundinId).then(function (k) { return k ? [k] : []; }),
        waehlen ? DB.all('einwilligungen') : DB.get('einwilligungen', kundinId).then(function (e) { return e ? [e] : []; }),
        id ? DB.by('fotos', 'behandlungId', id) : Promise.resolve([])
      ]).then(function (r) {
        var kundinnen = r[0].sort(function (a, c) { return (a.nachname + ' ' + a.vorname).localeCompare(c.nachname + ' ' + c.vorname, 'de'); });
        if (!waehlen && !kundinnen.length) { ersetze('/kundinnen'); return null; }
        var km = {}, ewm = {};
        kundinnen.forEach(function (k) { km[k.id] = k; });
        r[1].forEach(function (e) { ewm[e.kundinId] = e; });
        var fotos = r[2].map(function (f) { return { f: f, neu: false }; });
        var zurueck = waehlen ? '/' : (id ? '/kundin/' + kundinId : '/kundin/' + kundinId);

        var kopfFeld = waehlen
          ? '<div class="feld" data-pflicht><label for="f-kundin">' + labelHtml('Kundin', { pflicht: true }) + '</label>' +
            '<select id="f-kundin" name="kundin"><option value="">Bitte wählen …</option>' + kundinnen.map(function (k) {
              return '<option value="' + esc(k.id) + '">' + esc(k.nachname + ', ' + k.vorname) + ' (' + esc(fmt(k.geburtsdatum)) + ')</option>';
            }).join('') + '</select><div class="leise" style="margin-top:6px">Noch nicht angelegt? <a href="#/kundin/neu">Neue Kundin anlegen</a></div></div>'
          : '<p class="leise">' + esc(name(km[kundinId])) + '</p>';

        var html = '<form id="form" novalidate><div data-nur="haut">' + ablaufKopfHtml() + '</div>' +
          '<div class="karte" data-s="1">' + kopfFeld +
          fDatum('datum', 'Datum', b.datum || heute(), { pflicht: true }) +
          fWahl('art', 'Behandlung', ARTEN, b.art, { pflicht: true }) +
          '<div data-nur="wimpern"><div class="zwei">' + fText('padTyp', 'Pad-Typ', b.padTyp) + fText('groesse', 'Größe', b.groesse) + '</div></div>' +
          '<div data-nur="lifting">' + fText('lotionen', 'Lotionen', b.lotionen) +
          '<div class="zwei">' + fText('lotion1Min', 'Lotion 1 (Min.)', zeigeZahl(b.lotion1Min), { zahl: true }) +
          fText('lotion2Min', 'Lotion 2 (Min.)', zeigeZahl(b.lotion2Min), { zahl: true }) + '</div>' +
          fText('farbe', 'Farbe', b.farbe) +
          '<div class="zwei">' + fText('luftfeuchtigkeitProzent', 'Luftfeuchtigkeit (LF %)', zeigeZahl(b.luftfeuchtigkeitProzent), { zahl: true }) +
          fText('raumtemperaturC', 'Raumtemperatur (°C)', zeigeZahl(b.raumtemperaturC), { zahl: true }) + '</div>' +
          fWahl('lotionZonen', 'Lotion-Zonen', ZONEN, b.lotionZonen, { mehrfach: true, vorl: true }) + '</div>' +
          '<div data-nur="makeup">' + fText('look', 'Look', b.look, { vorl: true }) + fText('augenform', 'Augenform', b.augenform, { vorl: true }) + '</div>' +
          '<div id="ergebnisFeld">' + fArea('ergebnisAnmerkung', 'Ergebnis / Anmerkung', b.ergebnisAnmerkung) + '</div></div>' +
          '<div data-nur="haut">' + hautSchritteHtml(b.haut || {}) + '</div>' +
          '<div class="karte" data-s="7"><h2>Fotos</h2>' +
          fWahl('fotoKat', 'Kategorie', FOTO_KATEGORIEN, FOTO_KATEGORIEN[0]) +
          '<div class="leise hidden" id="fotoHinweis" style="margin:-8px 0 12px"></div>' +
          '<input type="file" id="fotoDatei" accept="image/*" multiple class="hidden">' +
          '<input type="file" id="fotoKamera" accept="image/*" capture="environment" class="hidden">' +
          '<div class="knopfreihe"><button type="button" class="knopf" id="fotoAufnehmen">' + KAMERA_SVG + ' Aufnehmen</button>' +
          '<button type="button" class="knopf zweit" id="fotoNeu">Aus Fotos wählen</button></div>' +
          '<div class="fotos" id="fotos" style="margin-top:12px"></div></div>' +
          '<button class="knopf voll nur-frei" type="submit">Speichern</button>' +
          (id ? '<div class="knopfreihe" data-s="7"><button class="knopf gefahr" type="button" id="loeschen">Termin löschen</button></div>' : '') +
          '<div data-nur="haut"><div class="ablauf-platz"></div><div class="ablauf-leiste">' +
          '<button type="button" class="knopf zweit" id="schrittZurueck" aria-label="Vorheriger Schritt">‹</button>' +
          '<button type="button" class="knopf" id="schrittWeiter">Weiter ›</button>' +
          '<button type="submit" class="knopf hidden" id="schrittSpeichern">✓ Speichern</button></div></div></form>';

        return {
          titel: id ? 'Termin' : 'Termin erfassen', zurueck: zurueck, html: html,
          nach: function (el) {
            var f = $('#form', el);
            f.elements.datum.max = heute();
            function aktuelleKundin() { return waehlen ? wert(f, 'kundin') : kundinId; }

            /* Hautanalyse = geführter Ablauf: immer nur ein Schritt sichtbar, Leiste mit Zurück / Weiter / Speichern */
            var schrittNr = 1, ergebnisFeld = $('#ergebnisFeld', f);
            function zeigeSchritt(n, ohneScroll) {
              schrittNr = Math.max(1, Math.min(HAUT_SCHRITTE.length, n));
              $$('[data-s]', f).forEach(function (s) { s.classList.toggle('aus', +s.getAttribute('data-s') !== schrittNr); });
              $$('[data-zu-schritt]', f).forEach(function (b) {
                var i = +b.getAttribute('data-zu-schritt');
                b.className = i < schrittNr ? 'fertig' : i === schrittNr ? 'aktiv' : '';
                b.setAttribute('aria-current', i === schrittNr ? 'step' : 'false');
              });
              $('#ablaufNr', f).textContent = 'Schritt ' + schrittNr + ' von ' + HAUT_SCHRITTE.length;
              $('#ablaufName', f).textContent = HAUT_SCHRITTE[schrittNr - 1];
              $('#schrittZurueck', f).disabled = schrittNr === 1;
              var letzter = schrittNr === HAUT_SCHRITTE.length;
              $('#schrittWeiter', f).classList.toggle('hidden', letzter);
              $('#schrittSpeichern', f).classList.toggle('hidden', !letzter);
              if (!ohneScroll) window.scrollTo(0, 0);
            }
            $$('[data-zu-schritt]', f).forEach(function (b) { b.onclick = function () { zeigeSchritt(+b.getAttribute('data-zu-schritt')); }; });
            $('#schrittZurueck', f).onclick = function () { zeigeSchritt(schrittNr - 1); };
            $('#schrittWeiter', f).onclick = function () { zeigeSchritt(schrittNr + 1); };
            /* Gesprächsleitfaden ein-/ausblenden (Einstellung bleibt auf dem Gerät) */
            var lf = $('#leitfadenAn', f);
            lf.checked = localStorage.getItem('vs-crm-leitfaden') !== 'aus';
            function leitfadenSchalten() { f.classList.toggle('ohne-leitfaden', !lf.checked); }
            lf.addEventListener('change', function () { localStorage.setItem('vs-crm-leitfaden', lf.checked ? 'an' : 'aus'); leitfadenSchalten(); });
            leitfadenSchalten();
            /* Platzhalter im Leitfaden: Vorname der Kundin und gewählte Prioritäten */
            function leitfadenFuellen() {
              var k = km[aktuelleKundin()];
              $$('[data-ph="name"]', f).forEach(function (s) { s.textContent = k ? k.vorname : 'liebe Kundin'; });
              var p = [wert(f, 'h_prio1'), wert(f, 'h_prio2')].filter(Boolean);
              $$('[data-ph="prio"]', f).forEach(function (s) {
                s.innerHTML = p.length ? p.map(function (x) { return '<b class="prio">' + esc(x) + '</b>'; }).join(' und ') : 'deine Wünsche';
              });
            }

            function sichtbarkeit() {
              var art = wert(f, 'art'), haut = art === 'Hautanalyse';
              $$('[data-nur]', f).forEach(function (s) {
                var n = s.getAttribute('data-nur');
                var an = n === 'wimpern' ? art === 'Wimpernlifting' : n === 'lifting' ? (art === 'Wimpernlifting' || art === 'Augenbrauenlifting') :
                  n === 'haut' ? haut : art === 'Make-up';
                s.classList.toggle('hidden', !an);
              });
              f.classList.toggle('gefuehrt', haut);
              /* Bei der Hautanalyse fasst „Notizen“ Verwöhnprogramm, Produktempfehlung und Bestellung zusammen (F35) */
              var lbl = $('label[for="f-ergebnisAnmerkung"]', f);
              lbl.textContent = haut ? 'Verwöhnprogramm, Produktempfehlung, Bestellung' : 'Ergebnis / Anmerkung';
              (haut ? $('#notizenPlatz', f) : $('[data-s="1"]', f)).appendChild(ergebnisFeld);
              if (haut) zeigeSchritt(schrittNr, true);
              kundinAbhaengig();
            }

            /* „keine“ / „keines“ schließt die übrigen Auswahlen der Pflegeroutine aus und umgekehrt */
            HAUT.routine.forEach(function (r) {
              var kein = r[2][r[2].length - 1], gruppe = $$('input[name="h_' + r[0] + '"]', f);
              gruppe.forEach(function (i) {
                i.addEventListener('change', function () {
                  if (!i.checked) return;
                  gruppe.forEach(function (o) { if (o !== i && (i.value === kein || o.value === kein)) o.checked = false; });
                });
              });
            });
            /* Priorität 2 darf nicht gleich Priorität 1 sein */
            function prioAbgleich() {
              var p1 = f.elements.h_prio1, p2 = f.elements.h_prio2;
              Array.prototype.forEach.call(p2.options, function (o) { o.disabled = !!o.value && o.value === p1.value; });
              if (p2.value && p2.value === p1.value) p2.value = '';
            }
            f.elements.h_prio1.addEventListener('change', prioAbgleich);
            f.elements.h_prio1.addEventListener('change', leitfadenFuellen);
            f.elements.h_prio2.addEventListener('change', leitfadenFuellen);
            prioAbgleich();
            /* Allgemeine Fotos nur mit Einwilligung zur Foto-Dokumentation; Karteikartenfotos immer (F33) */
            function kundinAbhaengig() {
              var kid = aktuelleKundin(), erlaubt = fotoErlaubt(ewm[kid]);
              $$('input[name=fotoKat]', f).forEach(function (i) { i.disabled = !erlaubt; });
              $('#fotoNeu', f).disabled = !erlaubt;
              $('#fotoAufnehmen', f).disabled = !erlaubt;
              var hw = $('#fotoHinweis', f);
              hw.textContent = !kid ? 'Bitte zuerst die Kundin wählen.' :
                'Keine Einwilligung zur Foto-Dokumentation – hier sind keine Fotos möglich.' + (wert(f, 'art') === 'Hautanalyse' ? ' Karteikartenfotos (Schritt 4) sind trotzdem erlaubt.' : '');
              hw.classList.toggle('hidden', erlaubt);
              leitfadenFuellen();
            }
            $$('input[name=art]', f).forEach(function (i) { i.addEventListener('change', sichtbarkeit); });
            f.elements.datum.addEventListener('change', kundinAbhaengig);
            f.elements.datum.addEventListener('change', function () {
              var fd = f.elements.datum.closest('.feld'), e = $('.fehlertext.auto', fd);
              if (wert(f, 'datum') <= heute()) { fd.classList.remove('ungueltig'); if (e) e.remove(); }
            });
            if (waehlen) f.elements.kundin.addEventListener('change', kundinAbhaengig);
            sichtbarkeit(); kundinAbhaengig();

            function fotoLoeschen(eintrag) {
              fotoOverlay(eintrag.f, function () {
                (eintrag.neu ? Promise.resolve() : DB.del('fotos', eintrag.f.id)).then(function () {
                  fotos.splice(fotos.indexOf(eintrag), 1); zeigeFotos(); toast('Foto gelöscht.');
                }).catch(fehler);
              });
            }
            /* Allgemeine Fotos (ohne Karteikartenfotos der Hautanalyse) */
            function zeigeFotos() {
              var box = $('#fotos', f), liste = fotos.filter(function (e) { return !istGesichtsfoto(e.f.kategorie); });
              box.innerHTML = liste.length ? '' : '<p class="leise" style="grid-column:1/-1">Noch keine Fotos.</p>';
              liste.forEach(function (eintrag) {
                var btn = document.createElement('button'); btn.type = 'button';
                btn.innerHTML = '<img alt="' + esc(eintrag.f.kategorie) + '" src="' + url(eintrag.f.bild) + '"><span class="kat">' + esc(eintrag.f.kategorie) + (eintrag.neu ? ' · neu' : '') + '</span>';
                btn.onclick = function () { fotoLoeschen(eintrag); };
                var platz = document.createElement('div'); platz.className = 'fotobox';
                platz.appendChild(btn); platz.appendChild(wegKnopf(eintrag, eintrag.f.kategorie));
                box.appendChild(platz);
              });
              zeigeGesicht();
            }
            /* Karteikartenfotos: drei feste Plätze (Linke Seite, Vorne, Rechte Seite) */
            var gesichtZiel = null, gesichtDatei = $('#gesichtDatei', f);
            function zeigeGesicht() {
              var box = $('#gesicht', f); box.innerHTML = '';
              GESICHT.forEach(function (g) {
                var e = fotos.filter(function (x) { return x.f.kategorie === g[0]; }).pop();
                var platz = document.createElement('div'); platz.className = 'slotbox';
                var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'slot';
                btn.setAttribute('aria-label', e ? g[1] + ' ansehen' : g[1] + ' aufnehmen');
                btn.innerHTML = (e ? '<img alt="' + esc(g[1]) + '" src="' + url(e.f.bild) + '">' :
                  '<span class="kamera">' + KAMERA_SVG + 'Aufnehmen</span>') +
                  '<span class="kat">' + esc(g[1]) + (e && e.neu ? ' · neu' : '') + '</span>';
                btn.onclick = function () {
                  if (e) fotoLoeschen(e);
                  else { gesichtZiel = g[0]; gesichtDatei.click(); }
                };
                platz.appendChild(btn);
                if (e) platz.appendChild(wegKnopf(e, g[1]));
                box.appendChild(platz);
              });
            }
            /* „×“ an jedem Foto: sofort entfernen, um es neu aufzunehmen. Fotos aus früheren Sitzungen nur nach Rückfrage. */
            function wegKnopf(e, text) {
              var weg = document.createElement('button'); weg.type = 'button'; weg.className = 'weg';
              weg.setAttribute('aria-label', text + ' entfernen'); weg.textContent = '×';
              weg.onclick = function () {
                if (!e.neu && !e.sitzung && !confirm('Dieses gespeicherte Foto löschen?')) return;
                (e.neu ? Promise.resolve() : DB.del('fotos', e.f.id)).then(function () {
                  fotos.splice(fotos.indexOf(e), 1); zeigeFotos(); toast('Foto entfernt.');
                }).catch(fehler);
              };
              return weg;
            }
            function fotosHinzufuegen(dateien, kat) {
              return dateien.reduce(function (kette, file) {
                return kette.then(function () { return verkleinern(file, 1600, 'image/jpeg', 0.85); }).then(function (blob) {
                  var foto = { id: uid(), kundinId: aktuelleKundin(), behandlungId: bid, kategorie: kat, bild: blob, datum: heute() };
                  if (id) return DB.put('fotos', foto).then(function () { fotos.push({ f: foto, neu: false, sitzung: true }); });
                  fotos.push({ f: foto, neu: true });
                });
              }, Promise.resolve()).then(function () {
                zeigeFotos(); if (dateien.length) toast(id ? 'Foto gespeichert.' : 'Foto wird mit dem Termin gespeichert.');
              }).catch(fehler);
            }
            zeigeFotos();
            /* Allgemeine Fotos: wahlweise Kamera oder Fotomediathek */
            var datei = $('#fotoDatei', f), kamera = $('#fotoKamera', f);
            $('#fotoNeu', f).onclick = function () { datei.click(); };
            $('#fotoAufnehmen', f).onclick = function () { kamera.click(); };
            [datei, kamera].forEach(function (inp) {
              inp.addEventListener('change', function () {
                var kat = wert(f, 'fotoKat') || FOTO_KATEGORIEN[0], dateien = Array.prototype.slice.call(inp.files || []);
                inp.value = '';
                fotosHinzufuegen(dateien, kat);
              });
            });
            gesichtDatei.addEventListener('change', function () {
              var dateien = Array.prototype.slice.call(gesichtDatei.files || []).slice(0, 1);
              gesichtDatei.value = '';
              if (gesichtZiel) fotosHinzufuegen(dateien, gesichtZiel);
            });

            /* Vergleich mit der letzten früheren Hautanalyse dieser Kundin, die Karteikartenfotos hat */
            $('#vergleichen', f).onclick = function () {
              var kid = aktuelleKundin(), box = $('#vergleich', f);
              if (!kid) { toast('Bitte zuerst die Kundin wählen.'); return; }
              var datum = wert(f, 'datum') || heute();
              Promise.all([DB.by('behandlungen', 'kundinId', kid), DB.by('fotos', 'kundinId', kid)]).then(function (r) {
                var frueher = r[0].filter(function (x) { return x.id !== bid && x.art === 'Hautanalyse' && x.datum <= datum; })
                  .sort(function (a, c) { return a.datum < c.datum ? 1 : -1; });
                var vor = null, vorFotos = [];
                for (var i = 0; i < frueher.length && !vor; i++) {
                  vorFotos = r[1].filter(function (p) { return p.behandlungId === frueher[i].id && istGesichtsfoto(p.kategorie); });
                  if (vorFotos.length) vor = frueher[i];
                }
                if (!vor) { box.innerHTML = '<p class="leise">Keine frühere Hautanalyse mit Karteikartenfotos vorhanden.</p>'; return; }
                box.innerHTML = '<div class="vergleich"><div></div><div class="vk">' + esc(fmt(vor.datum)) + '</div><div class="vk">' + esc(fmt(datum)) + '</div>' +
                  GESICHT.map(function (g) {
                    var alt = vorFotos.filter(function (p) { return p.kategorie === g[0]; }).pop();
                    var jetzt = fotos.filter(function (e) { return e.f.kategorie === g[0]; }).pop();
                    return '<div class="vk">' + esc(g[1]) + '</div>' +
                      '<div class="vb">' + (alt ? '<img alt="" src="' + url(alt.bild) + '">' : '–') + '</div>' +
                      '<div class="vb">' + (jetzt ? '<img alt="" src="' + url(jetzt.f.bild) + '">' : '–') + '</div>';
                  }).join('') + '</div>';
              }).catch(fehler);
            };

            f.addEventListener('submit', function (ev) {
              ev.preventDefault();
              var ok = pruefen(f);
              var datumFeld = f.elements.datum.closest('.feld');
              if (wert(f, 'datum') > heute() && !datumFeld.classList.contains('ungueltig')) {
                datumFeld.classList.add('ungueltig');
                datumFeld.insertAdjacentHTML('beforeend', '<div class="fehlertext auto">Termine werden nach der Behandlung erfasst – das Datum darf nicht in der Zukunft liegen.</div>');
                datumFeld.scrollIntoView({ block: 'center', behavior: 'smooth' });
                ok = false;
              }
              if (!ok) {
                var falsch = $('.feld.ungueltig', f), s = falsch && falsch.closest('[data-s]');
                if (f.classList.contains('gefuehrt') && s) { zeigeSchritt(+s.getAttribute('data-s'), true); falsch.scrollIntoView({ block: 'center' }); }
                return;
              }
              var kid = aktuelleKundin();
              var neueFotos = fotos.filter(function (e) { return e.neu; });
              if (!fotoErlaubt(ewm[kid]) && neueFotos.some(function (e) { return !istGesichtsfoto(e.f.kategorie); })) {
                toast('Für diese Kundin liegt keine Einwilligung zur Foto-Dokumentation vor. Bitte die Fotos entfernen.');
                return;
              }
              var art = wert(f, 'art'), wl = art === 'Wimpernlifting', lift = wl || art === 'Augenbrauenlifting', mu = art === 'Make-up';
              var neu = {
                id: bid, kundinId: kid, datum: wert(f, 'datum'), art: art,
                padTyp: wl ? wert(f, 'padTyp') : '', groesse: wl ? wert(f, 'groesse') : '',
                lotionen: lift ? wert(f, 'lotionen') : '', lotion1Min: lift ? zahl(wert(f, 'lotion1Min')) : null, lotion2Min: lift ? zahl(wert(f, 'lotion2Min')) : null,
                farbe: lift ? wert(f, 'farbe') : '', luftfeuchtigkeitProzent: lift ? zahl(wert(f, 'luftfeuchtigkeitProzent')) : null,
                raumtemperaturC: lift ? zahl(wert(f, 'raumtemperaturC')) : null, lotionZonen: lift ? werte(f, 'lotionZonen') : [],
                look: mu ? wert(f, 'look') : '', augenform: mu ? wert(f, 'augenform') : '',
                haut: art === 'Hautanalyse' ? hautLesen(f) : null,
                ergebnisAnmerkung: wert(f, 'ergebnisAnmerkung')
              };
              DB.put('behandlungen', neu).then(function () {
                return Promise.all(neueFotos.map(function (e) { e.f.kundinId = kid; return DB.put('fotos', e.f); }));
              }).then(function () { toast('Termin gespeichert.'); ersetze(waehlen ? '/' : '/kundin/' + kid); }).catch(fehler);
            });
            var l = $('#loeschen', el);
            if (l) l.addEventListener('click', function () {
              if (!confirm('Diesen Termin mit allen Fotos löschen?')) return;
              DB.deleteBehandlung(bid).then(function () { toast('Gelöscht.'); ersetze('/kundin/' + kundinId); }).catch(fehler);
            });
          }
        };
      });
    });
  }

  /* ---------- Termine (dokumentierte Behandlungen) ---------- */
  /* Laufendes Jahr: Abschnitte nach Monaten. Vergangene Jahre: aufklappbare Jahresgruppe, darin Abschnitte nach Monaten. */
  function viewTermine() {
    return termineMitKundin().then(function (d) {
      var html = '<a class="knopf voll" href="#/termin/neu" style="margin-bottom:16px">+ Termin erfassen</a>';
      if (d.termine.length) {
        html += '<div class="suche"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
          '<input type="search" id="suche" placeholder="Name oder Behandlung suchen" aria-label="Termine durchsuchen" autocomplete="off"></div>';
      } else html += '<div class="karte"><p class="leer">Noch keine Termine erfasst.</p></div>';

      var diesesJahr = parseISO(heute()).getFullYear();
      var jahre = [];
      d.termine.forEach(function (t) {
        var dt = parseISO(t.b.datum), j = dt.getFullYear(), m = dt.getMonth();
        var jg = jahre[jahre.length - 1];
        if (!jg || jg.jahr !== j) { jg = { jahr: j, monate: [], anzahl: 0 }; jahre.push(jg); }
        var mg = jg.monate[jg.monate.length - 1];
        if (!mg || mg.monat !== m) { mg = { monat: m, eintraege: [] }; jg.monate.push(mg); }
        mg.eintraege.push(t); jg.anzahl++;
      });
      function monatHtml(mg, jahr, mitJahr) {
        var titel = new Date(jahr, mg.monat, 1).toLocaleDateString('de-DE', mitJahr ? { month: 'long', year: 'numeric' } : { month: 'long' });
        return '<div class="karte" data-gruppe><h3>' + esc(titel) + ' <span class="leise">(' + mg.eintraege.length + ')</span></h3><ul class="liste">' +
          mg.eintraege.map(function (t) {
            return terminZeile(t).replace('<li>', '<li data-suche="' + esc((name(t.k) + ' ' + (t.k ? t.k.nachname + ' ' + t.k.vorname : '') + ' ' + t.b.art).toLowerCase()) + '">');
          }).join('') + '</ul></div>';
      }
      jahre.forEach(function (jg) {
        if (jg.jahr >= diesesJahr) {
          html += jg.monate.map(function (mg) { return monatHtml(mg, jg.jahr, true); }).join('');
        } else {
          html += '<details class="jahr" data-jahr><summary><span class="jahr-titel">' + jg.jahr + '</span><span class="leise">' + jg.anzahl + ' Termin' + (jg.anzahl === 1 ? '' : 'e') +
            '</span></summary><div class="jahr-inhalt">' + jg.monate.map(function (mg) { return monatHtml(mg, jg.jahr, false); }).join('') + '</div></details>';
        }
      });
      if (d.termine.length) html += '<div class="karte hidden" id="keintreffer"><p class="leer">Keine Treffer.</p></div>';
      return {
        titel: 'Termine', html: html,
        nach: function (el) {
          var s = $('#suche', el); if (!s) return;
          s.addEventListener('input', function () {
            var q = s.value.trim().toLowerCase(), gesamt = 0;
            $$('[data-gruppe]', el).forEach(function (g) {
              var n = 0;
              $$('li[data-suche]', g).forEach(function (li) { var ok = li.getAttribute('data-suche').indexOf(q) >= 0; li.classList.toggle('hidden', !ok); if (ok) n++; });
              g.classList.toggle('hidden', n === 0); g.setAttribute('data-treffer', n); gesamt += n;
            });
            /* Jahresgruppen: ohne Treffer ausblenden, bei Suche mit Treffern aufklappen, ohne Suche wieder zuklappen */
            $$('[data-jahr]', el).forEach(function (j) {
              var n = $$('[data-gruppe]', j).reduce(function (summe, g) { return summe + Number(g.getAttribute('data-treffer')); }, 0);
              j.classList.toggle('hidden', n === 0);
              j.open = q !== '' && n > 0;
            });
            $('#keintreffer', el).classList.toggle('hidden', gesamt > 0);
          });
        }
      };
    });
  }

  /* ---------- Einstellungen ---------- */
  function sicherungErstellen() {
    return DB.exportAll().then(function (daten) {
      var dateiname = 'vs-crm-sicherung-' + heute() + '.json';
      var blob = new Blob([JSON.stringify(daten)], { type: 'application/json' });
      var mobil = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      var datei = null;
      try { datei = new File([blob], dateiname, { type: 'application/json' }); } catch (e) { datei = null; }
      if (mobil && datei && navigator.canShare && navigator.canShare({ files: [datei] })) {
        return navigator.share({ files: [datei], title: dateiname }).then(function () { return true; }, function (e) {
          if (e && e.name === 'AbortError') return false; throw e;
        });
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = dateiname;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      return true;
    }).then(function (ok) {
      if (!ok) return false;
      return einstellungen().then(function (e) { e.letzteSicherungAm = new Date().toISOString(); return DB.put('einstellungen', e); }).then(function () { return true; });
    });
  }

  function viewEinstellungen() {
    return Promise.all([einstellungen()].concat(DB.stores.map(function (s) { return DB.count(s); }))).then(function (r) {
      var e = r[0], anzahl = {};
      DB.stores.forEach(function (s, i) { anzahl[s] = r[i + 1]; });
      var logoSrc = e.logo ? url(e.logo) : 'assets/platzhalter/logo.svg';
      var kugelSrc = e.discokugel ? url(e.discokugel) : 'assets/platzhalter/discokugel.svg';
      var html =
        '<form id="marke" novalidate class="karte"><h2>Erscheinungsbild</h2><p class="leise">Diese Angaben werden nur auf diesem Gerät gespeichert.</p>' +
        fText('studioName', 'Studioname', e.studioName) +
        fText('claim', 'Claim', e.claim) +
        '<button class="knopf voll" type="submit">Texte speichern</button>' +
        '<div class="zwei" style="margin-top:16px">' +
        '<div><div class="label" style="font-weight:600;font-size:14px;margin-bottom:6px">Logo</div><div class="bildbox"><img src="' + esc(logoSrc) + '" alt="Logo"></div><div class="knopfreihe">' +
        '<button type="button" class="knopf zweit" data-bild="logo">Wählen</button><button type="button" class="knopf zweit" data-kamera="logo" aria-label="Logo aufnehmen">' + KAMERA_SVG + '</button>' + (e.logo ? '<button type="button" class="knopf gefahr" data-weg="logo">Entfernen</button>' : '') + '</div></div>' +
        '<div><div class="label" style="font-weight:600;font-size:14px;margin-bottom:6px">Discokugel</div><div class="bildbox"><img src="' + esc(kugelSrc) + '" alt=""></div><div class="knopfreihe">' +
        '<button type="button" class="knopf zweit" data-bild="discokugel">Wählen</button><button type="button" class="knopf zweit" data-kamera="discokugel" aria-label="Discokugel aufnehmen">' + KAMERA_SVG + '</button>' + (e.discokugel ? '<button type="button" class="knopf gefahr" data-weg="discokugel">Entfernen</button>' : '') + '</div></div>' +
        '</div><input type="file" id="bildDatei" accept="image/*" class="hidden"><input type="file" id="bildKamera" accept="image/*" capture="environment" class="hidden"></form>' +

        '<div class="karte"><h2>Sicherung</h2><p>Letzte Sicherung: <strong>' + esc(e.letzteSicherungAm ? fmtZeit(e.letzteSicherungAm) : 'noch keine') + '</strong></p>' +
        '<p class="leise">Die Sicherung enthält alle Daten inklusive Fotos als JSON-Datei. Auf dem iPhone „In Dateien sichern“ wählen. Die Datei ist nicht verschlüsselt – bitte sicher aufbewahren.</p>' +
        '<button type="button" class="knopf voll" id="sichern">Sicherung erstellen</button>' +
        '<input type="file" id="sicherungDatei" accept=".json,application/json" class="hidden">' +
        '<div class="knopfreihe"><button type="button" class="knopf zweit" id="wiederherstellen">Sicherung wiederherstellen</button></div></div>' +

        (DB.demo ? '<div class="karte hinweis warn"><h2>Vorschau-Modus</h2><p>Sie sehen Beispieldaten. Sie liegen getrennt von den echten Daten.</p>' +
          '<button type="button" class="knopf zweit voll" id="demoReset">Beispieldaten zurücksetzen</button></div>' : '') +

        '<div class="karte"><h2>Info</h2><dl class="daten">' +
        '<dt>Kundinnen</dt><dd>' + anzahl.kundinnen + '</dd><dt>Termine</dt><dd>' + anzahl.behandlungen + '</dd><dt>Fotos</dt><dd>' + anzahl.fotos + '</dd>' +
        '<dt>Speicher</dt><dd id="speicher">wird ermittelt …</dd><dt>Version</dt><dd>' + APP_VERSION + '</dd></dl>' +
        '<p class="fusszeile">Schriften: Mazius Display von Collletttivo (Alberto Casagrande, Luigi Gorlero, Nunzio Mazzaferro) · Great Vibes · Montserrat – jeweils SIL Open Font License 1.1</p></div>';

      return {
        titel: 'Einstellungen', html: html,
        nach: function (el) {
          var fm = $('#marke', el);
          fm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            einstellungen().then(function (x) { x.studioName = wert(fm, 'studioName'); x.claim = wert(fm, 'claim'); return DB.put('einstellungen', x); })
              .then(function () { toast('Gespeichert.'); render(); }).catch(fehler);
          });
          /* Markenbilder: „Wählen“ = Fotomediathek/Dateien, Kamera-Knopf = direkt aufnehmen */
          var bildDatei = $('#bildDatei', el), bildKamera = $('#bildKamera', el), ziel = null;
          $$('[data-bild]', el).forEach(function (b) { b.onclick = function () { ziel = b.getAttribute('data-bild'); bildDatei.click(); }; });
          $$('[data-kamera]', el).forEach(function (b) { b.onclick = function () { ziel = b.getAttribute('data-kamera'); bildKamera.click(); }; });
          [bildDatei, bildKamera].forEach(function (inp) {
            inp.addEventListener('change', function () {
              var file = inp.files && inp.files[0]; inp.value = '';
              if (!file || !ziel) return;
              var job = file.type === 'image/svg+xml' ? Promise.resolve(file.slice(0, file.size, 'image/svg+xml')) : verkleinern(file, 800, 'image/png');
              job.then(function (blob) { return einstellungen().then(function (x) { x[ziel] = blob; return DB.put('einstellungen', x); }); })
                .then(function () { toast('Bild gespeichert.'); render(); }).catch(fehler);
            });
          });
          $$('[data-weg]', el).forEach(function (b) {
            b.onclick = function () {
              var n = b.getAttribute('data-weg');
              einstellungen().then(function (x) { delete x[n]; return DB.put('einstellungen', x); }).then(function () { toast('Entfernt.'); render(); }).catch(fehler);
            };
          });

          $('#sichern', el).onclick = function () {
            sicherungErstellen().then(function (ok) { if (ok) { toast('Sicherung erstellt.'); render(); } }).catch(fehler);
          };
          var sd = $('#sicherungDatei', el);
          $('#wiederherstellen', el).onclick = function () { sd.click(); };
          sd.addEventListener('change', function () {
            var file = sd.files && sd.files[0]; sd.value = '';
            if (!file) return;
            file.text().then(function (t) {
              var obj; try { obj = JSON.parse(t); } catch (x) { throw new Error('Die Datei ist keine gültige Sicherung dieser App.'); }
              if (!obj || obj.format !== 'vs-crm-sicherung') throw new Error('Die Datei ist keine gültige Sicherung dieser App.');
              var n = (obj.daten && obj.daten.kundinnen || []).length;
              if (!confirm('Sicherung vom ' + fmtZeit(obj.erstelltAm) + ' mit ' + n + ' Kundin(nen) wiederherstellen?\n\nAlle aktuellen Daten auf diesem Gerät werden dabei ersetzt.')) return false;
              return DB.importAll(obj).then(function () { return true; });
            }).then(function (ok) { if (ok) { toast('Sicherung wiederhergestellt.'); render(); } }).catch(fehler);
          });

          var dr = $('#demoReset', el);
          if (dr) dr.onclick = function () {
            if (!confirm('Beispieldaten zurücksetzen?')) return;
            Promise.all(DB.stores.map(function (s) { return DB.clear(s); })).then(beispieldaten).then(function () { toast('Zurückgesetzt.'); render(); }).catch(fehler);
          };

          var sp = $('#speicher', el);
          var teile = [];
          var p1 = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(function (x) {
            teile[0] = (x.usage / 1048576).toFixed(1).replace('.', ',') + ' MB belegt';
          }) : Promise.resolve();
          var p2 = navigator.storage && navigator.storage.persisted ? navigator.storage.persisted().then(function (p) {
            teile[1] = p ? 'dauerhaft geschützt' : 'nicht dauerhaft geschützt';
          }) : Promise.resolve();
          Promise.all([p1, p2]).then(function () { sp.textContent = teile.filter(Boolean).join(' · ') || 'unbekannt'; }, function () { sp.textContent = 'unbekannt'; });
        }
      };
    });
  }

  /* ---------- Beispieldaten (nur Vorschau-Modus, frei erfunden) ---------- */
  function beispielbild(text, farbe1, farbe2) {
    return new Promise(function (resolve) {
      var c = document.createElement('canvas'); c.width = 600; c.height = 600;
      var g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 600, 600);
      gr.addColorStop(0, farbe1); gr.addColorStop(1, farbe2);
      g.fillStyle = gr; g.fillRect(0, 0, 600, 600);
      g.fillStyle = '#F3F0EC'; g.font = '600 44px sans-serif'; g.textAlign = 'center';
      g.fillText(text, 300, 310);
      c.toBlob(function (b) { resolve(b); }, 'image/jpeg', 0.85);
    });
  }

  function beispieldaten() {
    var h = heute(), j = new Date().getFullYear();
    function geb(jahr, inTagen) { var d = parseISO(addDays(h, inTagen)); return jahr + '-' + pad(d.getMonth() + 1) + '-' + pad(Math.min(d.getDate(), 28)); }
    var anna = { id: uid(), vorname: 'Anna', nachname: 'Muster', geburtsdatum: geb(j - 34, 6), notizen: 'Empfindliche Augen – Lotion kürzer einwirken lassen.', angelegtAm: new Date().toISOString() };
    var lena = { id: uid(), vorname: 'Lena', nachname: 'Beispiel', geburtsdatum: geb(j - 27, 120), notizen: '', angelegtAm: new Date().toISOString() };
    var mia = { id: uid(), vorname: 'Mia', nachname: 'Probe', geburtsdatum: geb(j - 41, 200), notizen: '', angelegtAm: new Date().toISOString() };
    var bAnna1 = { id: uid(), kundinId: anna.id, datum: addDays(h, -42), art: 'Wimpernlifting', padTyp: 'Silikon', groesse: 'M', lotionen: 'Set A', lotion1Min: 8, lotion2Min: 6, farbe: 'Schwarz', luftfeuchtigkeitProzent: 45, raumtemperaturC: 22, lotionZonen: ['Mitte', 'Außen'], look: '', augenform: '', ergebnisAnmerkung: 'Schöner Schwung, gut gehalten.' };
    var bAnna2 = { id: uid(), kundinId: anna.id, datum: addDays(h, -2), art: 'Wimpernlifting', padTyp: 'Silikon', groesse: 'M', lotionen: 'Set A', lotion1Min: 7, lotion2Min: 6, farbe: 'Schwarz', luftfeuchtigkeitProzent: 47, raumtemperaturC: 22, lotionZonen: ['Mitte', 'Außen'], look: '', augenform: '', ergebnisAnmerkung: 'Einwirkzeit verkürzt, sehr zufrieden.' };
    var bLena1 = { id: uid(), kundinId: lena.id, datum: addDays(h, -14), art: 'Augenbrauenlifting', padTyp: '', groesse: '', lotionen: 'Set B', lotion1Min: 6, lotion2Min: 5, farbe: 'Dunkelbraun', luftfeuchtigkeitProzent: 50, raumtemperaturC: 21.5, lotionZonen: ['Innen'], look: '', augenform: '', ergebnisAnmerkung: '' };
    var bLena2 = { id: uid(), kundinId: lena.id, datum: addDays(h, -5), art: 'Make-up', padTyp: '', groesse: '', lotionen: '', lotion1Min: null, lotion2Min: null, farbe: '', luftfeuchtigkeitProzent: null, raumtemperaturC: null, lotionZonen: [], look: 'Natürlich', augenform: 'Mandelform', ergebnisAnmerkung: 'Hochzeitsgast' };
    /* Hautanalysen (Vorjahr und aktuell) mit strukturierten Angaben und Karteikartenfotos */
    var hautAlt = { einwilligung: 'ja', abgeschminkt: 'ja', gefuehl: ['Uneben / Rau'], gefuehlNotiz: 'Wangen trocken', kollagen: 'eher langsam', kollagenSekunden: 4,
      poren: 'gemischtporig', veraenderungen: ['Trockenheit / Spannungsgefühl', 'Augenschatten', 'Tränensäcke / Schwellungen'], veraenderungenNotiz: '',
      einkauf: ['Supermarkt / Drogerie'], reinigung: ['abends'], reinigungNotiz: '', gesichtswasser: ['keines'], gesichtswasserNotiz: '', serum: ['keines'], serumNotiz: '',
      pflege: ['Tagespflege'], pflegeNotiz: '', augenpflege: ['keine'], augenpflegeNotiz: '', peeling: 'nein', peelingNotiz: '', masken: 'ja', maskenNotiz: 'ca. 1× im Monat',
      prio1: 'Trockenheit reduzieren', prio2: 'Tränensäcke', folgeTyp: 'Produktanwendung', folgeDatum: (j - 1) + '-03-25' };
    var hautNeu = Object.assign({}, hautAlt, { gefuehl: ['Weich'], gefuehlNotiz: '', kollagen: 'eher schnell', kollagenSekunden: 2,
      veraenderungen: ['Augenschatten'], reinigung: ['morgens', 'abends'], serum: ['abends'], pflege: ['24h Pflege'], augenpflege: ['morgens', 'abends'],
      prio1: 'mehr Glow', prio2: 'Tränensäcke', folgeTyp: '', folgeDatum: '' });
    var bMia1 = { id: uid(), kundinId: mia.id, datum: addDays(h, -70), art: 'Hautanalyse', haut: hautNeu, ergebnisAnmerkung: 'Verwöhnprogramm durchgeführt, Haut deutlich ausgeglichener. Variante Basis gewählt.' };
    var bMiaAlt = { id: uid(), kundinId: mia.id, datum: (j - 1) + '-03-18', art: 'Hautanalyse', haut: hautAlt, ergebnisAnmerkung: 'Erste Hautanalyse. Offen für Produktempfehlung, Variante Optimal; Bestellung aufgegeben.' };
    /* Termine aus den Vorjahren (für die Jahresgruppen in der Termine-Ansicht) */
    function alt(k, jahr, mmtt, art, felder) {
      var b = { id: uid(), kundinId: k.id, datum: jahr + '-' + mmtt, art: art, padTyp: '', groesse: '', lotionen: '', lotion1Min: null, lotion2Min: null, farbe: '',
        luftfeuchtigkeitProzent: null, raumtemperaturC: null, lotionZonen: [], look: '', augenform: '', ergebnisAnmerkung: '' };
      Object.keys(felder || {}).forEach(function (n) { b[n] = felder[n]; });
      return b;
    }
    var wl = { padTyp: 'Silikon', groesse: 'M', lotionen: 'Set A', lotion1Min: 8, lotion2Min: 6, farbe: 'Schwarz', luftfeuchtigkeitProzent: 46, raumtemperaturC: 22, lotionZonen: ['Mitte', 'Außen'] };
    var bl = { lotionen: 'Set B', lotion1Min: 6, lotion2Min: 5, farbe: 'Dunkelbraun', luftfeuchtigkeitProzent: 52, raumtemperaturC: 21, lotionZonen: ['Innen'] };
    var vorjahre = [
      alt(anna, j - 1, '11-14', 'Wimpernlifting', wl),
      alt(anna, j - 1, '09-22', 'Wimpernlifting', Object.assign({}, wl, { ergebnisAnmerkung: 'Leicht überlockt außen – nächstes Mal Größe S.' })),
      alt(lena, j - 1, '09-03', 'Augenbrauenlifting', bl),
      alt(lena, j - 1, '06-10', 'Make-up', { look: 'Abend', augenform: 'Mandelform', ergebnisAnmerkung: 'Abiball' }),
      bMiaAlt,
      alt(anna, j - 1, '03-02', 'Wimpernlifting', wl),
      alt(anna, j - 2, '12-05', 'Wimpernlifting', wl),
      alt(lena, j - 2, '10-20', 'Make-up', { look: 'Natürlich', augenform: 'Mandelform' }),
      alt(anna, j - 2, '05-08', 'Wimpernlifting', Object.assign({}, wl, { ergebnisAnmerkung: 'Erstbehandlung.' }))
    ];
    var puts = vorjahre.map(function (b) { return DB.put('behandlungen', b); }).concat([
      DB.put('kundinnen', anna), DB.put('kundinnen', lena), DB.put('kundinnen', mia),
      DB.put('behandlungen', bAnna1), DB.put('behandlungen', bAnna2), DB.put('behandlungen', bLena1), DB.put('behandlungen', bLena2), DB.put('behandlungen', bMia1),
      DB.put('anamnesen', { id: uid(), kundinId: anna.id, datum: (j - 2) + '-05-08', vorherWimpernlifting: 'nein', vorherBrauenlifting: 'nein', allergien: 'ja', allergienText: 'Heuschnupfen', kreislaufEpilepsieDiabetesPanik: 'nein' }),
      DB.put('anamnesen', { id: uid(), kundinId: mia.id, datum: (j - 1) + '-03-18', vorherWimpernlifting: 'ja', vorherBrauenlifting: 'nein', allergien: 'nein', allergienText: '', kreislaufEpilepsieDiabetesPanik: 'nein' }),
      DB.put('einwilligungen', { kundinId: anna.id, fotoDokumentation: 'ja', veroeffentlichung: 'nein', instagramName: '', widerrufenAm: '', datenschutzUnterschriebenAm: (j - 2) + '-05-08', einverstaendnisUnterschriebenAm: (j - 2) + '-05-08', stornoUnterschriebenAm: (j - 2) + '-05-08' }),
      DB.put('einwilligungen', { kundinId: lena.id, fotoDokumentation: 'nein', veroeffentlichung: 'nein', instagramName: '', widerrufenAm: '', datenschutzUnterschriebenAm: (j - 2) + '-10-20', einverstaendnisUnterschriebenAm: (j - 2) + '-10-20', stornoUnterschriebenAm: (j - 2) + '-10-20' }),
      DB.put('befunde', { kundinId: anna.id, datum: (j - 2) + '-05-08', laengeInnen: 6, laengeMitte: 8.5, laengeAussen: 7, merkmale: ['fein', 'gerade'], sonstiges: '', augenform: 'Schlupflid' })
    ]);
    return Promise.all(puts).then(function () {
      return Promise.all([beispielbild('Vorher', '#B6AAA0', '#82766F'), beispielbild('Nachher', '#C6A4A5', '#652A39'), beispielbild('Detail', '#82766F', '#211D1D'),
        beispielbild('Links ' + (j - 1), '#B6AAA0', '#82766F'), beispielbild('Vorne ' + (j - 1), '#B6AAA0', '#82766F'), beispielbild('Rechts ' + (j - 1), '#B6AAA0', '#82766F'),
        beispielbild('Links ' + j, '#C6A4A5', '#652A39'), beispielbild('Vorne ' + j, '#C6A4A5', '#652A39'), beispielbild('Rechts ' + j, '#C6A4A5', '#652A39')]);
    }).then(function (b) {
      return Promise.all([
        DB.put('fotos', { id: uid(), kundinId: anna.id, behandlungId: bAnna1.id, kategorie: 'Vorher', bild: b[0], datum: bAnna1.datum }),
        DB.put('fotos', { id: uid(), kundinId: anna.id, behandlungId: bAnna1.id, kategorie: 'Nachher', bild: b[1], datum: bAnna1.datum }),
        DB.put('fotos', { id: uid(), kundinId: anna.id, behandlungId: bAnna1.id, kategorie: 'Sonstiges', bild: b[2], datum: bAnna1.datum }),
        DB.put('fotos', { id: uid(), kundinId: mia.id, behandlungId: bMiaAlt.id, kategorie: 'Gesicht links', bild: b[3], datum: bMiaAlt.datum }),
        DB.put('fotos', { id: uid(), kundinId: mia.id, behandlungId: bMiaAlt.id, kategorie: 'Gesicht vorne', bild: b[4], datum: bMiaAlt.datum }),
        DB.put('fotos', { id: uid(), kundinId: mia.id, behandlungId: bMiaAlt.id, kategorie: 'Gesicht rechts', bild: b[5], datum: bMiaAlt.datum }),
        DB.put('fotos', { id: uid(), kundinId: mia.id, behandlungId: bMia1.id, kategorie: 'Gesicht links', bild: b[6], datum: bMia1.datum }),
        DB.put('fotos', { id: uid(), kundinId: mia.id, behandlungId: bMia1.id, kategorie: 'Gesicht vorne', bild: b[7], datum: bMia1.datum }),
        DB.put('fotos', { id: uid(), kundinId: mia.id, behandlungId: bMia1.id, kategorie: 'Gesicht rechts', bild: b[8], datum: bMia1.datum })
      ]);
    }).then(function () {
      return einstellungen().then(function (e) { e.demoGeladen = DEMO_STAND; return DB.put('einstellungen', e); });
    });
  }

  /* ---------- Start ---------- */
  function start() {
    inhalt = $('#inhalt');
    if (DB.demo) $('#demo-band').classList.remove('hidden');
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    var lokal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || lokal)) {
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('Offline-Modus nicht verfügbar', e); });
    }
    var vorbereitung = DB.demo ? einstellungen().then(function (e) { if (e.demoGeladen !== DEMO_STAND) return Promise.all(DB.stores.map(function (s) { return DB.clear(s); })).then(beispieldaten); }) : Promise.resolve();
    vorbereitung.catch(fehler).then(function () {
      window.addEventListener('hashchange', render);
      render();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
