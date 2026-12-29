// Wetter von Open-Meteo (CC BY 4.0), mit Zwischenspeicher für offline
window.Wetter = (function () {
  const MAX_ALTER = 30 * 60 * 1000;
  let laeuft = false;
  let fehler = '';

  const schluessel = (o) => o.lat.toFixed(4) + ',' + o.lon.toFixed(4);
  const zahl = (w, stellen) => (w === null || w === undefined) ? '–' : w.toFixed(stellen || 0).replace('.', ',');

  function daten() {
    const o = Standort.aktuell();
    const d = Speicher.lesen('wetter', null);
    return o && d && d.ort === schluessel(o) ? d : null;
  }

  function adresse(o) {
    const luft = 'temperature_2m,precipitation,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_gusts_10m,visibility';
    return 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
      latitude: o.lat.toFixed(4),
      longitude: o.lon.toFixed(4),
      timezone: 'auto',
      forecast_days: '4',
      current: luft + ',apparent_temperature,relative_humidity_2m,wind_direction_10m',
      hourly: luft + ',precipitation_probability',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max'
    });
  }

  async function laden(erzwingen) {
    const o = Standort.aktuell();
    if (!o) return;
    const d = daten();
    if (!erzwingen && d && Date.now() - d.geladen < MAX_ALTER) return;
    if (laeuft === schluessel(o)) return;
    laeuft = schluessel(o);
    fehler = '';
    melden();
    try {
      const antwort = await fetch(adresse(o));
      if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
      const roh = await antwort.json();
      const jetzt = Standort.aktuell();
      // Antwort verwerfen, falls inzwischen ein anderer Ort gewählt wurde
      if (schluessel(jetzt) === schluessel(o)) Speicher.schreiben('wetter', { ort: schluessel(o), geladen: Date.now(), roh });
    } catch (e) {
      if (schluessel(Standort.aktuell()) === schluessel(o)) fehler = 'Wetterdienst nicht erreichbar.';
    }
    if (laeuft === schluessel(o)) laeuft = false;
    melden();
  }

  const melden = () => window.dispatchEvent(new CustomEvent('wetter'));

  // WMO-Wettercodes
  function text(code) {
    if (code === 0) return 'Klar';
    if (code === 1) return 'Überwiegend klar';
    if (code === 2) return 'Teils bewölkt';
    if (code === 3) return 'Bedeckt';
    if (code === 45 || code === 48) return 'Nebel';
    if (code >= 51 && code <= 57) return 'Nieselregen';
    if (code >= 61 && code <= 67) return 'Regen';
    if (code >= 71 && code <= 77) return 'Schneefall';
    if (code >= 80 && code <= 82) return 'Regenschauer';
    if (code === 85 || code === 86) return 'Schneeschauer';
    if (code >= 95) return 'Gewitter';
    return 'Unbekannt';
  }

  // Faustregeln: was bedeutet das Wetter für die Aufnahme?
  function hinweise(w) {
    const liste = [];
    const tief = w.cloud_cover_low, mittel = w.cloud_cover_mid, hoch = w.cloud_cover_high;
    if (w.weather_code === 45 || w.weather_code === 48 || (w.visibility !== null && w.visibility < 2000))
      liste.push('Schlechte Sicht: gut für Stimmung und Tiefenstaffelung, Fernblicke fallen eher aus.');
    else if (tief >= 70) liste.push('Viele tiefe Wolken: wahrscheinlich weiches, flaches Licht ohne klare Schatten.');
    else if (mittel >= 70) liste.push('Dichte mittelhohe Wolken: direkte Sonne wahrscheinlich stark gedämpft.');
    else if (tief < 30 && mittel < 40 && hoch >= 25) liste.push('Hohe Schleierwolken: mildes Sonnenlicht, Chance auf farbigen Himmel am Morgen und Abend.');
    else if (tief < 25 && mittel < 25) liste.push('Kaum Wolken: hartes Licht mit starkem Kontrast. ND-Filter und Aufheller einplanen.');
    else liste.push('Wechselnde Bewölkung: Belichtung und Weißabgleich öfter prüfen.');
    if (w.precipitation > 0) liste.push('Niederschlag: Kamera und Objektiv schützen.');
    if (w.wind_gusts_10m >= 35) liste.push('Kräftige Böen: Stativ sichern, Drohnenlimit des Herstellers prüfen, Windschutz fürs Mikrofon.');
    else if (w.wind_speed_10m >= 15) liste.push('Spürbarer Wind: Windschutz fürs Mikrofon verwenden.');
    if (w.temperature_2m <= 0) liste.push('Frost: Akkus warm am Körper tragen, beim Wechsel ins Warme Kondenswasser vermeiden.');
    return liste;
  }

  // Aktuelle Stunde in der Zeitzone des Ortes, z. B. "2026-12-29T11"
  const stundeJetzt = (roh) => new Date(Date.now() + roh.utc_offset_seconds * 1000).toISOString().slice(0, 13);

  const wertfeld = (name, wert) => '<div class="messwert"><span class="leise">' + name + '</span><strong>' + wert + '</strong></div>';
  const wolke = (name, p) => '<div class="wolke"><span>' + name + '</span><div class="balken"><i style="width:' +
    (p || 0) + '%"></i></div><span>' + zahl(p) + ' %</span></div>';

  function kurz() {
    const d = daten();
    if (!d) return { wert: '–', hinweis: Standort.aktuell() ? (fehler || 'Wird geladen …') : 'Zuerst Standort wählen' };
    const c = d.roh.current;
    return { wert: zahl(c.temperature_2m) + ' °C', hinweis: text(c.weather_code) + ' · Modellwert ' + c.time.slice(11, 16) };
  }

  function ansicht() {
    if (!Standort.aktuell()) return '<section class="karte breit"><p class="leise">Wähle oben einen Standort, dann erscheint hier das Wetter.</p></section>';
    const d = daten();
    if (!d) return '<section class="karte breit"><p class="leise">' + (fehler || 'Wetter wird geladen …') + '</p>' +
      (fehler ? '<button class="knopf" data-neuladen>Erneut versuchen</button>' : '') + '</section>';

    const roh = d.roh, c = roh.current, h = roh.hourly, t = roh.daily;
    const alt = Date.now() - d.geladen > 3 * 3600 * 1000;
    const stand = new Date(d.geladen).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

    let html = '<section class="karte breit"><h2>Aktuell · ' + c.time.slice(11, 16) + ' Ortszeit · Modellwerte</h2>' +
      '<p class="leise">Aus einem Wettermodell berechnet, keine Messung. Nebel und Wolken können vor Ort anders sein.</p>' +
      (alt ? '<p class="warnung">Veraltete Daten vom ' + stand + '.</p>' : '') +
      (fehler ? '<p class="warnung">' + fehler + ' Gezeigt wird der letzte Stand.</p>' : '') +
      '<p class="gross">' + zahl(c.temperature_2m) + ' °C <span>' + text(c.weather_code) + '</span></p>' +
      '<div class="messwerte">' +
      wertfeld('Gefühlt', zahl(c.apparent_temperature) + ' °C') +
      wertfeld('Wind', zahl(c.wind_speed_10m) + ' km/h aus ' + ['N','NO','O','SO','S','SW','W','NW'][Math.round(c.wind_direction_10m / 45) % 8]) +
      wertfeld('Böen', zahl(c.wind_gusts_10m) + ' km/h') +
      wertfeld('Niederschlag', zahl(c.precipitation, 1) + ' mm') +
      wertfeld('Feuchte', zahl(c.relative_humidity_2m) + ' %') +
      wertfeld('Sicht', c.visibility === null ? '–' : zahl(c.visibility / 1000, 1) + ' km') +
      wertfeld('Höhe (Modell)', zahl(roh.elevation) + ' m') +
      '</div><button class="knopf" data-neuladen' + (laeuft ? ' disabled>Lädt …' : '>Aktualisieren') + '</button></section>';

    html += '<section class="karte"><h2>Wolken nach Höhe (Modell)</h2>' + wolke('Hoch', c.cloud_cover_high) +
      wolke('Mittel', c.cloud_cover_mid) + wolke('Tief', c.cloud_cover_low) + '</section>';
    html += '<section class="karte"><h2>Für deine Aufnahmen</h2><ul class="hinweise">' +
      hinweise(c).map((s) => '<li>' + s + '</li>').join('') + '</ul></section>';

    const jetzt = stundeJetzt(roh);
    const start = h.time.findIndex((z) => z.slice(0, 13) >= jetzt);
    if (start >= 0) {
      html += '<section class="karte breit"><h2>Nächste 24 Stunden</h2><div class="stunden" tabindex="0">';
      for (let i = start; i < Math.min(start + 24, h.time.length); i++) {
        html += '<div class="stunde"><span class="leise">' + h.time[i].slice(11, 16) + '</span><strong>' + zahl(h.temperature_2m[i]) + '°</strong>' +
          '<span>' + text(h.weather_code[i]) + '</span><span class="leise">Regen ' + zahl(h.precipitation_probability[i]) + ' %</span>' +
          '<span class="leise">Wolken T/M/H<br>' + zahl(h.cloud_cover_low[i]) + '/' + zahl(h.cloud_cover_mid[i]) + '/' + zahl(h.cloud_cover_high[i]) + '</span>' +
          '<span class="leise">Böen ' + zahl(h.wind_gusts_10m[i]) + '</span></div>';
      }
      html += '</div></section>';
    }

    html += '<section class="karte breit"><h2>Tage</h2>';
    t.time.forEach((tag, i) => {
      if (tag < jetzt.slice(0, 10)) return;
      const name = tag === jetzt.slice(0, 10) ? 'Heute' :
        new Date(tag + 'T12:00:00Z').toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
      html += '<div class="tag"><strong>' + name + '</strong><span>' + text(t.weather_code[i]) + '</span>' +
        '<span>' + zahl(t.temperature_2m_min[i]) + '° / ' + zahl(t.temperature_2m_max[i]) + '°</span>' +
        '<span class="leise">Regen ' + zahl(t.precipitation_probability_max[i]) + ' % · ' + zahl(t.precipitation_sum[i], 1) + ' mm · Böen ' + zahl(t.wind_gusts_10m_max[i]) + ' km/h</span></div>';
    });
    html += '<p class="leise abstand">Geladen: ' + stand + ' · Wetterdaten von <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)</p></section>';
    return html;
  }

  return { laden, ansicht, kurz, text, hinweise };
})();
