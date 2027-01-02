(function () {
  const symbole = {
    dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
    wetter: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.500 4.300 4.300 0 0 0 7 18z',
    sonne: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5',
    karte: 'M3 19 9 7l4 7 2-3 6 8z',
    timeline: 'M3 12h18M7 8v8M13 10v4M18 7v10',
    ideen: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z',
    orte: 'M12 21s-6-5.500-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    shotlists: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
    equipment: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
    einstellungen: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
    mehr: 'M5 12h.010M12 12h.010M19 12h.010'
  };
  const icon = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + symbole[n] + '"/></svg>';

  // [id, Name, Untertitel, Phase, geplante Inhalte]
  const bereiche = [
    ['dashboard', 'Dashboard', 'Dein Drehtag auf einen Blick'],
    ['wetter', 'Wetter', 'Heute und die nächsten drei Tage', 2, ['Temperatur, Wind, Niederschlag', 'Wolken in drei Höhen', 'Bedeutung für deine Aufnahmen']],
    ['sonne', 'Sonnenstand', 'Richtung, Höhe und Schatten', 3, ['Kompass und Sonnenbahn', 'Golden Hour und Blue Hour', 'Schattenlänge nach Objekthöhe']],
    ['karte', '3D-Karte', 'Gelände und Horizont', 4, ['3D-Gelände', 'Horizontprofil', 'Bergabschattung']],
    ['timeline', 'Timeline', '24 Stunden, minutengenau', 3, ['Zeitregler 00:00 bis 24:00', 'Datumswahl', 'Markierte Lichtphasen']],
    ['ideen', 'Drehideen', 'Passend zu Licht und Wetter', 5, ['Ideen mit Perspektive, Brennweite, Einstellungen', 'Beste Drehzeiten mit Begründung']],
    ['orte', 'Drehorte', 'Deine gespeicherten Locations', 6, ['Koordinaten, Fotos, Notizen', 'Analyse pro Ort']],
    ['shotlists', 'Shotlists', 'Planen und abhaken', 6, ['Eigene Listen', 'Zuordnung zu Drehorten']],
    ['equipment', 'Equipment', 'Deine Ausrüstung', 6, ['Kamera, Objektiv, Monitor, Stativ', 'Eigenes Zubehör ergänzen']],
    ['einstellungen', 'Einstellungen', 'Installation, Daten und Backup', 7, ['Lokale Speicherung', 'Backup exportieren und importieren', 'Installation als App']]
  ];

  function dashboard() {
    return '<div class="raster">' +
      '<a class="karte breit kachel" href="#timeline"><h2>Tageslicht heute</h2><div id="dashLicht"></div></a>' +
      '<a class="karte kachel" href="#wetter"><h2>Standort</h2><div id="dashOrt"></div></a>' +
      '<a class="karte kachel" href="#wetter"><h2>Wetter</h2><div id="dashWetter"></div></a>' +
      '<a class="karte kachel" href="#sonne"><h2>Sonnenaufgang / -untergang</h2><div id="dashZeiten"></div></a>' +
      '<a class="karte kachel" href="#sonne"><h2>Sonnenhöhe / Richtung</h2><div id="dashSonne"></div></a>' +
      '<a class="karte kachel" href="#ideen"><h2>Nächstes Drehfenster</h2><div id="dashFenster"></div></a>' +
      '<a class="karte kachel" href="#ideen"><h2>Drehideen dafür</h2><div id="dashIdeen"></div></a>' +
      '</div>';
  }

  // Dashboard zeigt immer heute und jetzt, unabhängig von der Wahl auf anderen Seiten
  function dashSonne() {
    const licht = document.getElementById('dashLicht');
    if (!licht) return;
    Ideen.dashboard();
    const zeiten = document.getElementById('dashZeiten'), stand = document.getElementById('dashSonne');
    if (!Standort.aktuell()) {
      licht.innerHTML = '<p class="leise">Wähle einen Standort, dann erscheinen die Lichtzeiten.</p>';
      zeiten.innerHTML = stand.innerHTML = '<p class="wert">–</p><p class="leise">Zuerst Standort wählen</p>';
      return;
    }
    const gemerkt = { datum: Sonne.wahl.datum, minute: Sonne.wahl.minute };
    Sonne.wahl.datum = Sonne.wahl.minute = null;
    const t = Sonne.tag(), jetzt = Date.now();
    Object.assign(Sonne.wahl, gemerkt);
    const p = Sonne.position(jetzt, t.ort);
    const anteil = Math.min(100, Math.max(0, (jetzt - t.start) / (t.ende - t.start) * 100));
    licht.innerHTML = '<div class="lichtband" style="background:' + Sonne.verlauf(t) + '"></div>' +
      '<p class="leise">Jetzt: ' + Sonne.PHASEN[Sonne.artVon(p.altitude)][0] + ' (' + Math.round(anteil) + ' % des Tages vorbei)</p>';
    const berge = Horizont.sonnenzeiten(t);
    const flach = Sonne.uhrzeit(t.aufgang) + ' / ' + Sonne.uhrzeit(t.untergang);
    zeiten.innerHTML = !berge ? '<p class="wert">' + flach + '</p><p class="leise">Flacher Horizont, ohne Berge</p>' :
      '<p class="wert">' + (berge.abschnitte.length ? Sonne.uhrzeit(berge.erste) + ' / ' + Sonne.uhrzeit(berge.letzte) : 'keine Sonne') + '</p>' +
      '<p class="leise">Direkte Sonne mit Bergen · flacher Horizont: ' + flach + '</p>';
    stand.innerHTML = '<p class="wert">' + Sonne.zahl(p.altitude) + '° · ' + Sonne.richtung(p.azimuth) + '</p>' +
      '<p class="leise">Azimut ' + Sonne.zahl(p.azimuth) + '°</p>';
  }

  const wetterSeite = () => Standort.panel() + '<div id="wetterDaten" class="raster"></div>';

  // Füllt nur die Datenfelder, damit die Sucheingabe beim Nachladen erhalten bleibt
  function fuellen() {
    const ziel = document.getElementById('wetterDaten');
    if (ziel) ziel.innerHTML = Wetter.ansicht();
    const ort = document.getElementById('dashOrt');
    if (ort) ort.innerHTML = Standort.anzeige();
    const feld = document.getElementById('dashWetter');
    if (feld) {
      const k = Wetter.kurz();
      feld.innerHTML = '<p class="wert">' + k.wert + '</p><p class="leise">' + k.hinweis + '</p>';
    }
    dashSonne();
  }
  function nachAnzeige(inhalt) {
    Standort.binden(inhalt);
    fuellen();
    Wetter.laden();
    Horizont.laden();
  }
  window.addEventListener('wetter', fuellen);
  window.addEventListener('standort', () => {
    fuellen();
    Wetter.laden();
    Horizont.laden();
    if (module[location.hash.slice(1)]) neuAmPlatz();
  });
  window.addEventListener('online', () => Wetter.laden());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fuellen(); Wetter.laden(); } });
  document.getElementById('inhalt').addEventListener('click', (e) => {
    if (e.target.closest('[data-neuladen]')) Wetter.laden(true);
  });

  // Seiten mit eigenem Modul
  const module = { sonne: Sonne, karte: Karte, timeline: Timeline, ideen: Ideen };
  // Neu aufbauen, ohne nach oben zu springen
  function neuAmPlatz() {
    const y = window.scrollY;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    window.scrollTo(0, y);
  }
  function nachfuehren() {
    const modul = module[location.hash.slice(1)];
    if (modul && Standort.aktuell() && !modul.nachfuehren()) neuAmPlatz();
  }
  // Horizont fertig (oder Fehler): Anzeige neu aufbauen
  window.addEventListener('horizont', () => {
    dashSonne();
    if (module[location.hash.slice(1)] && Standort.aktuell()) neuAmPlatz();
  });

  // Jede Minute nachführen, solange "Jetzt" gewählt ist
  setInterval(() => {
    dashSonne();
    if (Sonne.wahl.minute === null && !document.hidden) nachfuehren();
  }, 60000);
  // Neue Wetterdaten (sie liefern auch die Zeitzone des Ortes)
  window.addEventListener('wetter', nachfuehren);

  // Planungsseiten: werden nicht automatisch neu aufgebaut, damit Eingaben erhalten bleiben
  const planung = { orte: Orte, shotlists: Shotlists, equipment: Equipment, einstellungen: Einstellungen };

  bereiche.forEach(function (b) {
    const [id, titel, untertitel, phase, punkte] = b;
    if (module[id]) {
      Router.registrieren(id, {
        titel, untertitel,
        html: module[id].html,
        nach: (inhalt) => { module[id].binden(inhalt, neuAmPlatz); Wetter.laden(); Horizont.laden(); }
      });
      return;
    }
    if (planung[id]) {
      Router.registrieren(id, { titel, untertitel, html: planung[id].html, nach: planung[id].binden });
      return;
    }
    Router.registrieren(id, {
      titel, untertitel,
      nach: id === 'dashboard' || id === 'wetter' ? nachAnzeige : null,
      html: id === 'dashboard' ? dashboard : id === 'wetter' ? wetterSeite : () =>
        '<section class="karte"><h2>Kommt in Phase ' + phase + '</h2><ul style="padding-left:1.1rem">' +
        punkte.map((p) => '<li>' + p + '</li>').join('') + '</ul></section>'
    });
  });

  const punkt = (id, name) =>
    '<a class="navpunkt" href="#' + id + '" data-ziel="' + id + '">' + icon(id) + '<span>' + name + '</span></a>';

  document.getElementById('nav').innerHTML = bereiche.map((b) => punkt(b[0], b[1])).join('');

  // Handy: 4 feste Ziele plus "Mehr"
  const haupt = ['dashboard', 'wetter', 'sonne', 'timeline'];
  const kurz = { sonne: 'Sonne' };
  const leiste = document.getElementById('tableiste');
  const mehr = document.getElementById('mehr');
  leiste.innerHTML = haupt.map((id) => punkt(id, kurz[id] || bereiche.find((b) => b[0] === id)[1])).join('') +
    '<button class="navpunkt" id="mehrKnopf" aria-expanded="false">' + icon('mehr') + '<span>Mehr</span></button>';
  mehr.innerHTML = bereiche.filter((b) => !haupt.includes(b[0])).map((b) => punkt(b[0], b[1])).join('');

  const knopf = document.getElementById('mehrKnopf');
  function mehrZeigen(offen) {
    mehr.hidden = !offen;
    knopf.setAttribute('aria-expanded', String(offen));
  }
  knopf.addEventListener('click', () => mehrZeigen(mehr.hidden));
  window.addEventListener('hashchange', () => mehrZeigen(false));

  const uhr = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit' });
  const netz = document.getElementById('netz');
  function tick() { document.getElementById('uhr').textContent = uhr.format(new Date()); }
  function netzStatus() {
    netz.textContent = navigator.onLine ? 'Online' : 'Offline: keine neuen Daten';
    netz.classList.toggle('offline', !navigator.onLine);
  }
  window.addEventListener('online', netzStatus);
  window.addEventListener('offline', netzStatus);
  setInterval(tick, 1000);
  tick();
  netzStatus();
  Router.starten();
})();
