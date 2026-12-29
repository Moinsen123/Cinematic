// Kleine Hülle um LocalStorage (Fehler wie voller oder gesperrter Speicher werden abgefangen)
window.Speicher = {
  lesen(schluessel, ersatz) {
    try {
      const roh = localStorage.getItem('cinematic.' + schluessel);
      return roh === null ? ersatz : JSON.parse(roh);
    } catch (e) { return ersatz; }
  },
  schreiben(schluessel, wert) {
    try { localStorage.setItem('cinematic.' + schluessel, JSON.stringify(wert)); } catch (e) { /* ohne Speicherung weiter */ }
  }
};
