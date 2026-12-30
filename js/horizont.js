// Horizont: Wie hoch steht das Gelände in jeder Richtung? Daraus folgt, wann die Sonne wirklich scheint
window.Horizont = (function () {
  const G = Gelaende;
  const AUGE = 2;                     // Beobachterhöhe über dem Boden in Metern
  const START = 80, REICHWEITE = 60000;
  const RADIUS_ERDE = 6371000, BRECHUNG = 0.13;
  const SONNENRAND = 0.266;           // oberer Sonnenrand, Grad

  const zoomFuer = (d) => d < 3000 ? 12 : d < 12000 ? 11 : 9;
  const idVon = (o) => o.lat.toFixed(4) + ',' + o.lon.toFixed(4);
  let laeuft = '', fehler = { id: '', text: '' };

  const melden = () => window.dispatchEvent(new CustomEvent('horizont'));

  function profil() {
    const o = Standort.aktuell();
    if (!o) return null;
    return Speicher.lesen('horizonte', []).find((p) => p.id === idVon(o)) || null;
  }

  async function berechnen(o) {
    if (!G.canvasOk()) throw new Error('Dein Browser verfälscht Bilddaten (Datenschutz-Einstellung). Höhen sind so nicht lesbar.');
    const x0 = G.mx(o.lon), y0 = G.my(o.lat), m = G.meterJeEinheit(o.lat);
    const strecken = [];
    for (let d = START; d <= REICHWEITE; d += Math.max(20, d * 0.02)) strecken.push(d);

    const noetig = new Set([G.schluessel(x0, y0, 12)]);
    const punkt = (az, d) => {
      const w = az * Math.PI / 180;
      return [x0 + Math.sin(w) * d / m, y0 - Math.cos(w) * d / m];
    };
    for (let az = 0; az < 360; az++) {
      for (const d of strecken) {
        const [x, y] = punkt(az, d);
        noetig.add(G.schluessel(x, y, zoomFuer(d)));
      }
    }
    await G.laden(Array.from(noetig));

    const boden = G.hoehe(x0, y0, 12);
    const winkel = [], distanz = [];
    for (let az = 0; az < 360; az++) {
      let max = -Math.PI / 2, wo = 0;
      for (const d of strecken) {
        const [x, y] = punkt(az, d);
        // Erdkrümmung und Lichtbrechung senken ferne Berge scheinbar ab
        const dh = G.hoehe(x, y, zoomFuer(d)) - boden - AUGE - d * d * (1 - BRECHUNG) / (2 * RADIUS_ERDE);
        const w = Math.atan2(dh, d);
        if (w > max) { max = w; wo = d; }
      }
      winkel.push(Math.round(max * 1800 / Math.PI) / 10);
      distanz.push(Math.round(wo / 100) / 10);
    }
    return { id: idVon(o), boden: Math.round(boden), winkel, distanz };
  }

  async function laden(erzwingen) {
    const o = Standort.aktuell();
    if (!o) return;
    const id = idVon(o);
    if (!erzwingen && (profil() || fehler.id === id)) return;
    if (laeuft === id) return;
    laeuft = id;
    fehler = { id: '', text: '' };
    melden();
    try {
      const p = await berechnen(o);
      const andere = Speicher.lesen('horizonte', []).filter((e) => e.id !== id);
      Speicher.schreiben('horizonte', [p].concat(andere).slice(0, 5));
    } catch (e) {
      fehler = { id, text: /Browser/.test(e.message) ? e.message : 'Geländedaten nicht erreichbar.' };
    }
    if (laeuft === id) laeuft = '';
    melden();
  }

  // Horizonthöhe in Grad für einen Azimut, zwischen den Gradschritten geglättet
  function hoeheBei(p, az) {
    const a = ((az % 360) + 360) % 360, i = Math.floor(a), f = a - i;
    return p.winkel[i % 360] * (1 - f) + p.winkel[(i + 1) % 360] * f;
  }

  // Scheint die Sonne direkt? null = Horizont noch unbekannt
  function sichtbar(position) {
    const p = profil();
    return p ? position.altitude + SONNENRAND > hoeheBei(p, position.azimuth) : null;
  }

  let merker = null;
  // Zeiträume mit direkter Sonne an einem Tag (minutengenau)
  function sonnenzeiten(t) {
    const p = profil();
    if (!p) return null;
    const schluessel = t.schluessel + '|' + p.id;
    if (merker && merker.schluessel === schluessel && merker.winkel === p.winkel.join()) return merker;
    const abschnitte = [];
    let offen = null;
    for (let ms = t.start; ms <= t.ende; ms += 60000) {
      const da = sichtbar(Sonne.position(ms, t.ort));
      if (da && offen === null) offen = ms;
      if (!da && offen !== null) { abschnitte.push([offen, ms]); offen = null; }
    }
    if (offen !== null) abschnitte.push([offen, t.ende]);
    merker = {
      schluessel, winkel: p.winkel.join(), abschnitte,
      erste: abschnitte.length ? abschnitte[0][0] : null,
      letzte: abschnitte.length ? abschnitte[abschnitte.length - 1][1] : null,
      minuten: Math.round(abschnitte.reduce((s, a) => s + a[1] - a[0], 0) / 60000)
    };
    return merker;
  }

  const bis = (t, ms) => ms === t.ende ? '24:00' : Sonne.uhrzeit(ms);
  const dauer = (min) => Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') + ' min';

  function status() {
    const o = Standort.aktuell();
    if (o && fehler.id === idVon(o)) return '<p class="warnung">' + fehler.text + ' Zeiten gelten für einen flachen Horizont.</p>' +
      '<button type="button" class="knopf" data-horizont>Erneut versuchen</button>';
    return '<p class="leise" role="status">Gelände wird geladen und der Horizont berechnet … Beim ersten Mal sind das einige Megabyte.</p>';
  }

  // Kurzfassung für die Seiten
  function zusammenfassung(t) {
    const s = sonnenzeiten(t);
    if (!s) return status();
    if (!s.abschnitte.length) return '<p class="warnung">An diesem Tag erreicht keine direkte Sonne diesen Punkt.</p>';
    return '<div class="messwerte">' +
      Sonne.zeile('Direkte Sonne ab', Sonne.uhrzeit(s.erste)) +
      Sonne.zeile('Direkte Sonne bis', bis(t, s.letzte)) +
      Sonne.zeile('Dauer', dauer(s.minuten)) + '</div>' +
      (s.abschnitte.length > 1 ? '<p class="leise">Mit Unterbrechung: ' +
        s.abschnitte.map((a) => Sonne.uhrzeit(a[0]) + '–' + bis(t, a[1])).join(', ') + '</p>' : '') +
      '<p class="leise">Aus dem Höhenmodell berechnet. Bäume und Gebäude in deiner Nähe können zusätzlich verschatten.</p>';
  }

  // Rundumblick: Geländesilhouette und Sonnenbahn (Norden – Osten – Süden – Westen)
  function grafik(t, ms) {
    const p = profil();
    if (!p) return status();
    const B = 720, H = 220, UNTEN = 24;
    const bahn = [];
    for (let x = t.start; x <= t.ende; x += 5 * 60000) bahn.push(Sonne.position(x, t.ort));
    const min = Math.min(-2, ...p.winkel);
    const max = Math.max(25, ...p.winkel.map((w) => w + 3), ...bahn.map((s) => s.altitude + 3));
    const X = (az) => (az / 360 * B).toFixed(1);
    const Y = (h) => ((max - h) / (max - min) * (H - UNTEN)).toFixed(1);
    let gelaende = 'M0 ' + (H - UNTEN);
    for (let az = 0; az <= 360; az++) gelaende += 'L' + X(az) + ' ' + Y(p.winkel[az % 360]);
    gelaende += 'L' + B + ' ' + (H - UNTEN) + 'Z';
    let weg = '', vorher = null;
    for (const s of bahn) {
      if (s.altitude < min) { vorher = null; continue; }
      weg += (vorher !== null && Math.abs(s.azimuth - vorher) < 180 ? 'L' : 'M') + X(s.azimuth) + ' ' + Y(s.altitude);
      vorher = s.azimuth;
    }
    const jetzt = Sonne.position(ms, t.ort);
    const achse = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW', 'N'].map((n, i) =>
      '<text x="' + Math.min(B - 12, Math.max(8, i * B / 8)) + '" y="' + (H - 4) + '" class="t-achse">' + n + '</text>').join('');
    return '<svg class="kurve" viewBox="0 0 ' + B + ' ' + H + '" role="img" aria-label="Horizontprofil mit Sonnenbahn">' +
      '<line x1="0" x2="' + B + '" y1="' + Y(0) + '" y2="' + Y(0) + '" class="t-horizont"/>' +
      '<path d="' + weg + '" class="t-kurve"/><path d="' + gelaende + '" class="h-gelaende"/>' +
      (jetzt.altitude >= min ? '<circle cx="' + X(jetzt.azimuth) + '" cy="' + Y(jetzt.altitude) + '" r="7" class="k-sonne' +
        (sichtbar(jetzt) ? '' : ' unter') + '"/>' : '') + achse + '</svg>';
  }

  // Text zur gewählten Richtung der Sonne
  function hinweis(position) {
    const p = profil();
    if (!p) return '';
    const i = Math.round(position.azimuth) % 360;
    return 'Horizont in Sonnenrichtung: ' + Sonne.zahl(hoeheBei(p, position.azimuth), 1) + '° (höchster Punkt ca. ' +
      Sonne.zahl(p.distanz[i], 1) + ' km entfernt)';
  }

  window.addEventListener('standort', () => { fehler = { id: '', text: '' }; });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-horizont]')) laden(true); });

  return { laden, profil, hoeheBei, sichtbar, sonnenzeiten, zusammenfassung, grafik, hinweis, status, dauer };
})();
