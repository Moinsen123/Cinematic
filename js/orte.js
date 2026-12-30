// Seite "Drehorte": gespeicherte Locations mit Notizen, Fotos und Analyse
window.Orte = (function () {
  const sicher = Standort.sicher;
  let wurzelEl = null, offen = null, urls = [];

  const alle = () => Speicher.lesen('orte', []);
  const speichern = (liste) => Speicher.schreiben('orte', liste);
  const finden = (id) => alle().find((o) => o.id === id);
  const koord = (o) => o.lat.toFixed(4) + ', ' + o.lon.toFixed(4);

  // Zeitzone aus Ortssuche oder zuletzt geladenem Wetter übernehmen
  function zoneVon(o) {
    if (o.zone) return o.zone;
    const w = Speicher.lesen('wetter', null);
    return w && w.ort === o.lat.toFixed(4) + ',' + o.lon.toFixed(4) ? w.roh.timezone : undefined;
  }

  function sonnenzeile(o) {
    const zone = o.zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const t = SunCalc.getTimes(new Date(), o.lat, o.lon);
    const uhr = (d) => d && !isNaN(d) ? d.toLocaleTimeString('de-AT', { timeZone: zone, hour: '2-digit', minute: '2-digit' }) : '–';
    return 'Heute: Aufgang ' + uhr(t.sunrise) + ' · Untergang ' + uhr(t.sunset) + ' (flacher Horizont)';
  }

  function detail(o) {
    const listen = window.Shotlists.fuerOrt(o.id);
    return '<div class="abstand">' +
      '<form class="felder" data-bearbeiten><label class="weit">Name<input name="name" required maxlength="80" value="' + sicher(o.name) + '"></label>' +
      '<label class="weit">Notizen<textarea name="notiz" rows="4" maxlength="2000">' + sicher(o.notiz) + '</textarea></label>' +
      '<button class="knopf">Änderungen speichern</button></form><p class="leise" data-meldung role="status"></p>' +
      '<div class="fotos" data-fotos><p class="leise">Fotos werden geladen …</p></div>' +
      '<label class="knopf datei">Foto hinzufügen<input type="file" accept="image/*" multiple data-datei></label>' +
      (listen.length ? '<p class="leise abstand">Shotlists: ' + listen.map((l) => sicher(l.name)).join(', ') + ' · <a href="#shotlists">öffnen</a></p>' : '') +
      '<div class="knopfzeile"><button type="button" class="knopf gefahr" data-loeschen>Ort löschen</button></div></div>';
  }

  function karte(o) {
    const auf = offen === o.id;
    return '<article class="karte' + (auf ? ' breit' : '') + '" data-id="' + sicher(o.id) + '"><h3>' + sicher(o.name) + '</h3>' +
      '<p class="leise">' + (o.region ? sicher(o.region) + ' · ' : '') + koord(o) + '</p><p class="leise">' + sonnenzeile(o) + '</p>' +
      (!auf && o.notiz ? '<p class="kurz">' + sicher(o.notiz) + '</p>' : '') +
      '<div class="knopfzeile"><button type="button" class="knopf haupt" data-analyse="sonne">Sonnenstand</button>' +
      '<button type="button" class="knopf" data-analyse="karte">3D-Karte</button>' +
      '<button type="button" class="knopf" data-analyse="ideen">Drehideen</button>' +
      '<button type="button" class="knopf" data-auf aria-expanded="' + auf + '">' + (auf ? 'Schließen' : 'Details und Fotos') + '</button></div>' +
      (auf ? detail(o) : '') + '</article>';
  }

  const liste = () => alle().length ? alle().map(karte).join('') :
    '<section class="karte breit"><p class="leise">Noch keine Drehorte gespeichert.</p></section>';

  function html() {
    const s = Standort.aktuell();
    return '<div class="raster"><section class="karte breit"><h2>Neuer Drehort</h2><form id="ortNeu" class="felder">' +
      '<label class="weit">Name<input name="name" required maxlength="80" value="' + sicher(s && s.name !== 'Koordinaten' && s.name !== 'Mein Standort' ? s.name : '') + '"></label>' +
      '<label class="weit">Koordinaten<input name="koord" required placeholder="47.2692, 11.4041" value="' + (s ? koord(s) : '') + '"></label>' +
      '<label class="weit">Notiz<input name="notiz" maxlength="2000" placeholder="Parken, Zugang, beste Perspektive …"></label>' +
      '<button class="knopf haupt">Ort speichern</button></form>' +
      '<p class="leise">Vorausgefüllt mit deinem aktuellen Standort. Anderen Ort suchen: <a href="#wetter">Standortsuche</a>.</p>' +
      '<p class="warnung" id="ortNeuMeldung" role="alert"></p></section></div>' +
      '<div class="raster abstand" id="orteListe">' + liste() + '</div>';
  }

  const freigeben = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };

  async function fotosZeigen() {
    const id = offen;
    const ziel = wurzelEl.querySelector('[data-fotos]');
    if (!id || !ziel) return;
    try {
      const fotos = await Fotos.vonOrt(id);
      if (id !== offen || !ziel.isConnected) return;
      freigeben();
      ziel.innerHTML = fotos.length ? fotos.map((f, i) => {
        const u = URL.createObjectURL(f.blob);
        urls.push(u);
        return '<figure><a href="' + u + '" target="_blank"><img src="' + u + '" alt="Foto ' + (i + 1) + '"></a>' +
          '<button type="button" class="knopf klein" data-foto="' + sicher(f.id) + '">Foto löschen</button></figure>';
      }).join('') : '<p class="leise">Noch keine Fotos.</p>';
    } catch (e) {
      ziel.innerHTML = '<p class="warnung">Fotospeicher nicht verfügbar (z. B. im privaten Fenster).</p>';
    }
  }

  function zeichnen() {
    freigeben();
    wurzelEl.innerHTML = liste();
    fotosZeigen();
  }

  function binden(wurzel) {
    wurzelEl = wurzel.querySelector('#orteListe');
    const form = wurzel.querySelector('#ortNeu');
    const meldung = wurzel.querySelector('#ortNeuMeldung');

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = form.elements, name = f.name.value.trim();
      const p = Standort.koordinatenLesen(f.koord.value);
      if (!name) return;
      if (!p) { meldung.textContent = 'Koordinaten nicht erkannt. Beispiel: 47.2692, 11.4041'; return; }
      // Region und Zeitzone nur übernehmen, wenn die Koordinaten unverändert sind
      const s = Standort.aktuell();
      const gleich = s && koord(s) === koord(p);
      const ort = { id: Speicher.neueId(), name, lat: p.lat, lon: p.lon, notiz: f.notiz.value.trim(),
        region: gleich && !s.genauigkeit ? s.region : '', zone: gleich ? zoneVon(s) : undefined };
      if (!speichern([ort].concat(alle()))) { meldung.textContent = 'Speichern fehlgeschlagen. Der Browser-Speicher ist voll oder gesperrt.'; return; }
      meldung.textContent = '';
      f.name.value = f.notiz.value = '';
      zeichnen();
    });

    wurzelEl.addEventListener('click', async (ev) => {
      const artikel = ev.target.closest('[data-id]');
      if (!artikel) return;
      const o = finden(artikel.dataset.id);
      if (!o) return;
      const analyse = ev.target.closest('[data-analyse]');
      if (analyse) {
        Standort.setzen({ lat: o.lat, lon: o.lon, name: o.name, region: o.region, zone: o.zone });
        location.hash = '#' + analyse.dataset.analyse;
        return;
      }
      if (ev.target.closest('[data-auf]')) { offen = offen === o.id ? null : o.id; zeichnen(); return; }
      const foto = ev.target.closest('[data-foto]');
      if (foto && confirm('Dieses Foto löschen?')) { await Fotos.loeschen(foto.dataset.foto); fotosZeigen(); }
      if (ev.target.closest('[data-loeschen]') && confirm('Drehort "' + o.name + '" mit Notizen und Fotos löschen?')) {
        speichern(alle().filter((x) => x.id !== o.id));
        offen = null;
        zeichnen();
        Fotos.loeschenVonOrt(o.id).catch(() => {});
      }
    });

    wurzelEl.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = ev.target.elements, id = ev.target.closest('[data-id]').dataset.id;
      const name = f.name.value.trim();
      if (!name) return;
      const ok = speichern(alle().map((o) => o.id === id ? { ...o, name, notiz: f.notiz.value.trim() } : o));
      ev.target.closest('[data-id]').querySelector('h3').textContent = name;
      ev.target.closest('[data-id]').querySelector('[data-meldung]').textContent = ok ? 'Gespeichert.' : 'Speichern fehlgeschlagen.';
    });

    wurzelEl.addEventListener('change', async (ev) => {
      if (!ev.target.matches('[data-datei]')) return;
      const id = offen, dateien = Array.from(ev.target.files);
      const meldung = ev.target.closest('[data-id]').querySelector('[data-meldung]');
      ev.target.value = '';
      let fehler = 0;
      meldung.textContent = 'Fotos werden gespeichert …';
      for (const d of dateien) { try { await Fotos.hinzu(id, d); } catch (e) { fehler++; } }
      meldung.textContent = fehler ? fehler + ' Foto(s) konnten nicht gespeichert werden (Format oder Speicherplatz).' : '';
      fotosZeigen();
    });

    fotosZeigen();
  }

  return { html, binden, alle, finden };
})();
