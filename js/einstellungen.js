// Seite "Einstellungen": Installation als App, Offline-Betrieb, Backup
window.Einstellungen = (function () {
  const sicher = Standort.sicher;
  const SCHLUESSEL = ['standort', 'standorte', 'equipment', 'orte', 'shotlists', 'shotlistZiel', 'objekthoehe'];
  const MELDUNG = 'cinematic.meldung';
  let angebot = null, wurzelEl = null, gewaehlt = null;

  // ---------- Installation und Offline ----------
  const installiert = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); angebot = e; installZeigen(); });
  window.addEventListener('appinstalled', () => { angebot = null; installZeigen(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  function installZeigen() {
    const ziel = document.getElementById('installTeil');
    if (!ziel) return;
    ziel.innerHTML = installiert() ? '<p>Du nutzt CINEMATIC bereits als installierte App.</p>' :
      angebot ? '<p>CINEMATIC kann auf diesem Gerät installiert werden.</p><button type="button" class="knopf haupt" data-installieren>App installieren</button>' :
      '<p class="leise">Windows (Edge, Chrome): Symbol "Installieren" in der Adresszeile oder im Browser-Menü.<br>' +
      'Android (Chrome): Menü ⋮, dann "App installieren" oder "Zum Startbildschirm hinzufügen".<br>' +
      'iPhone / iPad (Safari): Teilen-Symbol, dann "Zum Home-Bildschirm".</p>';
  }

  async function offlineZeigen() {
    const ziel = document.getElementById('offlineTeil');
    if (!ziel) return;
    let bereit = false;
    try { bereit = !!(await caches.match('index.html', { ignoreSearch: true })); } catch (e) { /* kein Cache */ }
    ziel.textContent = bereit ? 'Bereit: Die App startet auch ohne Internet.' :
      'Noch nicht bereit. Lade die Seite einmal mit Internetverbindung neu.';
  }

  async function speicherZeigen() {
    const ziel = document.getElementById('speicherTeil');
    if (!ziel || !navigator.storage || !navigator.storage.persisted) return;
    const dauerhaft = await navigator.storage.persisted();
    ziel.innerHTML = dauerhaft ? '<p class="leise">Der Browser behält deine Daten dauerhaft.</p>' :
      '<p class="leise">Der Browser darf Daten bei Speichermangel löschen.</p><button type="button" class="knopf" data-dauerhaft>Dauerhaft speichern anfragen</button>';
  }

  // ---------- Prüfen der Backup-Datei: nur bekannte Felder mit passendem Typ ----------
  const text = (w, max) => typeof w === 'string' ? w.slice(0, max) : '';
  const zahl = (w, min, max) => typeof w === 'number' && w >= min && w <= max ? w : null;
  const kennung = (w) => typeof w === 'string' && /^[\w-]{1,40}$/.test(w) ? w : '';
  const liste = (w, pruefen) => (Array.isArray(w) ? w : []).map(pruefen).filter(Boolean);
  const zone = (w) => {
    if (typeof w !== 'string') return undefined;
    try { new Intl.DateTimeFormat('de', { timeZone: w }); return w; } catch (e) { return undefined; }
  };

  function punkt(o) {
    if (!o || zahl(o.lat, -90, 90) === null || zahl(o.lon, -180, 180) === null) return null;
    const p = { lat: o.lat, lon: o.lon, name: text(o.name, 120), region: text(o.region, 200), zone: zone(o.zone) };
    if (zahl(o.genauigkeit, 0, 1e8) !== null) p.genauigkeit = o.genauigkeit;
    return p;
  }

  const ort = (o) => {
    const p = punkt(o), id = o && kennung(o.id);
    return p && id ? { id, name: p.name || 'Drehort', lat: p.lat, lon: p.lon, region: p.region, zone: p.zone, notiz: text(o.notiz, 2000) } : null;
  };

  const geraet = (e) => {
    const id = e && kennung(e.id);
    if (!id || !text(e.name, 80)) return null;
    const typen = ['Kamera', 'Objektiv', 'Monitor', 'Stativ', 'ND-Filter', 'Ton', 'Licht', 'Sonstiges'];
    const g = { id, typ: typen.includes(e.typ) ? e.typ : 'Sonstiges', name: text(e.name, 80), notiz: text(e.notiz, 160) };
    if (zahl(e.von, 1, 2000) !== null) { g.von = e.von; g.bis = zahl(e.bis, 1, 2000) || e.von; }
    return g;
  };

  const shot = (s) => s && kennung(s.id) ?
    { id: s.id, titel: text(s.titel, 120), notiz: text(s.notiz, 500), fertig: s.fertig === true } : null;
  const shotliste = (l) => l && kennung(l.id) ?
    { id: l.id, name: text(l.name, 80) || 'Shotlist', ort: kennung(l.ort), shots: liste(l.shots, shot) } : null;

  const PRUEFER = {
    standort: punkt,
    standorte: (w) => liste(w, punkt).slice(0, 5),
    equipment: (w) => liste(w, geraet),
    orte: (w) => liste(w, ort),
    shotlists: (w) => liste(w, shotliste),
    shotlistZiel: (w) => kennung(w) || null,
    objekthoehe: (w) => zahl(w, 0.01, 10000)
  };

  function pruefen(roh) {
    if (!roh || roh.app !== 'CINEMATIC' || roh.version !== 1 || !roh.daten || typeof roh.daten !== 'object')
      throw new Error('Das ist keine CINEMATIC-Backup-Datei.');
    const daten = {};
    SCHLUESSEL.forEach((k) => {
      if (!(k in roh.daten)) return;
      const w = PRUEFER[k](roh.daten[k]);
      if (w !== null) daten[k] = w;
    });
    const fotos = liste(roh.fotos, (f) => f && kennung(f.id) && kennung(f.ort) &&
      typeof f.bild === 'string' && f.bild.startsWith('data:image/jpeg;base64,') ? f : null);
    return { daten, fotos, erstellt: text(roh.erstellt, 40) };
  }

  // ---------- Export ----------
  const alsText = (blob) => new Promise((ok, fehler) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => fehler(r.error);
    r.readAsDataURL(blob);
  });

  function alsBild(url) {
    const roh = atob(url.slice(url.indexOf(',') + 1));
    const bytes = new Uint8Array(roh.length);
    for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
    return new Blob([bytes], { type: 'image/jpeg' });
  }

  async function exportieren() {
    const daten = {};
    SCHLUESSEL.forEach((k) => {
      const w = Speicher.lesen(k, null);
      if (w !== null) daten[k] = w;
    });
    let fotos = [], ohneFotos = false;
    try {
      for (const f of await Fotos.alle()) fotos.push({ id: f.id, ort: f.ort, bild: await alsText(f.blob) });
    } catch (e) { fotos = []; ohneFotos = true; }
    const inhalt = JSON.stringify({ app: 'CINEMATIC', version: 1, erstellt: new Date().toISOString(), daten, fotos });
    const url = URL.createObjectURL(new Blob([inhalt], { type: 'application/json' }));
    const a = document.createElement('a');
    const d = new Date(), zwei = (n) => String(n).padStart(2, '0');
    a.href = url;
    a.download = 'cinematic-backup-' + d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return ohneFotos ? 'Backup ohne Fotos erstellt: Der Fotospeicher ist nicht verfügbar.' :
      'Backup erstellt (' + fotos.length + ' Fotos). Es liegt bei deinen Downloads.';
  }

  // ---------- Import ----------
  // Gleiche IDs: der Eintrag aus der Datei gewinnt
  function mischen(hier, datei) {
    const m = new Map(hier.map((e) => [e.id, e]));
    datei.forEach((e) => m.set(e.id, e));
    return Array.from(m.values());
  }

  function zusammen(k, hier, datei) {
    if (hier === null) return datei;
    if (k === 'orte' || k === 'shotlists' || k === 'equipment') return mischen(hier, datei);
    if (k === 'standorte') {
      const gleich = (a, b) => a.lat === b.lat && a.lon === b.lon;
      return hier.concat(datei.filter((d) => !hier.some((h) => gleich(h, d)))).slice(0, 5);
    }
    return hier;
  }

  async function importieren(backup, ersetzen) {
    const fotos = backup.fotos.map((f) => ({ id: f.id, ort: f.ort, blob: alsBild(f.bild) }));
    const vorher = SCHLUESSEL.map((k) => [k, localStorage.getItem('cinematic.' + k)]);
    const zuruecksetzen = () => vorher.forEach(([k, w]) => {
      if (w === null) localStorage.removeItem('cinematic.' + k); else localStorage.setItem('cinematic.' + k, w);
    });
    try {
      SCHLUESSEL.forEach((k) => {
        if (!(k in backup.daten)) {
          if (ersetzen) localStorage.removeItem('cinematic.' + k);
          return;
        }
        const neu = ersetzen ? backup.daten[k] : zusammen(k, Speicher.lesen(k, null), backup.daten[k]);
        if (!Speicher.schreiben(k, neu)) throw new Error('Der Browser-Speicher ist voll oder gesperrt.');
      });
      // Beim Ersetzen werden auch die vorhandenen Fotos entfernt
      if (fotos.length || ersetzen) await Fotos.importieren(fotos, ersetzen);
    } catch (e) {
      zuruecksetzen();
      throw new Error('Nichts wurde geändert. ' + (e && e.message ? e.message : 'Fotospeicher nicht verfügbar.'));
    }
  }

  // ---------- Seite ----------
  const html = () => '<div class="raster einst">' +
    '<section class="karte breit"><h2>Backup erstellen</h2>' +
    '<p class="leise">Sichert Drehorte, Fotos, Shotlists, Equipment und deine Standorte in eine Datei. ' +
    'Die Daten liegen nur in diesem Browser. So bringst du sie auch auf ein anderes Gerät.</p>' +
    '<button type="button" class="knopf haupt" data-export>Backup herunterladen</button>' +
    '<p class="leise" id="exportMeldung" role="status"></p></section>' +
    '<section class="karte breit"><h2>Backup einlesen</h2>' +
    '<label class="knopf datei">Backup-Datei wählen<input type="file" accept=".json,application/json" data-import></label>' +
    '<div id="importTeil"></div><p class="leise" id="importMeldung" role="status"></p></section>' +
    '<section class="karte"><h2>Installation</h2><div id="installTeil"></div></section>' +
    '<section class="karte"><h2>Offline und Speicher</h2><p id="offlineTeil">Wird geprüft …</p>' +
    '<p class="leise">Ohne Internet gibt es kein neues Wetter und keine Karte. Sonnenzeiten werden weiter berechnet.</p>' +
    '<div id="speicherTeil"></div></section>' +
    '<section class="karte breit"><h2>Datenquellen</h2><p class="leise">Wetter und Ortssuche: ' +
    '<a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0, nur nicht-kommerziell). Karte: ' +
    '<a href="https://openfreemap.org/">OpenFreeMap</a>. Gelände: <a href="https://mapterhorn.com/attribution">Mapterhorn</a>.</p></section></div>';

  async function dateiGewaehlt(datei) {
    const teil = wurzelEl.querySelector('#importTeil'), meldung = wurzelEl.querySelector('#importMeldung');
    teil.innerHTML = meldung.textContent = '';
    gewaehlt = null;
    try {
      let roh;
      try { roh = JSON.parse(await datei.text()); } catch (e) { throw new Error('Die Datei konnte nicht gelesen werden.'); }
      gewaehlt = pruefen(roh);
    } catch (e) { meldung.textContent = e.message; return; }
    const d = gewaehlt.daten, n = (k) => (d[k] || []).length;
    const datum = new Date(gewaehlt.erstellt);
    teil.innerHTML = '<p class="abstand">Backup' + (isNaN(datum) ? '' : ' vom ' + sicher(datum.toLocaleDateString('de-AT'))) + ': ' +
      'Drehorte: ' + n('orte') + ' · Fotos: ' + gewaehlt.fotos.length + ' · Shotlists: ' + n('shotlists') +
      ' · Equipment: ' + ('equipment' in d ? n('equipment') : 'Standard') + '</p>' +
      '<div class="knopfzeile"><button type="button" class="knopf haupt" data-einlesen="dazu">Hinzufügen</button>' +
      '<button type="button" class="knopf gefahr" data-einlesen="ersetzen">Alles ersetzen</button></div>' +
      '<p class="leise">"Hinzufügen" behält deine Daten. Gibt es einen Eintrag schon, gilt der Stand aus der Datei.</p>';
  }

  function binden(wurzel) {
    wurzelEl = wurzel.querySelector('.einst');
    gewaehlt = null;
    installZeigen();
    offlineZeigen();
    speicherZeigen();
    const fertig = sessionStorage.getItem(MELDUNG);
    if (fertig) {
      wurzel.querySelector('#importMeldung').textContent = fertig;
      sessionStorage.removeItem(MELDUNG);
    }

    wurzelEl.addEventListener('change', (ev) => {
      if (!ev.target.matches('[data-import]') || !ev.target.files[0]) return;
      dateiGewaehlt(ev.target.files[0]);
      ev.target.value = '';
    });

    wurzelEl.addEventListener('click', async (ev) => {
      const k = ev.target.closest('button');
      if (!k) return;
      if (k.matches('[data-export]')) {
        const meldung = wurzel.querySelector('#exportMeldung');
        k.disabled = true;
        meldung.textContent = 'Backup wird erstellt …';
        try { meldung.textContent = await exportieren(); } catch (e) { meldung.textContent = 'Backup fehlgeschlagen.'; }
        k.disabled = false;
      } else if (k.matches('[data-einlesen]') && gewaehlt) {
        const ersetzen = k.dataset.einlesen === 'ersetzen';
        if (ersetzen && !confirm('Alle Daten und Fotos in diesem Browser durch das Backup ersetzen?')) return;
        const meldung = wurzel.querySelector('#importMeldung');
        wurzel.querySelectorAll('[data-einlesen]').forEach((b) => { b.disabled = true; });
        meldung.textContent = 'Wird eingelesen …';
        try {
          await importieren(gewaehlt, ersetzen);
          sessionStorage.setItem(MELDUNG, 'Backup eingelesen.');
          location.reload();
        } catch (e) {
          meldung.textContent = e.message;
          wurzel.querySelectorAll('[data-einlesen]').forEach((b) => { b.disabled = false; });
        }
      } else if (k.matches('[data-installieren]') && angebot) {
        const a = angebot;
        angebot = null;
        a.prompt();
        await a.userChoice;
        installZeigen();
      } else if (k.matches('[data-dauerhaft]')) {
        const ok = await navigator.storage.persist();
        if (ok) speicherZeigen();
        else k.outerHTML = '<p class="leise">Der Browser hat abgelehnt. Nach der Installation als App klappt es oft. Mach regelmäßig ein Backup.</p>';
      }
    });
  }

  return { html, binden };
})();
