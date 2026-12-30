// Sonnenstand: Berechnung (SunCalc), gewählter Zeitpunkt und die Seite "Sonnenstand"
window.Sonne = (function () {
  // Höhengrenzen in Grad
  const MARKEN = [-18, -12, -6, -4, 6];
  SunCalc.addTime(-4, 'blauEndeMorgens', 'blauBeginnAbends');

  const PHASEN = {
    nacht: ['Nacht', '#15192b'],
    astro: ['Astronomische Dämmerung', '#222947'],
    nautisch: ['Nautische Dämmerung', '#344272'],
    blau: ['Blue Hour', '#5b7fc4'],
    gold: ['Golden Hour', '#d4a857'],
    tag: ['Tag', '#e9e4d6']
  };

  // Gewählter Zeitpunkt, gemeinsam für beide Seiten. null = heute bzw. jetzt
  const wahl = { datum: null, minute: null };

  // ---------- Zeitzone des Ortes ----------
  function zone() {
    const o = Standort.aktuell();
    if (o && o.zone) return o.zone;
    const w = Speicher.lesen('wetter', null);
    if (o && w && w.ort === o.lat.toFixed(4) + ',' + o.lon.toFixed(4) && w.roh.timezone) return w.roh.timezone;
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  const formate = {};
  function teile(ms, z) {
    if (!formate[z]) formate[z] = new Intl.DateTimeFormat('en-CA', {
      timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    const t = {};
    formate[z].formatToParts(new Date(ms)).forEach((p) => { t[p.type] = p.value; });
    return t;
  }
  // Abstand zur UTC in Minuten
  function versatz(ms, z) {
    const t = teile(ms, z);
    return Math.round((Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second) - ms) / 60000);
  }
  function mitternacht(datum, z) {
    const utc = Date.parse(datum + 'T00:00:00Z');
    const erster = utc - versatz(utc, z) * 60000;
    return utc - versatz(erster, z) * 60000;
  }
  const datumVon = (ms, z) => { const t = teile(ms, z); return t.year + '-' + t.month + '-' + t.day; };
  const datumPlus = (datum, tage) => new Date(Date.parse(datum + 'T12:00:00Z') + tage * 86400000).toISOString().slice(0, 10);
  function uhrzeit(ms) {
    if (ms === null || ms === undefined) return '–';
    const t = teile(Math.round(ms / 60000) * 60000, zone());
    return t.hour + ':' + t.minute;
  }

  // ---------- Berechnung ----------
  let merker = null;

  // datumWunsch ist optional; ohne Angabe gilt das gewählte Datum bzw. heute
  function tag(datumWunsch) {
    const o = Standort.aktuell();
    if (!o) return null;
    const z = zone();
    const datum = datumWunsch || wahl.datum || datumVon(Date.now(), z);
    const schluessel = [o.lat, o.lon, z, datum].join('|');
    if (merker && merker.schluessel === schluessel) return merker;

    const start = mitternacht(datum, z);
    const ende = mitternacht(datumPlus(datum, 1), z);
    const mittag = start + (ende - start) / 2;
    const roh = SunCalc.getTimes(new Date(mittag), o.lat, o.lon, 0, versatz(mittag, z));
    const zeit = (name) => roh[name] ? roh[name].getTime() : null;

    // Abschnitte zwischen den Schwellen-Zeitpunkten, benannt nach der Sonnenhöhe in der Mitte
    const namen = ['nightEnd', 'night', 'nauticalDawn', 'nauticalDusk', 'dawn', 'dusk',
      'blauEndeMorgens', 'blauBeginnAbends', 'goldenHourEnd', 'goldenHour'];
    const grenzen = [start].concat(namen.map(zeit).filter((t) => t !== null && t > start && t < ende), [ende])
      .sort((a, b) => a - b);
    const abschnitte = [];
    for (let i = 0; i < grenzen.length - 1; i++) {
      const a = grenzen[i], b = grenzen[i + 1];
      if (b - a < 1000) continue;
      const art = artVon(SunCalc.getPosition(new Date((a + b) / 2), o.lat, o.lon).altitude);
      const letzter = abschnitte[abschnitte.length - 1];
      if (letzter && letzter.art === art) letzter.ende = b;
      else abschnitte.push({ art, start: a, ende: b });
    }

    merker = {
      schluessel, ort: o, zone: z, datum, start, ende, abschnitte,
      minuten: Math.round((ende - start) / 60000),
      aufgang: zeit('sunrise'), untergang: zeit('sunset'), hoechststand: zeit('solarNoon'),
      immerOben: !!roh.alwaysUp, immerUnten: !!roh.alwaysDown
    };
    return merker;
  }

  function artVon(h) {
    const i = MARKEN.findIndex((m) => h < m);
    return ['nacht', 'astro', 'nautisch', 'blau', 'gold', 'tag'][i < 0 ? 5 : i];
  }

  const position = (ms, o) => SunCalc.getPosition(new Date(ms), o.lat, o.lon);

  // Gewählter Zeitpunkt in Millisekunden
  function zeitpunkt() {
    const t = tag();
    if (!t) return null;
    if (wahl.minute !== null) return t.start + Math.min(wahl.minute, t.minuten) * 60000;
    const jetzt = teile(Date.now(), t.zone);
    if (!wahl.datum) return Date.now();
    // Anderes Datum ohne gewählte Uhrzeit: gleiche Uhrzeit wie jetzt
    return t.start + (Number(jetzt.hour) * 60 + Number(jetzt.minute)) * 60000;
  }

  // ---------- Darstellung ----------
  const zahl = (w, stellen) => w.toFixed(stellen || 0).replace('.', ',').replace(/^-(0(,0+)?)$/, '$1');
  const HIMMEL = ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const richtung = (a) => HIMMEL[Math.round(a / 22.5) % 16];

  function verlauf(t) {
    const p = (ms) => ((ms - t.start) / (t.ende - t.start) * 100).toFixed(2) + '%';
    return 'linear-gradient(90deg,' + t.abschnitte.map((a) =>
      PHASEN[a.art][1] + ' ' + p(a.start) + ' ' + p(a.ende)).join(',') + ')';
  }

  // Bedienleiste: Datum, Uhrzeitregler, "Jetzt"
  function steuerung() {
    const t = tag();
    return '<section class="karte breit"><h2>Zeitpunkt</h2>' +
      '<div class="datumzeile">' +
      '<button type="button" class="knopf" data-tag="-1" aria-label="Vorheriger Tag">‹</button>' +
      '<input type="date" id="datumFeld" aria-label="Datum" min="1950-01-01" max="2100-12-31" value="' + t.datum + '">' +
      '<button type="button" class="knopf" data-tag="1" aria-label="Nächster Tag">›</button>' +
      '<button type="button" class="knopf haupt" id="jetztKnopf">Jetzt</button></div>' +
      '<p class="gross" id="zeitAnzeige"></p>' +
      '<input type="range" id="zeitRegler" class="regler" min="0" max="' + t.minuten + '" step="1" aria-label="Uhrzeit">' +
      '<div class="lichtband" style="background:' + verlauf(t) + '"></div>' +
      '<p class="leise">Ortszeit ' + Standort.sicher(t.zone) + ' · Regler 00:00 bis 24:00, mit den Pfeiltasten minutengenau</p></section>';
  }

  // aktualisieren(): nur veränderliche Teile; neuAufbauen(): bei neuem Tag
  function steuerungBinden(wurzel, aktualisieren, neuAufbauen) {
    const regler = wurzel.querySelector('#zeitRegler');
    function anzeigen() {
      const t = tag(), ms = zeitpunkt();
      const minute = Math.round((ms - t.start) / 60000);
      if (wahl.minute === null) regler.value = minute;
      else regler.value = wahl.minute;
      const text = wahl.minute === t.minuten ? '24:00' : uhrzeit(ms);
      regler.setAttribute('aria-valuetext', text);
      wurzel.querySelector('#zeitAnzeige').innerHTML = text + ' <span>' + PHASEN[artVon(position(ms, t.ort).altitude)][0] + '</span>';
      aktualisieren(t, ms);
    }
    regler.addEventListener('input', () => {
      if (!wahl.datum) wahl.datum = tag().datum;
      wahl.minute = Number(regler.value);
      anzeigen();
    });
    wurzel.querySelector('#datumFeld').addEventListener('change', (e) => {
      if (!e.target.value || !e.target.validity.valid) return;
      wahl.datum = e.target.value;
      neuAufbauen();
    });
    wurzel.querySelectorAll('[data-tag]').forEach((k) => k.addEventListener('click', () => {
      wahl.datum = datumPlus(tag().datum, Number(k.dataset.tag));
      neuAufbauen();
    }));
    wurzel.querySelector('#jetztKnopf').addEventListener('click', () => {
      wahl.datum = null;
      wahl.minute = null;
      neuAufbauen();
    });
    anzeigen();
    return anzeigen;
  }

  // Kompass: Mitte = Zenit, Rand = Horizont, Norden oben
  function punkt(azimut, hoehe) {
    const r = 120 * (90 - Math.max(0, hoehe)) / 90, w = azimut * Math.PI / 180;
    return [(150 + r * Math.sin(w)).toFixed(1), (150 - r * Math.cos(w)).toFixed(1)];
  }

  // Gelände: Fläche zwischen Kompassrand und Horizontlinie
  function gelaendeRing() {
    const p = Horizont.profil();
    if (!p) return '';
    let innen = '';
    for (let a = 0; a < 360; a += 2) innen += (a ? 'L' : 'M') + punkt(a, p.winkel[a]).join(' ');
    return '<path class="k-gelaende" fill-rule="evenodd" d="M150 30a120 120 0 1 0 0.1 0Z' + innen + 'Z"/>';
  }

  function kompass(t, ms) {
    let bahn = '', offen = false;
    for (let x = t.start; x <= t.ende; x += 5 * 60000) {
      const p = position(x, t.ort);
      if (p.altitude < 0) { offen = false; continue; }
      bahn += (offen ? 'L' : 'M') + punkt(p.azimuth, p.altitude).join(' ');
      offen = true;
    }
    let stunden = '';
    for (let x = t.start; x < t.ende; x += 2 * 3600000) {
      const p = position(x, t.ort);
      if (p.altitude < 3) continue;
      const [px, py] = punkt(p.azimuth, p.altitude);
      stunden += '<circle cx="' + px + '" cy="' + py + '" r="2" class="k-marke"/><text x="' + px + '" y="' + (py - 6) + '" class="k-stunde">' + uhrzeit(x).slice(0, 2) + '</text>';
    }
    const jetzt = position(ms, t.ort);
    const [sx, sy] = punkt(jetzt.azimuth, jetzt.altitude);
    const [schx, schy] = punkt(jetzt.azimuth + 180, 30);
    const oben = jetzt.altitude > 0;
    const frei = Horizont.sichtbar(jetzt) !== false;
    const horizontPunkt = (x, klasse) => {
      if (x === null) return '';
      const [px, py] = punkt(position(x, t.ort).azimuth, 0);
      return '<line x1="150" y1="150" x2="' + px + '" y2="' + py + '" class="' + klasse + '"/>';
    };
    return '<svg class="kompass" viewBox="0 0 300 300" role="img" aria-label="Sonnenbahn: Richtung ' +
      zahl(jetzt.azimuth) + ' Grad, Höhe ' + zahl(jetzt.altitude) + ' Grad">' +
      '<circle cx="150" cy="150" r="120" class="k-ring"/><circle cx="150" cy="150" r="80" class="k-ring duenn"/>' +
      '<circle cx="150" cy="150" r="40" class="k-ring duenn"/><path d="M150 30V270M30 150H270" class="k-ring duenn"/>' +
      gelaendeRing() +
      '<text x="150" y="18" class="k-himmel">N</text><text x="286" y="155" class="k-himmel">O</text>' +
      '<text x="150" y="292" class="k-himmel">S</text><text x="14" y="155" class="k-himmel">W</text>' +
      horizontPunkt(t.aufgang, 'k-auf') + horizontPunkt(t.untergang, 'k-unter') +
      (bahn ? '<path d="' + bahn + '" class="k-bahn"/>' : '') + stunden +
      (oben ? '<line x1="150" y1="150" x2="' + schx + '" y2="' + schy + '" class="k-schatten"/>' +
        '<line x1="150" y1="150" x2="' + sx + '" y2="' + sy + '" class="k-strahl"/>' : '') +
      '<circle cx="' + sx + '" cy="' + sy + '" r="8" class="k-sonne' + (oben && frei ? '' : ' unter') + '"/>' +
      '<circle cx="150" cy="150" r="3" class="k-ich"/></svg>';
  }

  function schattenText(hoehe, objekt) {
    if (hoehe <= 0) return 'Kein Schatten: die Sonne steht unter dem Horizont.';
    if (hoehe < 2) return 'Sehr lang: die Sonne steht weniger als 2° hoch.';
    const laenge = objekt / Math.tan(hoehe * Math.PI / 180);
    return zahl(laenge, laenge < 10 ? 1 : 0) + ' m';
  }

  const zeile = (name, wert) => '<div class="messwert"><span class="leise">' + name + '</span><strong>' + wert + '</strong></div>';

  const ohneOrt = () => '<section class="karte breit"><h2>Standort fehlt</h2><p class="leise">Wähle zuerst einen Standort.</p>' +
    '<p class="abstand"><a href="#wetter">Standort wählen</a></p></section>';

  const ortKarte = () => '<section class="karte breit"><h2>Standort</h2>' + Standort.anzeige() +
    '<p class="abstand"><a href="#wetter">Standort ändern</a></p></section>';

  const FLACH = 'Auf- und Untergang sowie Lichtphasen gelten für einen flachen Horizont. Wann die Sonne wirklich scheint, steht unter „Direkte Sonne“.';

  function html() {
    if (!Standort.aktuell()) return '<div class="raster">' + ohneOrt() + '</div>';
    const t = tag();
    const objekt = Speicher.lesen('objekthoehe', 1.8);
    const sonder = t.immerOben ? '<p class="warnung">An diesem Tag geht die Sonne nicht unter.</p>' :
      t.immerUnten ? '<p class="warnung">An diesem Tag geht die Sonne nicht auf.</p>' : '';
    return '<div class="raster">' + ortKarte() + steuerung() +
      '<section class="karte"><h2>Kompass und Sonnenbahn</h2><div id="kompass"></div>' +
      '<p class="leise">Mitte = senkrecht über dir, Rand = Horizont. Orange Linie: Aufgang, blaue Linie: Untergang, gestrichelt: Schattenrichtung.</p></section>' +
      '<section class="karte"><h2>Position</h2><div class="messwerte" id="sonnenWerte"></div>' +
      '<h2 class="abstand">Schatten</h2><label class="feld">Objekthöhe in Metern' +
      '<input type="number" id="objektHoehe" min="0.1" max="1000" step="0.1" inputmode="decimal" value="' + objekt + '"></label>' +
      '<p class="ortname" id="schattenWert"></p><p class="leise" id="schattenRichtung"></p></section>' +
      '<section class="karte breit"><h2>Direkte Sonne mit Bergen</h2>' + Horizont.zusammenfassung(t) + '</section>' +
      '<section class="karte breit"><h2>Dieser Tag</h2>' + sonder + '<div class="messwerte">' +
      zeile('Sonnenaufgang', uhrzeit(t.aufgang)) + zeile('Höchststand', uhrzeit(t.hoechststand)) +
      zeile('Sonnenuntergang', uhrzeit(t.untergang)) +
      t.abschnitte.filter((a) => a.art === 'blau' || a.art === 'gold').map((a) =>
        zeile(PHASEN[a.art][0], uhrzeit(a.start) + ' – ' + uhrzeit(a.ende))).join('') +
      '</div><p class="leise">' + FLACH + ' Golden Hour: Sonnenhöhe −4° bis 6°. Blue Hour: −6° bis −4°.</p></section></div>';
  }

  let anzeigen = null;
  let gebaut = '';

  // Nur die veränderlichen Teile nachführen; false = Seite muss neu gebaut werden (neuer Tag oder Zeitzone)
  function nachfuehren() {
    if (!anzeigen || tag().schluessel !== gebaut) return false;
    anzeigen();
    return true;
  }

  function binden(wurzel, neu) {
    if (!Standort.aktuell()) return;
    gebaut = tag().schluessel;
    const feld = wurzel.querySelector('#objektHoehe');
    let hoehe = 0;
    function schatten() {
      const t = tag(), p = position(zeitpunkt(), t.ort);
      const objekt = Number(feld.value);
      if (p.altitude > 0 && Horizont.sichtbar(p) === false) {
        wurzel.querySelector('#schattenWert').textContent = 'Kein direkter Schatten: die Sonne steht hinter dem Gelände.';
        wurzel.querySelector('#schattenRichtung').textContent = '';
        return;
      }
      wurzel.querySelector('#schattenWert').textContent = objekt > 0 ? schattenText(p.altitude, objekt) : 'Bitte eine Höhe eingeben.';
      wurzel.querySelector('#schattenRichtung').textContent = p.altitude > 0
        ? 'Schatten fällt nach ' + richtung((p.azimuth + 180) % 360) + ' (' + zahl((p.azimuth + 180) % 360) + '°), ebener Boden' : '';
    }
    feld.addEventListener('input', () => {
      if (Number(feld.value) > 0) Speicher.schreiben('objekthoehe', Number(feld.value));
      schatten();
    });
    anzeigen = steuerungBinden(wurzel, (t, ms) => {
      const p = position(ms, t.ort);
      hoehe = p.altitude;
      wurzel.querySelector('#kompass').innerHTML = kompass(t, ms);
      wurzel.querySelector('#sonnenWerte').innerHTML =
        zeile('Richtung', richtung(p.azimuth) + ' · ' + zahl(p.azimuth) + '°') +
        zeile('Höhe', zahl(hoehe, 1) + '°') +
        (Horizont.profil() ? zeile('Direkte Sonne', Horizont.sichtbar(p) ? 'ja' : 'nein') : '');
      schatten();
    }, neu);
  }

  return {
    PHASEN, FLACH, wahl, tag, zeitpunkt, position, artVon, uhrzeit, datumVon, verlauf, zahl, richtung,
    steuerung, steuerungBinden, ohneOrt, ortKarte, zeile, html, binden, nachfuehren
  };
})();
