// app.js : logique cote navigateur du quiz — rendu, vote, rafraichissement.
// Charge apres le bootstrap inline (voir views/index.ejs) qui pose window.ETAT_INITIAL.

  // etat initial injecte par le template EJS (voir views/index.ejs), pas de fetch au chargement
  var etat = window.ETAT_INITIAL || { question: null, classement: null, apiDisponible: true, version: "dev" };
  // alignee sur ROTATION_QUESTION_MS cote api (15s par defaut) : la jauge
  // "Actualisation" doit se remplir une fois pile au moment ou la question change,
  // pas boucler 5x avant que quoi que ce soit ne bouge.
  var REFRESH_MS = 15000;
  var $ = function (id) { return document.getElementById(id); };

  // Avatar monochrome : juste la premiere lettre, sur le fond gris de .avatar
  // (defini dans style.css) — coherent avec le reste, plus de degrade colore.
  function avatarEl(pseudo, taille) {
    var span = document.createElement("span");
    span.className = "avatar";
    span.style.width = taille + "px"; span.style.height = taille + "px";
    span.textContent = (pseudo || "?").trim().charAt(0).toUpperCase() || "?";
    return span;
  }

  // ------- pseudo -------
  function scorePersonnel(pseudo) {
    if (!etat.classement) return 0;
    for (var i = 0; i < etat.classement.length; i++) {
      if (etat.classement[i].pseudo === pseudo) return Number(etat.classement[i].score) || 0;
    }
    return 0;
  }
  function majEntete() {
    var p = localStorage.getItem("pseudo") || "";
    var av = document.querySelector(".entete .avatar");
    if (av) av.replaceWith(avatarEl(p, 42));
    $("nom-affiche").textContent = p || "Invité";
    $("pts-affiches").textContent = scorePersonnel(p);
    $("bloc-pseudo").style.display = p ? "none" : "flex";
    $("salut-pseudo").style.display = p ? "flex" : "none";
    if (p) $("salut-nom").textContent = p;
  }
  $("btn-pseudo").addEventListener("click", function () {
    var p = $("champ-pseudo").value.trim().slice(0, 20);
    if (!p) { toast("Entre un pseudo d'abord !", "neutre"); return; }
    localStorage.setItem("pseudo", p);
    majEntete();
  });
  $("champ-pseudo").addEventListener("keydown", function (e) { if (e.key === "Enter") $("btn-pseudo").click(); });
  $("btn-changer").addEventListener("click", function () {
    localStorage.removeItem("pseudo"); majEntete(); $("champ-pseudo").focus();
  });

  // ------- toast -------
  var toastTimer = null;
  function toast(message, genre) {
    var t = $("toast");
    t.textContent = message;
    t.className = "toast visible " + (genre || "neutre");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast " + (genre || "neutre"); }, 2400);
  }

  // ------- rendu question -------
  var LETTRES = ["A","B","C","D","E","F"];
  function rendreQuestion() {
    var zone = $("section-question");
    zone.innerHTML = "";
    if (!etat.question) {
      var p = document.createElement("p");
      p.className = "vide";
      p.textContent = etat.apiDisponible ? "Aucune question active pour le moment — elle arrive." : "La question reviendra dès que l'API répond.";
      zone.appendChild(p);
      return;
    }
    var eyebrow = document.createElement("p");
    eyebrow.className = "etiquette";
    eyebrow.textContent = "Question #" + etat.question.id;

    var panneau = document.createElement("div");
    panneau.className = "panneau-question";
    var texte = document.createElement("p");
    texte.className = "texte-question";
    texte.textContent = etat.question.texte;
    panneau.appendChild(texte);

    var barre = document.createElement("div");
    barre.className = "barre-actualisation";
    var lib = document.createElement("span"); lib.className = "libelle-barre"; lib.textContent = "Actualisation";
    var piste = document.createElement("span"); piste.className = "piste";
    var jauge = document.createElement("span"); jauge.className = "jauge-actu"; jauge.id = "jauge-actu";
    piste.appendChild(jauge); barre.appendChild(lib); barre.appendChild(piste);

    var liste = document.createElement("div");
    liste.className = "liste-reponses"; liste.id = "liste-reponses";
    etat.question.choix.forEach(function (c, i) {
      var b = document.createElement("button");
      b.className = "reponse"; b.dataset.reponse = c;
      var l = document.createElement("span"); l.className = "lettre"; l.textContent = LETTRES[i] || "•";
      var lib2 = document.createElement("span"); lib2.className = "libelle"; lib2.textContent = c;
      var coche = document.createElement("span"); coche.className = "coche";
      b.appendChild(l); b.appendChild(lib2); b.appendChild(coche);
      liste.appendChild(b);
    });

    zone.appendChild(eyebrow); zone.appendChild(panneau); zone.appendChild(barre); zone.appendChild(liste);
    demarrerJaugeActualisation();
  }

  function rendreClassement() {
    var zone = $("classement-contenu");
    zone.innerHTML = "";
    var rangs = etat.classement || [];
    if (rangs.length === 0) {
      var p = document.createElement("p");
      p.className = "vide"; p.textContent = "Personne n'a encore marqué — sois le premier.";
      zone.appendChild(p);
      return;
    }
    var medailles = ["🥇","🥈","🥉"];
    var ul = document.createElement("ul"); ul.className = "classement";
    rangs.forEach(function (l, i) {
      var li = document.createElement("li");
      li.className = "rang" + (i < 3 ? " podium podium-" + (i + 1) : "");
      var place = document.createElement("span"); place.className = "place";
      place.textContent = medailles[i] || ("#" + (l.rang || i + 1));
      var nom = document.createElement("span"); nom.className = "nom-joueur"; nom.textContent = l.pseudo;
      var score = document.createElement("span"); score.className = "score"; score.textContent = l.score + " pts";
      li.appendChild(place); li.appendChild(avatarEl(l.pseudo, 34)); li.appendChild(nom); li.appendChild(score);
      ul.appendChild(li);
    });
    zone.appendChild(ul);
  }

  // ------- jauge d'actualisation (transition CSS native, pas de setInterval
  // JS qui pourrait dériver ou s'empiler si rendreQuestion() est rappelé vite) -------
  function demarrerJaugeActualisation() {
    var j = $("jauge-actu");
    if (!j) return;
    j.style.transition = "none";
    j.style.width = "0%";
    void j.offsetWidth; // force le navigateur à figer le 0% avant la transition
    j.style.transition = "width " + REFRESH_MS + "ms linear";
    j.style.width = "100%";
  }
  // fige la jauge exactement où elle en est (pas de retour à 0%, qui donnerait
  // l'impression que tout recommence depuis le début en arrêtant la partie).
  // Garde aussi le temps restant, pour que la reprise continue au lieu de relancer un cycle complet.
  var jaugeRestantMs = null;
  function figerJaugeActualisation() {
    var j = $("jauge-actu");
    if (!j || !j.parentElement) return;
    var largeurPiste = j.parentElement.getBoundingClientRect().width;
    var pourcentage = largeurPiste > 0 ? (j.getBoundingClientRect().width / largeurPiste) * 100 : 0;
    j.style.transition = "none";
    j.style.width = pourcentage + "%";
    jaugeRestantMs = Math.max(300, REFRESH_MS * (1 - pourcentage / 100));
  }
  // reprend la jauge là où elle a été figée, jusqu'à 100%, sur le temps restant
  function reprendreJaugeActualisation() {
    var j = $("jauge-actu");
    var restant = jaugeRestantMs != null ? jaugeRestantMs : REFRESH_MS;
    jaugeRestantMs = null;
    if (j) {
      void j.offsetWidth;
      j.style.transition = "width " + restant + "ms linear";
      j.style.width = "100%";
    }
    return restant;
  }

  // ------- vote -------
  document.addEventListener("click", function (e) {
    var bouton = e.target.closest("button.reponse");
    if (!bouton || !etat.question || bouton.disabled) return;
    var pseudo = localStorage.getItem("pseudo");
    if (!pseudo) { toast("Choisis un pseudo d'abord 👆", "neutre"); $("champ-pseudo").focus(); return; }
    var boutons = document.querySelectorAll("button.reponse");
    boutons.forEach(function (b) { b.disabled = true; if (b !== bouton) b.classList.add("estompee"); });

    fetch("/votes", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question_id: etat.question.id, pseudo: pseudo, reponse: bouton.dataset.reponse })
    })
      .then(function (r) {
        if (r.status === 423) { toast("La partie est arrêtée", "neutre"); throw new Error("arretee"); }
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(function (d) {
        bouton.classList.remove("estompee");
        bouton.classList.add(d.correct ? "correcte" : "ratee");
        toast(d.correct ? "✔ Bonne réponse, +10 pts !" : "✘ Raté… la prochaine est pour toi", d.correct ? "ok" : "ko");
        setTimeout(rafraichir, 900);
      })
      .catch(function (e) {
        if (!e || e.message !== "arretee") toast("Vote non enregistré — service indisponible", "ko");
        boutons.forEach(function (b) { b.disabled = false; b.classList.remove("estompee"); });
      });
  });

  // ------- bouton "Arrêter la partie" (le créateur seulement, aucune
  // vérification d'identité — c'est un interrupteur local, pas un compte) -------
  var partieActive = true;
  var minuteurActualisation = null;
  var minuteurReprise = null;
  function armerActualisation() {
    clearInterval(minuteurActualisation);
    clearTimeout(minuteurReprise);
    minuteurActualisation = setInterval(rafraichir, REFRESH_MS);
  }
  $("btn-arreter").addEventListener("click", function () {
    var route = partieActive ? "/partie/arreter" : "/partie/reprendre";
    fetch(route, { method: "POST" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        partieActive = !!d.active;
        var b = $("btn-arreter");
        b.textContent = partieActive ? "⏹ Arrêter la partie" : "▶ Reprendre la partie";
        b.classList.toggle("reprendre", !partieActive);
        toast(partieActive ? "Partie reprise" : "Partie arrêtée", partieActive ? "ok" : "neutre");
        if (partieActive) {
          // continue la jauge depuis où elle a ete figee, jusqu'a 100%, puis
          // seulement ensuite reprend le rythme normal REFRESH_MS
          clearInterval(minuteurActualisation);
          var restant = reprendreJaugeActualisation();
          minuteurReprise = setTimeout(function () { rafraichir(); armerActualisation(); }, restant);
        } else {
          clearInterval(minuteurActualisation);
          clearTimeout(minuteurReprise);
          figerJaugeActualisation();
        }
      })
      .catch(function () { toast("Action impossible — service indisponible", "ko"); });
  });

  // ------- rafraîchissement en place -------
  function rafraichir() {
    fetch("/question").then(function (r) {
      if (r.status === 503) { etat.apiDisponible = false; etat.question = null; }
      else if (r.ok) return r.json().then(function (q) { etat.apiDisponible = true; etat.question = q; });
      else { etat.apiDisponible = true; etat.question = null; }
    }).catch(function () { etat.apiDisponible = false; etat.question = null; })
      .then(function () {
        $("alerte-api").className = "alerte" + (etat.apiDisponible ? "" : " visible");
        rendreQuestion();
        majEntete();
      });
    fetch("/classement").then(function (r) { if (r.ok) return r.json(); })
      .then(function (c) { if (c) { etat.classement = c; rendreClassement(); majEntete(); } })
      .catch(function () {});
  }

  majEntete();
  demarrerJaugeActualisation();
  armerActualisation();
