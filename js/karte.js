// Seite "3D-Karte": Gelände, Sonnenrichtung, Bergschatten und Horizontprofil
window.Karte = (function () {
  const G = Gelaende;
  const STIL = 'https://tiles.openfreemap.org/styles/dark';
  const DEM = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
  const QUELLE = '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>';

  let bibliothek = null;         // Ladeversprechen für MapLibre (erst bei Bedarf)
  let kasten = null, karte = null, marker = null, bereit = false;
  let schatten = null;           // Höhenraster für den Schattenwurf
  let ortId = '';
  let anzeigen = null, gebaut = '';
  let zuletzt = null;            // { t, ms }
  let geplant = 0;

  function ladeBibliothek() {
    if (bibliothek) return bibliothek;
    bibliothek = new Promise((ok, fehler) => {
      const stil = document.createElement('link');
      stil.rel = 'stylesheet';
      stil.href = 'lib/maplibre-gl.css';
      document.head.appendChild(stil);
      const s = document.createElement('script');
      s.src = 'lib/maplibre-gl.js';
      s.onload = ok;
      s.onerror = () => { bibliothek = null; s.remove(); fehler(new Error('Kartenbibliothek nicht geladen.')); };
      document.head.appendChild(s);
    });
    return bibliothek;
  }

  // ---------- Schattenwurf ----------
  const HALB = 6000, N = 320;    // Ausschnitt 12 × 12 km, Raster ca. 37 m
  const RAND = 10000, M = 480;   // Höhenraster 20 × 20 km, ca. 42 m

  async function schattenVorbereiten(o) {
    const m = G.meterJeEinheit(o.lat), x0 = G.mx(o.lon), y0 = G.my(o.lat);
    const r = RAND / m, noetig = new Set();
    for (let i = 0; i <= 8; i++) {
      for (let j = 0; j <= 8; j++) noetig.add(G.schluessel(x0 - r + i * r / 4, y0 - r + j * r / 4, 11));
    }
    await G.laden(Array.from(noetig));
    const hoehen = new Float32Array(M * M);
    let max = 0;
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < M; i++) {
        const h = G.hoehe(x0 - r + (i + 0.5) / M * 2 * r, y0 - r + (j + 0.5) / M * 2 * r, 11);
        hoehen[j * M + i] = h;
        if (h > max) max = h;
      }
    }
    const h = HALB / m;
    return {
      hoehen, max,
      ecken: [[x0 - h, y0 - h], [x0 + h, y0 - h], [x0 + h, y0 + h], [x0 - h, y0 + h]]
        .map(([x, y]) => [G.laenge(x), G.breite(y)])
    };
  }

  // Von jedem Punkt Richtung Sonne wandern: ragt Gelände über den Sonnenstrahl, liegt er im Schatten
  function schattenBild(daten, position) {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    const bild = ctx.createImageData(N, N);
    const w = position.azimuth * Math.PI / 180;
    const zelle = 2 * RAND / M;
    const dx = Math.sin(w) / zelle, dy = -Math.cos(w) / zelle;
    const steigung = Math.tan(position.altitude * Math.PI / 180);
    const versatz = (RAND - HALB) / zelle, schritt = 2 * HALB / N / zelle;
    const H = daten.hoehen;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const px = versatz + (i + 0.5) * schritt, py = versatz + (j + 0.5) * schritt;
        const boden = H[Math.floor(py) * M + Math.floor(px)] + 2;
        for (let d = 60; ; d += Math.max(zelle, d * 0.03)) {
          const strahl = boden + d * steigung + d * d * 0.87 / 12742000;
          if (strahl > daten.max) break;
          const qx = Math.floor(px + dx * d), qy = Math.floor(py + dy * d);
          if (qx < 0 || qy < 0 || qx >= M || qy >= M) break;
          if (H[qy * M + qx] > strahl) {
            const k = (j * N + i) * 4;
            bild.data[k] = 46; bild.data[k + 1] = 72; bild.data[k + 2] = 150; bild.data[k + 3] = 150;
            break;
          }
        }
      }
    }
    ctx.putImageData(bild, 0, 0);
    return c.toDataURL();
  }

  // ---------- Karte ----------
  function meldung(text) {
    const feld = document.getElementById('karteMeldung');
    if (feld) feld.textContent = text;
  }

  function ziel(o, azimut, meter) {
    const m = G.meterJeEinheit(o.lat), w = azimut * Math.PI / 180;
    return [G.laenge(G.mx(o.lon) + Math.sin(w) * meter / m), G.breite(G.my(o.lat) - Math.cos(w) * meter / m)];
  }

  const linie = (von, nach) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: [von, nach] } });
  const LEER = { type: 'FeatureCollection', features: [] };

  function aufbauen(o) {
    karte = new maplibregl.Map({
      container: kasten, style: STIL, center: [o.lon, o.lat], zoom: 12, pitch: 60, bearing: 0, maxPitch: 75,
      attributionControl: { compact: true }
    });
    karte.addControl(new maplibregl.NavigationControl({ visualizePitch: true }));
    marker = new maplibregl.Marker({ color: '#d4a857' }).setLngLat([o.lon, o.lat]).addTo(karte);
    karte.on('error', () => { if (!bereit) meldung('Kartendienst nicht erreichbar. Horizontprofil und Zeiten funktionieren trotzdem.'); });
    karte.on('load', () => {
      const dem = { type: 'raster-dem', tiles: [DEM], tileSize: 512, encoding: 'terrarium', maxzoom: 12, attribution: QUELLE };
      // Zwei Quellen: eine für das 3D-Gelände, eine für die Reliefschattierung
      karte.addSource('gelaende', dem);
      karte.addSource('relief', dem);
      const beschriftung = (karte.getStyle().layers.find((l) => l.type === 'symbol') || {}).id;
      karte.addLayer({ id: 'relief', type: 'hillshade', source: 'relief', paint: {
        'hillshade-illumination-anchor': 'map', 'hillshade-exaggeration': 0.5,
        'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#8a8577'
      } }, beschriftung);
      karte.setTerrain({ source: 'gelaende', exaggeration: 1 });
      karte.addSource('strahl', { type: 'geojson', data: LEER });
      karte.addLayer({ id: 'strahl', type: 'line', source: 'strahl', paint: { 'line-color': '#f2c15a', 'line-width': 4 } });
      bereit = true;
      meldung('');
      zeichnen();
    });
  }

  function zeichnen() {
    if (!bereit || !zuletzt) return;
    cancelAnimationFrame(geplant);
    geplant = requestAnimationFrame(() => {
      const { t, ms } = zuletzt, o = t.ort, p = Sonne.position(ms, o);
      const oben = p.altitude > 0;
      karte.setPaintProperty('relief', 'hillshade-illumination-direction', Math.round(p.azimuth) % 360);
      karte.getSource('strahl').setData(oben ? linie([o.lon, o.lat], ziel(o, p.azimuth, 2500)) : LEER);
      if (!schatten) return;
      const url = oben ? schattenBild(schatten, p) : null;
      if (!url) {
        if (karte.getLayer('schatten')) karte.setLayoutProperty('schatten', 'visibility', 'none');
        return;
      }
      if (karte.getSource('schatten')) {
        karte.getSource('schatten').updateImage({ url, coordinates: schatten.ecken });
        karte.setLayoutProperty('schatten', 'visibility', 'visible');
      } else {
        karte.addSource('schatten', { type: 'image', url, coordinates: schatten.ecken });
        karte.addLayer({ id: 'schatten', type: 'raster', source: 'schatten', paint: { 'raster-fade-duration': 0 } }, 'strahl');
      }
    });
  }

  function entfernen() {
    if (karte) karte.remove();
    karte = marker = kasten = schatten = null;
    bereit = false;
    ortId = '';
  }

  // Die Karte bleibt erhalten, wenn die Seite neu aufgebaut wird (z. B. anderes Datum)
  async function einsetzen(platz) {
    const o = Standort.aktuell();
    const id = o.lat + ',' + o.lon;
    if (ortId !== id) entfernen();
    if (kasten) {
      platz.appendChild(kasten);
      if (karte) karte.resize();
      return;
    }
    ortId = id;
    const neu = kasten = document.createElement('div');
    neu.className = 'karte3d';
    platz.appendChild(neu);
    meldung('Karte wird geladen …');
    try {
      await ladeBibliothek();
      if (kasten !== neu) return;
      aufbauen(o);
    } catch (e) {
      if (kasten !== neu) return;
      entfernen();
      meldung('3D-Karte nicht verfügbar (keine Verbindung oder kein WebGL). Horizontprofil und Zeiten funktionieren trotzdem.');
      return;
    }
    try {
      const daten = await schattenVorbereiten(o);
      if (kasten !== neu) return;
      schatten = daten;
      zeichnen();
    } catch (e) {
      meldung('Bergschatten nicht verfügbar: Geländedaten nicht erreichbar.');
    }
  }

  // ---------- Seite ----------
  function html() {
    if (!Standort.aktuell()) return '<div class="raster">' + Sonne.ohneOrt() + '</div>';
    return '<div class="raster">' + Sonne.ortKarte() + Sonne.steuerung() +
      '<section class="karte breit"><h2>3D-Gelände</h2><div id="kartePlatz"></div>' +
      '<p class="leise" id="karteMeldung" role="status"></p>' +
      '<p class="leise">Gelbe Linie: Richtung zur Sonne. Blau: Gelände im Bergschatten (Ausschnitt 12 × 12 km). ' +
      'Drehen und Neigen: rechte Maustaste ziehen, am Handy zwei Finger.</p></section>' +
      '<section class="karte breit"><h2>Horizontprofil</h2><div id="horizontGrafik"></div><p class="leise" id="horizontHinweis"></p></section>' +
      '<section class="karte breit"><h2>Direkte Sonne am Standort</h2><div id="horizontZeiten"></div></section></div>';
  }

  function nachfuehren() {
    if (!anzeigen || Sonne.tag().schluessel !== gebaut) return false;
    anzeigen();
    return true;
  }

  function binden(wurzel, neu) {
    if (!Standort.aktuell()) return;
    gebaut = Sonne.tag().schluessel;
    anzeigen = Sonne.steuerungBinden(wurzel, (t, ms) => {
      zuletzt = { t, ms };
      wurzel.querySelector('#horizontGrafik').innerHTML = Horizont.grafik(t, ms);
      wurzel.querySelector('#horizontHinweis').textContent = Horizont.hinweis(Sonne.position(ms, t.ort));
      wurzel.querySelector('#horizontZeiten').innerHTML = Horizont.zusammenfassung(t);
      zeichnen();
    }, neu);
    einsetzen(wurzel.querySelector('#kartePlatz'));
  }

  return { html, binden, nachfuehren };
})();
