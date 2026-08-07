// front : la page du quiz, que la classe ouvre depuis son téléphone.
// Design recréé d'après "Quizzer" (Andika Fitra / Korsa, Dribbble) : dégradé
// violet, cartes blanches très arrondies, accents orange, état "correct" en
// menthe, réponses en liste lettrée A/B/C/D, classement en rubans médaille.
//
// Rendu en EJS (views/index.ejs) : le HTML vit dans son propre fichier, plus
// facile à lire et à déboguer qu'un gros template littéral JS. CSS et JS client
// sont dans public/ (fichiers statiques, servis par express.static) — la police
// Quicksand y est embarquée en base64, donc la page ne dépend de rien d'externe
// pour s'afficher, cohérent avec le thème "panne réseau" du projet.
import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demarrerLePouls } from "../shared/pouls.js";
import { metricsRoute } from "../shared/metrics.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json());
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

const API_URL = process.env.API_URL || "http://api:3000";
const ANNEXE_URL = process.env.ANNEXE_URL || "http://annexe:3000";
const VERSION = process.env.VERSION || "dev";

// Échappe tout ce qui vient des joueurs ou de l'api avant de l'insérer dans le
// HTML rendu côté serveur : un pseudo "<script>…" ne doit jamais s'exécuter
// sur l'écran projeté devant la classe.
function echap(valeur) {
  return String(valeur)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Relais générique vers un service interne : le navigateur d'un joueur ne peut
// pas résoudre api:3000 / annexe:3000 (noms internes Docker). null = 503 propre
// côté appelant — le front ne tombe jamais parce qu'une dépendance est tombée.
async function relayer(base, chemin, options = {}) {
  try {
    const r = await fetch(`${base}${chemin}`, { ...options, signal: AbortSignal.timeout(2000) });
    return { code: r.status, corps: await r.json() };
  } catch {
    return null;
  }
}

app.post("/votes", async (req, res) => {
  const r = await relayer(API_URL, "/votes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req.body),
  });
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});

// Le createur lance/arrete/reprend la partie : simple interrupteur cote api,
// pas de sessions ni de comptes.
app.post("/partie/demarrer", async (req, res) => {
  const r = await relayer(API_URL, "/partie/demarrer", { method: "POST" });
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});
app.post("/partie/arreter", async (req, res) => {
  const r = await relayer(API_URL, "/partie/arreter", { method: "POST" });
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});
app.post("/partie/reprendre", async (req, res) => {
  const r = await relayer(API_URL, "/partie/reprendre", { method: "POST" });
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});
app.get("/partie/etat", async (req, res) => {
  const r = await relayer(API_URL, "/partie/etat");
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});

app.get("/question", async (req, res) => {
  const r = await relayer(API_URL, "/questions/active");
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});

app.get("/classement", async (req, res) => {
  const r = await relayer(ANNEXE_URL, "/classement");
  if (!r) return res.status(503).json({ indisponible: true });
  res.status(r.code).json(r.corps);
});

// --- Route /sante : le front reste sain meme si l'api tombe ---
app.get("/sante", (req, res) => {
  res.json({ status: "ok" });
});

// --- Route /travail : un coup encaissé = un vrai calcul de quelques ms ---
app.get("/travail", (req, res) => {
  let empreinte = crypto.randomBytes(64);
  for (let i = 0; i < 400; i++) {
    empreinte = crypto.createHash("sha256").update(empreinte).digest();
  }
  res.json({ status: "ok", preuve: empreinte.toString("hex").slice(0, 8) });
});

// Un avatar simple : la première lettre du pseudo, sur le fond gris neutre
// défini par .avatar dans style.css (monochrome, cohérent avec le reste).
function avatarSvg(pseudo, taille) {
  const lettre = (pseudo || "?").trim().charAt(0).toUpperCase() || "?";
  return `<span class="avatar" style="width:${taille}px;height:${taille}px">${echap(lettre)}</span>`;
}

function htmlQuestion(question) {
  if (!question) return "";
  const lettres = ["A", "B", "C", "D", "E", "F"];
  const lignes = question.choix
    .map(
      (c, i) =>
        `<button class="reponse" data-reponse="${echap(c)}">` +
        `<span class="lettre">${lettres[i] || "•"}</span>` +
        `<span class="libelle">${echap(c)}</span>` +
        `<span class="coche" aria-hidden="true"></span></button>`
    )
    .join("");
  return (
    `<p class="etiquette">Question #${echap(question.id)}</p>` +
    `<div class="panneau-question"><p class="texte-question">${echap(question.texte)}</p></div>` +
    `<div class="barre-actualisation"><span class="libelle-barre">Actualisation</span>` +
    `<span class="piste"><span class="jauge-actu" id="jauge-actu"></span></span></div>` +
    `<div class="liste-reponses" id="liste-reponses">${lignes}</div>`
  );
}

function htmlClassementLigne(l, i) {
  const medailles = ["🥇", "🥈", "🥉"];
  const classePodium = i < 3 ? " podium podium-" + (i + 1) : "";
  return (
    `<li class="rang${classePodium}">` +
    `<span class="place">${medailles[i] || "#" + (l.rang ?? i + 1)}</span>` +
    avatarSvg(l.pseudo, 34) +
    `<span class="nom-joueur">${echap(l.pseudo)}</span>` +
    `<span class="score">${echap(l.score)} pts</span></li>`
  );
}
function htmlClassement(classement) {
  if (!classement || classement.length === 0) {
    return '<p class="vide">Personne n\'a encore marqué — sois le premier.</p>';
  }
  return `<ul class="classement">${classement.map(htmlClassementLigne).join("")}</ul>`;
}

app.get("/", async (req, res) => {
  // La partie n'a pas encore démarré (état par défaut au boot du service) :
  // page d'accueil, le quiz n'est pas encore accessible.
  const etatPartie = await relayer(API_URL, "/partie/etat");
  const partieDemarree = etatPartie && etatPartie.code === 200 && etatPartie.corps.active;

  if (!partieDemarree) {
    return res.render("accueil", {
      version: VERSION,
      apiDisponible: etatPartie !== null,
    });
  }

  let question = null;
  let classement = null;
  let apiDisponible = true;

  const q = await relayer(API_URL, "/questions/active");
  if (q && q.code === 200) question = q.corps;
  else if (!q) apiDisponible = false;

  const c = await relayer(ANNEXE_URL, "/classement");
  if (c && c.code === 200) classement = c.corps;

  res.render("index", {
    question,
    classement,
    apiDisponible,
    version: VERSION,
    avatarSvg,
    htmlQuestion,
    htmlClassement,
  });
});

// --- Metriques Prometheus ---
metricsRoute(app);

// --- Demarrage ---
const PORT = parseInt(process.env.PORT || "3000");
app.listen(PORT, () => {
  console.log(`[front] Quiz Front sur le port ${PORT}`);
  demarrerLePouls();
});
