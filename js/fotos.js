// Fotos der Drehorte in IndexedDB (für LocalStorage wären sie zu groß)
window.Fotos = (function () {
  let db = null;
  function oeffnen() {
    if (db) return db;
    db = new Promise((ok, fehler) => {
      const a = indexedDB.open('cinematic', 1);
      a.onupgradeneeded = () => a.result.createObjectStore('fotos', { keyPath: 'id' }).createIndex('ort', 'ort');
      a.onsuccess = () => ok(a.result);
      a.onerror = () => fehler(a.error);
    });
    db.catch(() => { db = null; });
    return db;
  }
  async function auftrag(modus, arbeit) {
    const d = await oeffnen();
    return new Promise((ok, fehler) => {
      const t = d.transaction('fotos', modus);
      const a = arbeit(t.objectStore('fotos'));
      t.oncomplete = () => ok(a && a.result);
      t.onerror = t.onabort = () => fehler(t.error);
    });
  }

  // Verkleinert auf höchstens 1600 px, damit der Speicher nicht vollläuft
  async function verkleinern(datei) {
    const bild = await createImageBitmap(datei);
    const f = Math.min(1, 1600 / Math.max(bild.width, bild.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bild.width * f);
    c.height = Math.round(bild.height * f);
    c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
    bild.close();
    return new Promise((ok, fehler) => c.toBlob((b) => b ? ok(b) : fehler(new Error('Bild')), 'image/jpeg', 0.85));
  }

  const vonOrt = (ort) => auftrag('readonly', (s) => s.index('ort').getAll(ort));
  async function hinzu(ort, datei) {
    const blob = await verkleinern(datei);
    await auftrag('readwrite', (s) => s.put({ id: Speicher.neueId(), ort, blob }));
  }
  const loeschen = (id) => auftrag('readwrite', (s) => s.delete(id));
  async function loeschenVonOrt(ort) {
    for (const f of await vonOrt(ort)) await loeschen(f.id);
  }

  // Für das Backup
  const alle = () => auftrag('readonly', (s) => s.getAll());
  // Schreibt alles in einem Vorgang: entweder vollständig oder gar nicht
  const importieren = (fotos, ersetzen) => auftrag('readwrite', (s) => {
    if (ersetzen) s.clear();
    fotos.forEach((f) => s.put(f));
  });

  return { vonOrt, hinzu, loeschen, loeschenVonOrt, alle, importieren };
})();
