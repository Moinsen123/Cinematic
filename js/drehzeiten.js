// Beste Drehzeiten: Lichtfenster von heute bis in drei Tagen, bewertet nach Wetter und Gelände
window.Drehzeiten = (function () {
  const MIN = 60000;
  const ARTEN = {
    goldM: ['Golden Hour am Morgen', 80],
    goldA: ['Golden Hour am Abend', 80],
    blauM: ['Blue Hour am Morgen', 70],
    blauA: ['Blue Hour am Abend', 70],
    ersteSonne: ['Erste direkte Sonne', 65],
    letzteSonne: ['Letzte direkte Sonne', 65]
  };
  const zeitenMerker = {};

  const ortId = (o) => o.lat.toFixed(4) + ',' + o.lon.toFixed(4);
  const heute = () => Sonne.datumVon(Date.now(), Sonne.tag().zone);
  const datumPlus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

  function wetterDaten() {
    const o = Standort.aktuell(), d = Speicher.lesen('wetter', null);
    return o && d && d.ort === ortId(o) ? d : null;
  }

  // Wetter über alle Stunden, die das Fenster berühren; null = keine Vorhersage
  function wetterIm(start, ende) {
    const d = wetterDaten();
    if (!d) return null;
    const h = d.roh.hourly, versatz = d.roh.utc_offset_seconds * 1000;
    const stunden = [];
    h.time.forEach((z, i) => {
      const a = Date.parse(z + 'Z') - versatz;
      if (a < ende && a + 60 * MIN > start) stunden.push(i);
    });
    if (!stunden.length) return null;
    const werte = (n) => stunden.map((i) => h[n][i]).filter((v) => v !== null && v !== undefined);
    const mittel = (n) => { const w = werte(n); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; };
    const max = (n) => { const w = werte(n); return w.length ? Math.max(...w) : null; };
    const sicht = werte('visibility'), codes = werte('weather_code');
    return {
      tief: mittel('cloud_cover_low'), mittel: mittel('cloud_cover_mid'), hoch: mittel('cloud_cover_high'),
      temperatur: mittel('temperature_2m'), regen: max('precipitation'), risiko: max('precipitation_probability'),
      boeen: max('wind_gusts_10m'), sicht: sicht.length ? Math.min(...sicht) : null,
      nebel: codes.some((c) => c === 45 || c === 48),
      schnee: codes.some((c) => (c >= 71 && c <= 77) || c === 85 || c === 86)
    };
  }

  // Wetterlage als Stichworte, auch für die Auswahl der Ideen
  function lage(w) {
    const l = [];
    if (!w) return l;
    if (w.schnee) l.push('schnee');
    else if (w.regen > 0.1) l.push('nass');
    if (w.nebel || (w.sicht !== null && w.sicht < 2000)) l.push('nebel');
    if (w.tief >= 70 || w.mittel >= 70) l.push('bedeckt');
    else if (w.tief < 30 && w.mittel < 40) l.push('klar');
    else l.push('wolkig');
    if (w.boeen >= 35) l.push('wind');
    if (w.temperatur !== null && w.temperatur <= 0) l.push('frost');
    return l;
  }

  // Anteil des Fensters mit direkter Sonne (0 bis 1); null = Horizont unbekannt
  function sonnenAnteil(t, start, ende) {
    if (!Horizont.profil()) return null;
    let ja = 0, alle = 0;
    for (let ms = start; ms < ende; ms += 2 * MIN) {
      alle++;
      if (Horizont.sichtbar(Sonne.position(ms, t.ort))) ja++;
    }
    return alle ? ja / alle : 0;
  }

  function bewerten(f, t) {
    let punkte = ARTEN[f.art][1];
    const gruende = [];
    const dazu = (p, text) => { punkte += p; gruende.push({ p, text }); };
    const blau = f.art.startsWith('blau'), gold = f.art.startsWith('gold');
    const w = wetterIm(f.start, f.ende);
    const anteil = blau ? null : sonnenAnteil(t, f.start, f.ende);

    if (gold && anteil !== null) {
      if (anteil >= 0.75) dazu(10, 'Sonne steht frei über dem Gelände');
      else if (anteil > 0.1) dazu(-5, 'Sonne nur ' + Math.round(anteil * 100) + ' % der Zeit frei, den Rest verdeckt oder unter dem Horizont');
      else dazu(-25, 'Keine direkte Sonne am Standort, nur Himmelslicht' + (f.art === 'goldA' ? '; Berggipfel können noch angestrahlt sein' : ''));
    } else if (gold) gruende.push({ p: 0, text: 'Horizont noch nicht berechnet, Bergschatten nicht berücksichtigt' });
    if (f.art === 'ersteSonne' || f.art === 'letzteSonne') {
      const h = Sonne.position(f.art === 'ersteSonne' ? f.start : f.ende, t.ort).altitude;
      gruende.push({ p: 0, text: (f.art === 'ersteSonne' ? 'Sonne kommt hinter dem Gelände hervor' : 'Sonne verschwindet hinter dem Gelände') +
        ' (Höhe ' + Sonne.zahl(h) + '°), Streiflicht mit wandernder Schattenkante, weniger warm als Golden Hour' });
    }

    const verdeckt = gold && anteil !== null && anteil <= 0.1;
    if (!w) {
      gruende.push({ p: 0, text: 'Keine Wettervorhersage, nur nach Sonnenstand bewertet' });
    } else {
      if (w.regen > 0.1 || w.risiko >= 60) dazu(-35, 'Niederschlag wahrscheinlich (' + Sonne.zahl(w.risiko || 0) + ' %)');
      else if (w.risiko >= 30) dazu(-10, 'Regenrisiko ' + Sonne.zahl(w.risiko) + ' %');
      if (blau) {
        if (w.tief >= 70) dazu(-15, 'Viele tiefe Wolken, wenig Blau am Himmel');
        else if (w.tief < 30 && w.mittel < 40) dazu(10, 'Wenig Wolken, klarer Verlauf am Himmel wahrscheinlich');
      } else {
        if (w.tief >= 70) dazu(-35, 'Viele tiefe Wolken, Sonne wahrscheinlich verdeckt');
        else if (w.mittel >= 70) dazu(-20, 'Dichte mittelhohe Wolken dämpfen die Sonne');
        else if (w.tief < 30 && w.mittel < 40) {
          if (w.hoch >= 25 && w.hoch <= 85) dazu(verdeckt ? 8 : 12, 'Hohe Schleierwolken, Chance auf farbigen Himmel');
          else if (!verdeckt) dazu(5, 'Kaum Wolken vor der Sonne laut Modell');
        }
      }
      if (w.nebel || (w.sicht !== null && w.sicht < 2000)) dazu(-10, 'Nebel oder schlechte Sicht (gut nur für Stimmungsbilder)');
      if (w.boeen >= 35) dazu(-15, 'Böen bis ' + Sonne.zahl(w.boeen) + ' km/h, Stativ sichern');
      if (w.temperatur <= -5) dazu(-5, 'Starker Frost, Akkus warm halten');
    }
    f.wetter = w;
    f.lage = lage(w);
    f.gruende = gruende;
    f.punkte = Math.max(0, Math.min(100, Math.round(punkte)));
    f.note = f.punkte >= 75 ? 'Sehr gut' : f.punkte >= 55 ? 'Gut' : f.punkte >= 35 ? 'Mäßig' : 'Schwach';
    return f;
  }

  function sonnenzeiten(t) {
    const p = Horizont.profil();
    if (!p) return null;
    const k = t.schluessel + '|' + p.id + '|' + p.winkel.join();
    if (!(k in zeitenMerker)) zeitenMerker[k] = Horizont.sonnenzeiten(t);
    return zeitenMerker[k];
  }

  function fensterAmTag(datum) {
    const t = Sonne.tag(datum);
    const liste = [];
    const fenster = (art, start, ende) => liste.push({ art, name: ARTEN[art][0], datum, start, ende });
    t.abschnitte.forEach((a) => {
      if (a.art !== 'gold' && a.art !== 'blau') return;
      const morgens = (a.start + a.ende) / 2 < t.hoechststand;
      fenster(a.art + (morgens ? 'M' : 'A'), a.start, a.ende);
    });
    // Geht die Sonne hoch über dem flachen Horizont hinter Bergen auf oder unter, ist das ein eigenes Fenster
    const s = sonnenzeiten(t);
    if (s && s.abschnitte.length) {
      if (Sonne.position(s.erste, t.ort).altitude > 6) fenster('ersteSonne', s.erste, s.erste + 40 * MIN);
      if (Sonne.position(s.letzte, t.ort).altitude > 6) fenster('letzteSonne', s.letzte - 40 * MIN, s.letzte);
    }
    return liste.map((f) => bewerten(f, t)).sort((a, b) => a.start - b.start);
  }

  // Alle noch nicht vergangenen Fenster von heute bis in drei Tagen
  function alle() {
    if (!Standort.aktuell()) return [];
    const von = heute(), jetzt = Date.now();
    let liste = [];
    for (let i = 0; i < 4; i++) liste = liste.concat(fensterAmTag(datumPlus(von, i)));
    return liste.filter((f) => f.ende > jetzt);
  }

  // Das nächste lohnende Fenster, sonst einfach das nächste
  const naechstes = (liste) => liste.find((f) => f.punkte >= 55) || liste[0] || null;

  function tagName(datum) {
    const von = heute();
    if (datum === von) return 'Heute';
    if (datum === datumPlus(von, 1)) return 'Morgen';
    return new Date(datum + 'T12:00:00Z').toLocaleDateString('de-AT', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  }

  const zeitraum = (f) => Sonne.uhrzeit(f.start) + ' – ' + Sonne.uhrzeit(f.ende);

  return { alle, naechstes, tagName, zeitraum, wetterIm, lage, wetterDaten };
})();
