// Gelände: Höhen aus den Mapterhorn-Kacheln (Terrarium-Kodierung) lesen
window.Gelaende = (function () {
  const UMFANG = 40075016.686;               // Erdumfang in Metern
  const kacheln = new Map();                 // "z/x/y" -> { breite, hoehen }
  const unterwegs = new Map();

  // Web-Mercator, normiert auf 0..1
  const mx = (lon) => (lon + 180) / 360;
  const my = (lat) => {
    const r = lat * Math.PI / 180;
    return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
  };
  const breite = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
  const laenge = (x) => x * 360 - 180;
  const meterJeEinheit = (lat) => UMFANG * Math.cos(lat * Math.PI / 180);

  const schluessel = (x, y, z) => {
    const n = 2 ** z;
    return z + '/' + (((Math.floor(x * n) % n) + n) % n) + '/' + Math.min(n - 1, Math.max(0, Math.floor(y * n)));
  };

  async function holen(k) {
    const antwort = await fetch('https://tiles.mapterhorn.com/' + k + '.webp');
    // Fehlende Kachel (offenes Meer): Meereshöhe
    if (antwort.status === 404 || antwort.status === 204) return { breite: 1, hoehen: new Float32Array(1) };
    if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
    const bild = await createImageBitmap(await antwort.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas');
    c.width = c.height = bild.width;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bild, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const hoehen = new Float32Array(c.width * c.height);
    for (let i = 0; i < hoehen.length; i++) hoehen[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
    return { breite: c.width, hoehen };
  }

  // Lädt alle genannten Kacheln, höchstens sechs gleichzeitig
  async function laden(liste) {
    const offen = liste.filter((k) => !kacheln.has(k));
    let naechste = 0;
    async function arbeiter() {
      while (naechste < offen.length) {
        const k = offen[naechste++];
        if (!unterwegs.has(k)) unterwegs.set(k, holen(k).then((v) => kacheln.set(k, v)).finally(() => unterwegs.delete(k)));
        await unterwegs.get(k);
      }
    }
    await Promise.all(Array.from({ length: 6 }, arbeiter));
  }

  // Höhe an einem Mercator-Punkt aus einer geladenen Kachel (bilinear); null, wenn nicht geladen
  function hoehe(x, y, z) {
    const k = kacheln.get(schluessel(x, y, z));
    if (!k) return null;
    const b = k.breite, h = k.hoehen;
    if (b === 1) return h[0];
    const n = 2 ** z;
    const px = Math.min(b - 1, Math.max(0, (x * n - Math.floor(x * n)) * b - 0.5));
    const py = Math.min(b - 1, Math.max(0, (y * n - Math.floor(y * n)) * b - 0.5));
    const x0 = Math.floor(px), y0 = Math.floor(py), x1 = Math.min(b - 1, x0 + 1), y1 = Math.min(b - 1, y0 + 1);
    const fx = px - x0, fy = py - y0;
    return (h[y0 * b + x0] * (1 - fx) + h[y0 * b + x1] * fx) * (1 - fy) +
      (h[y1 * b + x0] * (1 - fx) + h[y1 * b + x1] * fx) * fy;
  }

  // Manche Datenschutz-Einstellungen verfälschen Canvas-Pixel, dann wären die Höhen falsch
  function canvasOk() {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = 'rgb(131,77,200)';
    x.fillRect(0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] !== 131 || d[i + 1] !== 77 || d[i + 2] !== 200) return false;
    return true;
  }

  return { mx, my, breite, laenge, meterJeEinheit, schluessel, laden, hoehe, canvasOk };
})();
