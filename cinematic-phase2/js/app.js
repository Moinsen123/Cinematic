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
    ['einstellungen', 'Einstellungen', 'Darstellung, Daten und Backup', 7, ['Lokale Speicherung', 'Backup exportieren und importieren', 'Installation als App']]
  ];

  const karte = (titel, wert, hinweis) =>
    '<section class="karte"><h2>' + titel + '</h2><p class="wert">' + wert + '</p><p class="leise">' + hinweis + '</p></section>';

  function dashboard() {
    return '<div class="raster">' +
      '<section class="karte breit"><h2>Tageslicht</h2><div class="lichtband"></div>' +
      '<p class="leise">Schematische Darstellung. Die echten Zeiten für deinen Standort folgen in Phase 3.</p></section>' +
      '<a class="karte kachel" href="#wetter"><h2>Standort</h2><div id="dashOrt"></div></a>' +
      '<a class="karte kachel" href="#wetter"><h2>Wetter</h2><div id="dashWetter"></div></a>' +
      karte('Sonnenaufgang / -untergang', '–', 'Folgt in Phase 3') +
      karte('Sonnenhöhe / Richtung', '–', 'Folgt in Phase 3') +
      karte('Nächstes Drehfenster', '–', 'Folgt in Phase 5') +
      karte('Drehideen', '–', 'Folgen in Phase 5') +
      '</div>';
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
  }
  function nachAnzeige(inhalt) {
    Standort.binden(inhalt);
    fuellen();
    Wetter.laden();
  }
  window.addEventListener('wetter', fuellen);
  window.addEventListener('standort', () => { fuellen(); Wetter.laden(); });
  window.addEventListener('online', () => Wetter.laden());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { fuellen(); Wetter.laden(); } });
  document.getElementById('inhalt').addEventListener('click', (e) => {
    if (e.target.closest('[data-neuladen]')) Wetter.laden(true);
  });

  bereiche.forEach(function (b) {
    const [id, titel, untertitel, phase, punkte] = b;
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
