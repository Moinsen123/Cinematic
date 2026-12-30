// Kleine Hülle um LocalStorage (Fehler wie voller oder gesperrter Speicher werden abgefangen)
window.Speicher = {
  neueId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
  lesen(schluessel, ersatz) {
    try {
      const roh = localStorage.getItem('cinematic.' + schluessel);
      return roh === null ? ersatz : JSON.parse(roh);
    } catch (e) { return ersatz; }
  },
  schreiben(schluessel, wert) {
    try { localStorage.setItem('cinematic.' + schluessel, JSON.stringify(wert)); return true; } catch (e) { return false; }
  }
};
