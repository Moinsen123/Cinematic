// Seite "Shotlists": eigene Listen, abhaken, Zuordnung zu Drehorten
window.Shotlists = (function () {
  const sicher = Standort.sicher;
  let wurzelEl = null;

  const alle = () => Speicher.lesen('shotlists', []);
  const speichern = (liste) => Speicher.schreiben('shotlists', liste);
  const fuerOrt = (id) => alle().filter((l) => l.ort === id);
  const neu = (name, ort) => ({ id: Speicher.neueId(), name, ort: ort || '', shots: [] });

  // Ziel für Drehideen: zuletzt benutzte Liste, sonst die erste
  function ziel() {
    const l = alle(), gemerkt = Speicher.lesen('shotlistZiel', '');
    return l.find((x) => x.id === gemerkt) || l[0] || null;
  }
  const zielSetzen = (id) => Speicher.schreiben('shotlistZiel', id);
  const enthaelt = (titel) => { const z = ziel(); return !!z && z.shots.some((s) => s.titel === titel); };

  function ideeUebernehmen(idee) {
    const liste = alle();
    let z = ziel();
    if (!z) { z = neu('Drehideen'); liste.push(z); }
    liste.find((l) => l.id === z.id).shots.push({
      id: Speicher.neueId(), titel: idee.titel, fertig: false,
      notiz: [idee.brennweite, idee.blick, idee.einstellung].join(' · ')
    });
    zielSetzen(z.id);
    return speichern(liste);
  }

  const ortWahl = (gewaehlt) => '<option value="">Kein Drehort</option>' + Orte.alle().map((o) =>
    '<option value="' + sicher(o.id) + '"' + (o.id === gewaehlt ? ' selected' : '') + '>' + sicher(o.name) + '</option>').join('');

  const shot = (s, i, n) => '<li class="zeile-eintrag' + (s.fertig ? ' fertig' : '') + '" data-shot="' + sicher(s.id) + '">' +
    '<label class="haken"><input type="checkbox"' + (s.fertig ? ' checked' : '') + '><span><strong>' + sicher(s.titel) + '</strong>' +
    (s.notiz ? '<span class="leise">' + sicher(s.notiz) + '</span>' : '') + '</span></label><span class="werkzeuge">' +
    '<button type="button" class="knopf klein" data-hoch aria-label="Nach oben"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
    '<button type="button" class="knopf klein" data-runter aria-label="Nach unten"' + (i === n - 1 ? ' disabled' : '') + '>↓</button>' +
    '<button type="button" class="knopf klein" data-weg aria-label="Shot entfernen">✕</button></span></li>';

  function karte(l) {
    const fertig = l.shots.filter((s) => s.fertig).length;
    return '<section class="karte breit" data-liste="' + sicher(l.id) + '"><h3>' + sicher(l.name) + '</h3>' +
      '<p class="leise">' + fertig + ' von ' + l.shots.length + ' erledigt</p>' +
      '<label class="ortwahl leise">Drehort <select data-ortwahl>' + ortWahl(l.ort) + '</select></label>' +
      '<ul class="eintraege">' + l.shots.map((s, i) => shot(s, i, l.shots.length)).join('') + '</ul>' +
      '<form class="felder" data-shotneu><label class="weit">Neuer Shot<input name="titel" required maxlength="120"></label>' +
      '<label class="weit">Notiz<input name="notiz" maxlength="300" placeholder="Brennweite, Perspektive …"></label>' +
      '<button class="knopf">Hinzufügen</button></form>' +
      '<div class="knopfzeile"><button type="button" class="knopf" data-umbenennen>Umbenennen</button>' +
      '<button type="button" class="knopf" data-zuruecksetzen>Haken zurücksetzen</button>' +
      '<button type="button" class="knopf gefahr" data-loeschen>Liste löschen</button></div></section>';
  }

  const liste = () => alle().length ? alle().map(karte).join('') :
    '<section class="karte breit"><p class="leise">Noch keine Shotlist. Lege eine an oder übernimm eine Idee aus den <a href="#ideen">Drehideen</a>.</p></section>';

  const html = () => '<div class="raster"><section class="karte breit"><h2>Neue Shotlist</h2><form id="listeNeu" class="felder">' +
    '<label class="weit">Name<input name="name" required maxlength="80" placeholder="Wintermorgen am Inn"></label>' +
    '<label>Drehort<select name="ort">' + ortWahl('') + '</select></label>' +
    '<button class="knopf haupt">Anlegen</button></form><p class="warnung" id="listeMeldung" role="alert"></p></section></div>' +
    '<div class="raster abstand" id="listen">' + liste() + '</div>';

  function zeigen(daten) {
    const ok = speichern(daten);
    document.getElementById('listeMeldung').textContent = ok ? '' : 'Speichern fehlgeschlagen. Der Browser-Speicher ist voll oder gesperrt.';
    wurzelEl.innerHTML = liste();
    return ok;
  }

  // Ändert eine Liste und zeichnet neu
  function aendern(id, tun) {
    const daten = alle(), l = daten.find((x) => x.id === id);
    if (!l) return false;
    tun(l);
    return zeigen(daten);
  }

  function binden(wurzel) {
    wurzelEl = wurzel.querySelector('#listen');
    const form = wurzel.querySelector('#listeNeu');
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const name = form.elements.name.value.trim();
      if (!name) return;
      const l = neu(name, form.elements.ort.value);
      zielSetzen(l.id);
      if (zeigen([l].concat(alle()))) form.elements.name.value = '';
    });

    wurzelEl.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const id = ev.target.closest('[data-liste]').dataset.liste;
      const titel = ev.target.elements.titel.value.trim(), notiz = ev.target.elements.notiz.value.trim();
      if (!titel) return;
      aendern(id, (l) => l.shots.push({ id: Speicher.neueId(), titel, notiz, fertig: false }));
      wurzelEl.querySelector('[data-liste="' + id + '"] [name="titel"]').focus({ preventScroll: true });
    });

    wurzelEl.addEventListener('change', (ev) => {
      const karteEl = ev.target.closest('[data-liste]');
      if (!karteEl) return;
      const id = karteEl.dataset.liste;
      if (ev.target.matches('[data-ortwahl]')) return void aendern(id, (l) => { l.ort = ev.target.value; });
      const li = ev.target.closest('[data-shot]');
      if (li) aendern(id, (l) => { l.shots.find((s) => s.id === li.dataset.shot).fertig = ev.target.checked; });
    });

    wurzelEl.addEventListener('click', (ev) => {
      const karteEl = ev.target.closest('[data-liste]');
      if (!karteEl || !ev.target.closest('button')) return;
      const id = karteEl.dataset.liste, l = alle().find((x) => x.id === id);
      const li = ev.target.closest('[data-shot]');
      const hat = (a) => ev.target.closest('[' + a + ']');
      if (li && (hat('data-hoch') || hat('data-runter'))) {
        aendern(id, (x) => {
          const i = x.shots.findIndex((s) => s.id === li.dataset.shot), j = i + (hat('data-hoch') ? -1 : 1);
          if (x.shots[j]) [x.shots[i], x.shots[j]] = [x.shots[j], x.shots[i]];
        });
      } else if (li && hat('data-weg')) {
        aendern(id, (x) => { x.shots = x.shots.filter((s) => s.id !== li.dataset.shot); });
      } else if (hat('data-umbenennen')) {
        const name = (prompt('Neuer Name der Liste', l.name) || '').trim();
        if (name) aendern(id, (x) => { x.name = name.slice(0, 80); });
      } else if (hat('data-zuruecksetzen')) {
        aendern(id, (x) => x.shots.forEach((s) => { s.fertig = false; }));
      } else if (hat('data-loeschen') && confirm('Shotlist "' + l.name + '" löschen?')) {
        zeigen(alle().filter((x) => x.id !== id));
      }
    });
  }

  return { html, binden, alle, fuerOrt, ziel, zielSetzen, enthaelt, ideeUebernehmen };
})();
