// Standort: GPS, Ortssuche (Open-Meteo Geocoding) und Koordinaten-Eingabe
window.Standort = (function () {
  const sicher = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => '&#' + z.charCodeAt(0) + ';');
  const koord = (o) => o.lat.toFixed(4) + ', ' + o.lon.toFixed(4);

  const meter = (m) => m >= 1000 ? Math.round(m / 1000) + ' km' : Math.round(m) + ' m';

  // Warnt bei grober Ortung (typisch am PC ohne GPS-Empfänger)
  function genauigkeitsWarnung(o) {
    // Ältere gespeicherte Orte tragen die Genauigkeit nur im Text
    const alt = /Genauigkeit ca\. (\d+) m$/.exec(o.region || '');
    const g = o.genauigkeit || (alt ? Number(alt[1]) : 0);
    if (g <= 1000) return '';
    return '<p class="warnung abstand" role="alert"><strong>Ungenauer Standort:</strong> nur auf ca. ' + meter(g) +
      ' genau. Sonnenzeiten, Wetter und Gelände können deutlich abweichen. Bitte suche den Ort über die Ortssuche oder gib Koordinaten ein.</p>';
  }

  const aktuell = () => Speicher.lesen('standort', null);
  const zuletzt = () => Speicher.lesen('standorte', []);

  function setzen(ort) {
    Speicher.schreiben('standort', ort);
    const liste = zuletzt().filter((o) => koord(o) !== koord(ort));
    Speicher.schreiben('standorte', [ort].concat(liste).slice(0, 5));
    window.dispatchEvent(new CustomEvent('standort', { detail: ort }));
  }

  // Versteht "47.2692, 11.4041", "47,2692 11,4041" und "47.2692 N, 11.4041 E"
  function koordinatenLesen(text) {
    const muster = /^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*°?\s*([NS])?\s*(?:[,;]\s*|\s+)(-?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([EOW])?\s*$/i;
    const t = muster.exec(text);
    if (!t) return null;
    let lat = Number(t[1].replace(',', '.'));
    let lon = Number(t[3].replace(',', '.'));
    if (/s/i.test(t[2] || '')) lat = -Math.abs(lat);
    if (/w/i.test(t[4] || '')) lon = -Math.abs(lon);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat, lon };
  }

  async function suchen(text) {
    const url = 'https://geocoding-api.open-meteo.com/v1/search?count=6&language=de&format=json&name=' +
      encodeURIComponent(text);
    const antwort = await fetch(url);
    if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
    const daten = await antwort.json();
    return (daten.results || []).map((r) => ({
      lat: r.latitude, lon: r.longitude, name: r.name,
      region: [r.admin1, r.country].filter(Boolean).join(', '),
      zone: r.timezone
    }));
  }

  function gps() {
    return new Promise((ok, fehler) => {
      if (!navigator.geolocation) return fehler(new Error('Dieses Gerät bietet keine Standortbestimmung.'));
      navigator.geolocation.getCurrentPosition(
        (p) => ok({
          lat: p.coords.latitude, lon: p.coords.longitude, name: 'Mein Standort',
          region: 'GPS, Genauigkeit ca. ' + meter(p.coords.accuracy),
          genauigkeit: Math.round(p.coords.accuracy)
        }),
        (e) => fehler(new Error(e.code === 1
          ? 'Standortzugriff abgelehnt. Du kannst ihn in den Browser-Einstellungen erlauben oder den Ort suchen.'
          : 'Standort konnte nicht bestimmt werden. Bitte Ort suchen oder Koordinaten eingeben.')),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
      );
    });
  }

  const ortKnopf = (o) => '<button type="button" class="treffer" data-ort="' + sicher(JSON.stringify(o)) + '">' +
    '<strong>' + sicher(o.name) + '</strong><span class="leise">' + sicher(o.region || koord(o)) + '</span></button>';

  function anzeige() {
    const o = aktuell();
    if (!o) return '<p class="leise">Noch kein Standort gewählt.</p>';
    return '<p class="ortname">' + sicher(o.name) + '</p><p class="leise">' +
      sicher(o.region ? o.region + ' · ' : '') + koord(o) + '</p>' + genauigkeitsWarnung(o);
  }

  function panel() {
    const liste = zuletzt();
    return '<section class="karte breit"><h2>Standort</h2><div id="ortAnzeige">' + anzeige() + '</div>' +
      '<form id="ortForm" class="suchzeile">' +
      '<input id="ortText" type="search" placeholder="Ort oder Koordinaten (47.27, 11.40)" aria-label="Ort oder Koordinaten" autocomplete="off">' +
      '<button class="knopf haupt">Suchen</button>' +
      '<button type="button" class="knopf" id="gpsKnopf">GPS verwenden</button></form>' +
      '<p id="ortMeldung" class="leise" role="status"></p><div id="ortTreffer" class="trefferliste"></div>' +
      (liste.length ? '<p class="leise abstand">Zuletzt verwendet</p><div id="ortZuletzt" class="trefferliste">' +
        liste.map(ortKnopf).join('') + '</div>' : '<div id="ortZuletzt" class="trefferliste"></div>') +
      '</section>';
  }

  function binden(wurzel) {
    const form = wurzel.querySelector('#ortForm');
    if (!form) return;
    const meldung = wurzel.querySelector('#ortMeldung');
    const treffer = wurzel.querySelector('#ortTreffer');
    let lauf = 0;

    function waehlen(ort) {
      lauf++;
      setzen(ort);
      meldung.textContent = '';
      treffer.innerHTML = '';
      wurzel.querySelector('#ortAnzeige').innerHTML = anzeige();
      wurzel.querySelector('#ortZuletzt').innerHTML = zuletzt().map(ortKnopf).join('');
    }

    form.addEventListener('submit', async (ereignis) => {
      ereignis.preventDefault();
      const text = wurzel.querySelector('#ortText').value.trim();
      if (!text) return;
      const punkt = koordinatenLesen(text);
      if (punkt) return waehlen({ ...punkt, name: 'Koordinaten', region: '' });
      const nummer = ++lauf;
      meldung.textContent = 'Suche läuft …';
      treffer.innerHTML = '';
      try {
        const orte = await suchen(text);
        if (nummer !== lauf) return;
        meldung.textContent = orte.length ? 'Bitte Ort auswählen:' : 'Nichts gefunden. Versuche einen Ortsnamen ohne Zusätze.';
        treffer.innerHTML = orte.map(ortKnopf).join('');
      } catch (e) {
        if (nummer === lauf) meldung.textContent = 'Ortssuche nicht erreichbar. Koordinaten kannst du trotzdem eingeben.';
      }
    });

    wurzel.querySelector('#gpsKnopf').addEventListener('click', async () => {
      const nummer = ++lauf;
      meldung.textContent = 'Standort wird bestimmt …';
      try {
        const ort = await gps();
        if (nummer === lauf) waehlen(ort);
      } catch (e) {
        if (nummer === lauf) meldung.textContent = e.message;
      }
    });

    wurzel.querySelector('.karte').addEventListener('click', (ereignis) => {
      const knopf = ereignis.target.closest('[data-ort]');
      if (knopf) waehlen(JSON.parse(knopf.dataset.ort));
    });
  }

  return { aktuell, setzen, koordinatenLesen, panel, binden, anzeige, sicher };
})();
