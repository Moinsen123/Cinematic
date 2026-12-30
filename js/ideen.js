// Seite "Drehideen": beste Drehzeiten und passende Ideen; dazu die Dashboard-Karten
window.Ideen = (function () {
  const D = Drehzeiten;
  let wahl = 'jetzt';   // 'jetzt' oder Kennung eines Fensters
  let wurzelEl = null;

  const kennung = (f) => f.datum + '-' + f.art;
  const lichtVon = (art) => art.startsWith('gold') ? 'gold' : art.startsWith('blau') ? 'blau' : 'kante';
  const LICHTNAME = { gold: 'Golden Hour', blau: 'Blue Hour', kante: 'Tief stehende Sonne am Gelände', tag: 'Tageslicht', nacht: 'Nacht und Dämmerung' };
  const LAGENAME = { klar: 'wenig Wolken', wolkig: 'wechselnd bewölkt', bedeckt: 'bedeckt', nebel: 'Nebel', nass: 'Niederschlag', schnee: 'Schnee', wind: 'Böen', frost: 'Frost' };

  // Licht und Wetter in diesem Augenblick
  function jetztLage() {
    const t = Sonne.tag(Sonne.datumVon(Date.now(), Sonne.tag().zone));
    const p = Sonne.position(Date.now(), t.ort);
    const art = Sonne.artVon(p.altitude);
    const licht = art === 'gold' || art === 'blau' ? art : art === 'tag' ? 'tag' : 'nacht';
    const lage = D.lage(D.wetterIm(Date.now(), Date.now() + 60000));
    // Sonne hinter dem Berg: weiches Licht wie bei Bewölkung
    if (licht === 'tag' && Horizont.sichtbar(p) === false && !lage.includes('bedeckt')) {
      return { licht, lage: lage.filter((l) => l !== 'klar' && l !== 'wolkig').concat('bedeckt'), schatten: true };
    }
    return { licht, lage };
  }

  function passende(licht, lage) {
    return window.IDEEN.filter((i) => i.licht.includes(licht) &&
      !(i.nicht || []).some((l) => lage.includes(l)) &&
      (!i.nurBei || i.nurBei.some((l) => lage.includes(l))))
      .map((i) => ({ i, n: i.gut.filter((l) => lage.includes(l)).length * 2 + (i.nurBei ? 3 : 0) + (i.licht.length === 1 ? 1 : 0) }))
      .sort((a, b) => b.n - a.n).map((x) => x.i);
  }

  const merkmal = (name, wert) => '<div><dt class="leise">' + name + '</dt><dd>' + wert + '</dd></div>';
  const ideeKarte = (i) => '<article class="karte idee"><h3>' + i.titel + '</h3><p>' + i.text + '</p><dl>' +
    merkmal('Perspektive', i.blick) + merkmal('Brennweite', i.brennweite) +
    merkmal('Einstellungen', i.einstellung) + merkmal('Stütze', i.stativ) + '</dl>' +
    Equipment.hinweiseFuer(i).map((h) => '<p class="warnung abstand">' + h + '</p>').join('') +
    '<button type="button" class="knopf klein" data-idee="' + window.IDEEN.indexOf(i) + '"' +
    (Shotlists.enthaelt(i.titel) ? ' disabled>✓ In der Shotlist' : '>Zur Shotlist') + '</button></article>';

  function zielWahl() {
    const listen = Shotlists.alle();
    if (listen.length < 2) return '';
    const z = Shotlists.ziel().id;
    return '<label class="ortwahl leise breit">Ideen speichern in <select data-zielliste>' + listen.map((l) =>
      '<option value="' + Standort.sicher(l.id) + '"' + (l.id === z ? ' selected' : '') + '>' + Standort.sicher(l.name) + '</option>').join('') + '</select></label>';
  }

  const punkte = (f) => '<span class="note n' + (f.punkte >= 75 ? 3 : f.punkte >= 55 ? 2 : f.punkte >= 35 ? 1 : 0) + '">' + f.note + ' · ' + f.punkte + '</span>';

  function fensterListe(liste) {
    let html = '', tag = '';
    liste.forEach((f) => {
      if (f.datum !== tag) { tag = f.datum; html += '<h3 class="tagkopf">' + D.tagName(tag) + '</h3>'; }
      html += '<button type="button" class="fenster" data-fenster="' + kennung(f) + '" aria-pressed="' + (wahl === kennung(f)) + '">' +
        '<strong>' + D.zeitraum(f) + '</strong><span>' + f.name + '</span>' + punkte(f) + '</button>';
    });
    return html;
  }

  function detail(f) {
    return '<section class="karte breit"><h2>Warum diese Bewertung</h2><p class="ortname">' + D.tagName(f.datum) + ' · ' + f.name + ' · ' + D.zeitraum(f) + '</p>' +
      '<p>' + punkte(f) + '</p><ul class="gruende">' +
      f.gruende.map((g) => '<li><b>' + (g.p > 0 ? '+' + g.p : g.p < 0 ? '−' + -g.p : '·') + '</b>' + g.text + '</li>').join('') +
      '</ul><p class="leise">Grundwert je Lichtart, dann Zu- und Abschläge. Faustregeln auf Basis von Modellwetter, keine Garantie.</p>' +
      '<button type="button" class="knopf abstand" data-timeline="' + f.start + '" data-datum="' + f.datum + '">In der Timeline ansehen</button></section>';
  }

  function inhalt() {
    const liste = D.alle();
    const f = liste.find((x) => kennung(x) === wahl);
    if (!f) wahl = 'jetzt';
    const l = f ? { licht: lichtVon(f.art), lage: f.lage } : jetztLage();
    const ideen = passende(l.licht, l.lage);
    const daten = D.wetterDaten();
    const beste = D.naechstes(liste);

    let html = '';
    if (!daten) html += '<p class="warnung breit">Keine Wetterdaten: Bewertung und Ideen berücksichtigen nur das Licht.</p>';
    else if (Date.now() - daten.geladen > 3 * 3600 * 1000) html += '<p class="warnung breit">Die Wetterdaten sind älter als 3 Stunden.</p>';
    if (!Horizont.profil()) html += '<div class="breit">' + Horizont.status() + '</div>';

    html += '<section class="karte breit"><h2>Beste Drehzeiten</h2>' +
      (beste ? '<p class="leise">Nächstes lohnendes Fenster: ' + D.tagName(beste.datum) + ', ' + D.zeitraum(beste) + '. Tippe ein Fenster an für Begründung und Ideen.</p>' : '<p class="leise">An diesem Ort gibt es in den nächsten Tagen kein Lichtfenster.</p>') +
      '<button type="button" class="fenster" data-fenster="jetzt" aria-pressed="' + (wahl === 'jetzt') + '"><strong>Jetzt</strong><span>Ideen für diesen Moment</span></button>' +
      '<div class="fensterliste">' + fensterListe(liste) + '</div></section>';
    if (f) html += detail(f);
    html += '<h2 class="breit ideenkopf" id="ideenKopf">Ideen: ' + LICHTNAME[l.licht] +
      (l.lage.length ? ' · ' + l.lage.map((x) => l.schatten && x === 'bedeckt' ? 'Sonne hinter Gelände' : LAGENAME[x]).join(', ') : '') + '</h2>';
    html += zielWahl();
    html += ideen.length ? ideen.map(ideeKarte).join('') :
      '<section class="karte breit"><p class="leise">Für diese Kombination gibt es noch keine Idee.</p></section>';
    html += '<p class="leise breit">' + Equipment.fussnote() + '</p>';
    return html;
  }

  const html = () => Standort.aktuell() ? '<div class="raster" id="ideenSeite">' + inhalt() + '</div>' :
    '<div class="raster">' + Sonne.ohneOrt() + '</div>';

  function zeichnen() {
    const ziel = wurzelEl && wurzelEl.querySelector('#ideenSeite');
    if (!ziel) return false;
    // Offene Auswahlliste nicht unter den Fingern neu aufbauen
    if (ziel.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return true;
    const fokus = document.activeElement && document.activeElement.dataset.fenster;
    ziel.innerHTML = inhalt();
    if (fokus) { const k = ziel.querySelector('[data-fenster="' + fokus + '"]'); if (k) k.focus({ preventScroll: true }); }
    return true;
  }

  function binden(wurzel) {
    wurzelEl = wurzel;
    const seite = wurzel.querySelector('#ideenSeite');
    if (!seite) return;
    seite.addEventListener('change', (e) => {
      if (!e.target.matches('[data-zielliste]')) return;
      Shotlists.zielSetzen(e.target.value);
      e.target.blur();
      zeichnen();
    });
    seite.addEventListener('click', (e) => {
      const idee = e.target.closest('[data-idee]');
      if (idee) {
        if (Shotlists.ideeUebernehmen(window.IDEEN[Number(idee.dataset.idee)])) zeichnen();
        else idee.textContent = 'Speichern fehlgeschlagen';
        return;
      }
      const f = e.target.closest('[data-fenster]');
      if (f) { wahl = f.dataset.fenster; zeichnen(); return; }
      const t = e.target.closest('[data-timeline]');
      if (t) {
        Sonne.wahl.datum = t.dataset.datum;
        Sonne.wahl.minute = Math.round((Number(t.dataset.timeline) - Sonne.tag().start) / 60000);
        location.hash = '#timeline';
      }
    });
  }

  // Füllt die beiden Karten auf dem Dashboard
  function dashboard() {
    const fenster = document.getElementById('dashFenster'), ideen = document.getElementById('dashIdeen');
    if (!fenster || !ideen) return;
    if (!Standort.aktuell()) {
      fenster.innerHTML = ideen.innerHTML = '<p class="wert">–</p><p class="leise">Zuerst Standort wählen</p>';
      return;
    }
    const f = D.naechstes(D.alle());
    fenster.innerHTML = f ? '<p class="wert">' + Sonne.uhrzeit(f.start) + '</p><p class="leise">' + D.tagName(f.datum) + ' · ' + f.name +
      ' bis ' + Sonne.uhrzeit(f.ende) + '</p><p class="abstand">' + punkte(f) + '</p>' : '<p class="wert">–</p>';
    const l = f ? { licht: lichtVon(f.art), lage: f.lage } : jetztLage();
    const top = passende(l.licht, l.lage).slice(0, 3);
    ideen.innerHTML = top.length ? '<ul class="hinweise">' + top.map((i) => '<li>' + i.titel + '</li>').join('') + '</ul>' : '<p class="leise">Keine passende Idee.</p>';
  }

  return { html, binden, nachfuehren: zeichnen, dashboard, passende };
})();
