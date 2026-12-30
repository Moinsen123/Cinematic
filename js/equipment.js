// Seite "Equipment": eigene Ausrüstung; die Drehideen richten sich danach
window.Equipment = (function () {
  const sicher = Standort.sicher;
  const TYPEN = ['Kamera', 'Objektiv', 'Monitor', 'Stativ', 'ND-Filter', 'Ton', 'Licht', 'Sonstiges'];
  const START = [
    { id: 'e1', typ: 'Kamera', name: 'Panasonic Lumix S5II' },
    { id: 'e2', typ: 'Objektiv', name: 'Panasonic LUMIX S 20–60mm F3.5–5.6', von: 20, bis: 60 },
    { id: 'e3', typ: 'Monitor', name: 'PortKeys HD7T' },
    { id: 'e4', typ: 'Stativ', name: 'Stativ' }
  ];
  let wurzelEl = null;

  const alle = () => Speicher.lesen('equipment', START);
  const speichern = (liste) => Speicher.schreiben('equipment', liste);
  const hat = (typ) => alle().some((e) => e.typ === typ);

  // Hinweise, wenn eine Drehidee nicht zur Ausrüstung passt
  function hinweiseFuer(idee) {
    const h = [];
    if (/Stativ nötig/.test(idee.stativ) && !hat('Stativ')) h.push('Braucht ein Stativ, in deinem Equipment ist keines eingetragen.');
    const zahlen = (idee.brennweite.match(/\d+/g) || []).map(Number);
    const objektive = alle().filter((e) => e.typ === 'Objektiv' && e.von);
    if (zahlen.length && objektive.length) {
      const min = Math.min(...zahlen), max = Math.max(...zahlen);
      if (!objektive.some((o) => o.von <= max && (o.bis || o.von) >= min)) h.push('Diese Brennweite deckt keines deiner Objektive ab.');
    }
    return h;
  }

  function fussnote() {
    const kamera = alle().find((e) => e.typ === 'Kamera');
    let text = 'Die Einstellungen sind Startwerte, gerechnet für Lumix S5II mit 20–60 mm.';
    if (kamera && !/s5\s*ii/i.test(kamera.name)) text += ' Für ' + sicher(kamera.name) + ' bitte selbst anpassen.';
    text += hat('ND-Filter') ? ' Mit deinem ND-Filter kannst du auch bei Sonne bei 1/50 bleiben.' :
      ' Ohne ND-Filter bei Sonne abblenden oder kürzer als 1/50 belichten (Bewegung wirkt dann härter).';
    return text + ' Mit V-Log liegt die Basis-ISO höher (640), dann wird es noch heller.';
  }

  const eintrag = (e) => '<li class="zeile-eintrag"><div><strong>' + sicher(e.name) + '</strong>' +
    (e.von ? '<span class="leise"> · ' + e.von + (e.bis && e.bis !== e.von ? '–' + e.bis : '') + ' mm</span>' : '') +
    (e.notiz ? '<p class="leise">' + sicher(e.notiz) + '</p>' : '') + '</div>' +
    '<button type="button" class="knopf klein" data-weg="' + sicher(e.id) + '" aria-label="' + sicher(e.name) + ' entfernen">Entfernen</button></li>';

  function liste() {
    const daten = alle();
    const gruppen = TYPEN.filter((t) => daten.some((e) => e.typ === t));
    return gruppen.length ? gruppen.map((t) => '<section class="karte"><h2>' + t + '</h2><ul class="eintraege">' +
      daten.filter((e) => e.typ === t).map(eintrag).join('') + '</ul></section>').join('') :
      '<section class="karte breit"><p class="leise">Noch nichts eingetragen.</p></section>';
  }

  const html = () => '<div class="raster"><section class="karte breit"><h2>Hinzufügen</h2><form id="eqForm" class="felder">' +
    '<label>Art<select name="typ">' + TYPEN.map((t) => '<option>' + t + '</option>').join('') + '</select></label>' +
    '<label class="weit">Bezeichnung<input name="name" required maxlength="80"></label>' +
    '<label data-mm hidden>Brennweite von (mm)<input name="von" type="number" min="1" max="2000"></label>' +
    '<label data-mm hidden>bis (mm)<input name="bis" type="number" min="1" max="2000"></label>' +
    '<label class="weit">Notiz<input name="notiz" maxlength="160"></label>' +
    '<button class="knopf haupt">Hinzufügen</button></form><p class="warnung" id="eqMeldung" role="alert"></p></section></div>' +
    '<div class="raster abstand" id="eqListe">' + liste() + '</div>';

  function binden(wurzel) {
    wurzelEl = wurzel.querySelector('#eqListe');
    const form = wurzel.querySelector('#eqForm');
    const mm = () => form.querySelectorAll('[data-mm]').forEach((f) => { f.hidden = form.elements.typ.value !== 'Objektiv'; });
    form.elements.typ.addEventListener('change', mm);
    mm();
    const zeigen = (neu) => {
      const ok = speichern(neu);
      wurzel.querySelector('#eqMeldung').textContent = ok ? '' : 'Speichern fehlgeschlagen. Der Browser-Speicher ist voll oder gesperrt.';
      wurzelEl.innerHTML = liste();
      return ok;
    };
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = form.elements, name = f.name.value.trim();
      if (!name) return;
      const e = { id: Speicher.neueId(), typ: f.typ.value, name, notiz: f.notiz.value.trim() };
      if (e.typ === 'Objektiv' && Number(f.von.value) > 0) {
        const a = Number(f.von.value), b = Number(f.bis.value) || a;
        e.von = Math.min(a, b);
        e.bis = Math.max(a, b);
      }
      if (zeigen(alle().concat(e))) { f.name.value = f.notiz.value = f.von.value = f.bis.value = ''; }
    });
    wurzelEl.addEventListener('click', (ev) => {
      const k = ev.target.closest('[data-weg]');
      if (!k) return;
      const e = alle().find((x) => x.id === k.dataset.weg);
      if (e && confirm('"' + e.name + '" entfernen?')) zeigen(alle().filter((x) => x.id !== e.id));
    });
  }

  return { html, binden, alle, hat, hinweiseFuer, fussnote };
})();
