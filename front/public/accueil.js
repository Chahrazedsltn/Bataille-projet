// accueil.js : la page d'attente avant que la partie ne démarre.
// Le créateur clique "Lancer" ; tous les autres joueurs qui ont cette page
// ouverte sont redirigés automatiquement, sans avoir à rafraîchir eux-mêmes.
(function () {
  var $ = function (id) { return document.getElementById(id); };

  var toastTimer = null;
  function toast(message, genre) {
    var t = $("toast");
    t.textContent = message;
    t.className = "toast visible " + (genre || "neutre");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast " + (genre || "neutre"); }, 2400);
  }

  $("btn-lancer").addEventListener("click", function () {
    var b = $("btn-lancer");
    b.disabled = true;
    b.textContent = "Lancement…";
    fetch("/partie/demarrer", { method: "POST" })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function () { window.location.reload(); })
      .catch(function () {
        toast("Impossible de lancer — service indisponible", "ko");
        b.disabled = false;
        b.textContent = "🎬 Lancer le quiz";
      });
  });

  // Les joueurs qui attendent sont redirigés dès que quelqu'un d'autre lance
  // (verifie l'etat reel de la partie, pas juste si l'api repond).
  setInterval(function () {
    fetch("/partie/etat")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && d.active) window.location.reload(); })
      .catch(function () {});
  }, 3000);
})();
