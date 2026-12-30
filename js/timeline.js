// Timeline: 24 Stunden mit Höhenkurve, Lichtphasen und Wetter zum gewählten Zeitpunkt
window.Timeline = (function () {
  const B = 720, H = 230, OBEN = 10, UNTEN = 34;

  function kurve(t) {
    const x = (ms) => (ms - t.start) / (t.ende - t.start) * B;
    const punkte = [];
    for (let ms = t.start; ms <= t.ende; ms += 10 * 60000) punkte.push([ms, Sonne.position(ms, t.ort).altitude]);
    const max = Math.max(20, ...punkte.map((p) => p[1])), min = Math.min(-20, ...punkte.map((p) => p[1]));
    const y = (h) => OBEN + (max - h) / (max - min) * (H - OBEN - UNTEN);

    let svg = t.abschnitte.map((a) => '<rect x="' + x(a.start).toFixed(1) + '" y="' + OBEN + '" width="' +
      (x(a.ende) - x(a.start)).toFixed(1) + '" height="' + (H - OBEN - UNTEN) + '" fill="' + Sonne.PHASEN[a.art][1] + '" opacity=".28"/>').join('');
    svg += '<line x1="0" x2="' + B + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" class="t-horizont"/>';
    for (let s = 0; s <= 24; s += 4) {
      const px = x(Math.min(t.start + s * 3600000, t.ende));
      svg += '<text x="' + Math.min(B - 8, Math.max(8, px)).toFixed(1) + '" y="' + (H - 6) + '" class="t-achse">' +
        (s === 24 ? '24' : Sonne.uhrzeit(t.start + s * 3600000).slice(0, 2)) + '</text>';
    }
    svg += '<path class="t-kurve" d="' + punkte.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('') + '"/>';
    // Bergabschattung: Horizonthöhe in Sonnenrichtung als Fläche
    const profil = Horizont.profil();
    if (profil) {
      const boden = (H - UNTEN).toFixed(1);
      svg += '<path class="h-gelaende" opacity=".75" d="M0 ' + boden + punkte.map((p) => {
        const h = Horizont.hoeheBei(profil, Sonne.position(p[0], t.ort).azimuth);
        return 'L' + x(p[0]).toFixed(1) + ' ' + y(Math.max(min, Math.min(max, h))).toFixed(1);
      }).join('') + 'L' + B + ' ' + boden + 'Z"/>';
    }
    svg += '<line id="zeiger" y1="' + OBEN + '" y2="' + (H - UNTEN) + '" class="t-zeiger"/><circle id="zeigerPunkt" r="6" class="k-sonne"/>';
    return {
      svg: '<svg class="kurve" viewBox="0 0 ' + B + ' ' + H + '" role="img" aria-label="Sonnenhöhe im Tagesverlauf">' + svg + '</svg>',
      x, y
    };
  }

  // Wetter zur gewählten Stunde, nur innerhalb der geladenen Vorhersage
  function wetter(t, ms) {
    const d = Speicher.lesen('wetter', null);
    if (!d || d.ort !== t.ort.lat.toFixed(4) + ',' + t.ort.lon.toFixed(4)) return '<p class="leise">Keine Wetterdaten geladen.</p>';
    const roh = d.roh, h = roh.hourly;
    const stunde = new Date(ms + roh.utc_offset_seconds * 1000).toISOString().slice(0, 13);
    const i = h.time.findIndex((z) => z.slice(0, 13) === stunde);
    if (i < 0) return '<p class="leise">Für diesen Zeitpunkt gibt es keine Vorhersage.</p>';
    const w = (v, e) => v === null || v === undefined ? '–' : Sonne.zahl(v) + e;
    return '<div class="messwerte">' + Sonne.zeile('Wetter', Wetter.text(h.weather_code[i])) +
      Sonne.zeile('Temperatur', w(h.temperature_2m[i], ' °C')) +
      Sonne.zeile('Wolken T/M/H', w(h.cloud_cover_low[i], '') + ' / ' + w(h.cloud_cover_mid[i], '') + ' / ' + w(h.cloud_cover_high[i], ' %')) +
      Sonne.zeile('Regenrisiko', w(h.precipitation_probability[i], ' %')) + '</div>' +
      '<p class="leise">Modellwerte von Open-Meteo, keine Messung. Geladen: ' +
      new Date(d.geladen).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '</p>';
  }

  function html() {
    if (!Standort.aktuell()) return '<div class="raster">' + Sonne.ohneOrt() + '</div>';
    const t = Sonne.tag();
    return '<div class="raster">' + Sonne.ortKarte() + Sonne.steuerung() +
      '<section class="karte breit"><h2>Sonnenhöhe</h2><div id="kurve"></div>' +
      (Horizont.profil() ? '<p class="leise">Graue Fläche: Gelände in Richtung der Sonne. Liegt die Kurve darin, ist die Sonne verdeckt.</p>' : '') + '</section>' +
      '<section class="karte breit"><h2>Direkte Sonne mit Bergen</h2>' + Horizont.zusammenfassung(t) + '</section>' +
      '<section class="karte"><h2>Lichtphasen</h2><div class="phasen">' +
      t.abschnitte.map((a, i) => '<button type="button" class="phase" data-minute="' + Math.ceil((a.start - t.start) / 60000) +
        '" data-i="' + i + '"><i style="background:' + Sonne.PHASEN[a.art][1] + '"></i><span>' + Sonne.PHASEN[a.art][0] +
        '</span><span class="leise">' + Sonne.uhrzeit(a.start) + ' – ' + (a.ende === t.ende ? '24:00' : Sonne.uhrzeit(a.ende)) + '</span></button>').join('') +
      '</div><p class="leise abstand">' + Sonne.FLACH + '</p></section>' +
      '<section class="karte"><h2>Zu diesem Zeitpunkt</h2><div class="messwerte" id="zeitWerte"></div><div id="zeitWetter"></div></section></div>';
  }

  let anzeigen = null;
  let gebaut = '';

  // Nur die veränderlichen Teile nachführen; false = Seite muss neu gebaut werden (neuer Tag oder Zeitzone)
  function nachfuehren() {
    if (!anzeigen || Sonne.tag().schluessel !== gebaut) return false;
    anzeigen();
    return true;
  }

  function binden(wurzel, neu) {
    if (!Standort.aktuell()) return;
    gebaut = Sonne.tag().schluessel;
    const grafik = kurve(Sonne.tag());
    wurzel.querySelector('#kurve').innerHTML = grafik.svg;
    anzeigen = Sonne.steuerungBinden(wurzel, (t, ms) => {
      const p = Sonne.position(ms, t.ort);
      const px = grafik.x(ms).toFixed(1);
      const zeiger = wurzel.querySelector('#zeiger');
      zeiger.setAttribute('x1', px);
      zeiger.setAttribute('x2', px);
      const kreis = wurzel.querySelector('#zeigerPunkt');
      kreis.setAttribute('cx', px);
      kreis.setAttribute('cy', grafik.y(p.altitude).toFixed(1));
      wurzel.querySelector('#zeitWerte').innerHTML =
        Sonne.zeile('Richtung', Sonne.richtung(p.azimuth) + ' · ' + Sonne.zahl(p.azimuth) + '°') +
        Sonne.zeile('Höhe', Sonne.zahl(p.altitude, 1) + '°') +
        (Horizont.profil() ? Sonne.zeile('Direkte Sonne', Horizont.sichtbar(p) ? 'ja' : 'nein') : '');
      wurzel.querySelector('#zeitWetter').innerHTML = wetter(t, ms);
      wurzel.querySelectorAll('.phase').forEach((k) => {
        const a = t.abschnitte[Number(k.dataset.i)];
        k.classList.toggle('aktiv', ms >= a.start && ms < a.ende);
      });
    }, neu);
    wurzel.querySelectorAll('.phase').forEach((k) => k.addEventListener('click', () => {
      const regler = wurzel.querySelector('#zeitRegler');
      regler.value = k.dataset.minute;
      regler.dispatchEvent(new Event('input'));
    }));
  }

  return { html, binden, nachfuehren };
})();
