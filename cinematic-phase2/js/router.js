// Einfacher Router: wechselt die Bereiche über den Adress-Anker (#wetter usw.)
window.Router = (function () {
  const seiten = {};
  let standard = '';
  function registrieren(id, seite) {
    seiten[id] = seite;
    if (!standard) standard = id;
  }
  function anzeigen() {
    const wunsch = location.hash.slice(1);
    const id = seiten[wunsch] ? wunsch : standard;
    const seite = seiten[id];
    const inhalt = document.getElementById('inhalt');
    document.getElementById('titel').textContent = seite.titel;
    document.getElementById('untertitel').textContent = seite.untertitel;
    document.title = seite.titel + ' · CINEMATIC';
    inhalt.innerHTML = seite.html();
    document.querySelectorAll('[data-ziel]').forEach(function (a) {
      if (a.dataset.ziel === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (seite.nach) seite.nach(inhalt);
    window.scrollTo(0, 0);
  }
  function starten() {
    window.addEventListener('hashchange', anzeigen);
    anzeigen();
  }
  return { registrieren, starten };
})();
