import express from "express";
import { demarrerLePouls } from "../shared/pouls.js";
import { metricsRoute, coupsEncaisses, dureeTravail, dependanceEtat } from "../shared/metrics.js";

const app = express();
app.use(express.json());

const API_URL = process.env.API_URL || "http://api:3000";

// --- Helper : appeler l'api interne ---
async function appelerApi(chemin) {
  const reponse = await fetch(`${API_URL}${chemin}`);
  if (!reponse.ok) throw new Error(`API a repondu ${reponse.status}`);
  return reponse.json();
}

// --- Route /sante ---
app.get("/sante", async (req, res) => {
  try {
    // L'annexe depend de l'api : on verifie qu'elle repond
    await fetch(`${API_URL}/sante`);
    res.json({ status: "ok" });
  } catch (err) {
    res.status(503).json({ status: "ko", error: err.message });
  }
});

// --- Route /travail : vrai travail (appeler l'api, agreger, trier) ---
app.get("/travail", async (req, res) => {
  const fin = dureeTravail.startTimer({ service: "annexe" });
  coupsEncaisses.inc({ service: "annexe" });
  try {
    const data = await appelerApi("/classement/raw");
    // Travail reel : trier, calculer les taux, classer
    const classement = data
      .map((j) => ({
        pseudo: j.pseudo,
        score: parseInt(j.score),
        taux: j.total_reponses > 0
          ? Math.round((parseInt(j.bonnes_reponses) / parseInt(j.total_reponses)) * 100)
          : 0,
      }))
      .sort((a, b) => b.score - a.score || b.taux - a.taux);
    dependanceEtat.set({ service: "annexe", dependance: "api" }, 1);
    fin();
    res.json({ status: "ok", joueurs: classement.length });
  } catch (err) {
    dependanceEtat.set({ service: "annexe", dependance: "api" }, 0);
    fin();
    res.status(503).json({ status: "ko", error: err.message });
  }
});

// --- GET /classement : le leaderboard agrege ---
app.get("/classement", async (req, res) => {
  try {
    const data = await appelerApi("/classement/raw");
    // Trier par score decroissant
    const trie = data.sort((a, b) => b.score - a.score);
    // Ajouter le rang
    const classement = trie.map((joueur, i) => ({
      rang: i + 1,
      pseudo: joueur.pseudo,
      score: joueur.score,
      bonnes_reponses: joueur.bonnes_reponses,
      total_reponses: joueur.total_reponses,
      taux: joueur.total_reponses > 0
        ? Math.round((joueur.bonnes_reponses / joueur.total_reponses) * 100)
        : 0,
    }));
    res.json(classement);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- GET /stats : statistiques globales ---
app.get("/stats", async (req, res) => {
  try {
    const data = await appelerApi("/classement/raw");
    const totalJoueurs = data.length;
    const totalReponses = data.reduce((s, j) => s + j.total_reponses, 0);
    const totalBonnes = data.reduce((s, j) => s + j.bonnes_reponses, 0);
    res.json({
      joueurs: totalJoueurs,
      reponses: totalReponses,
      bonnes_reponses: totalBonnes,
      taux_global: totalReponses > 0
        ? Math.round((totalBonnes / totalReponses) * 100)
        : 0,
    });
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- POST /pavillon : relaye vers l'api ---
app.post("/pavillon", async (req, res) => {
  try {
    const reponse = await fetch(`${API_URL}/pavillon`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
    });
    const data = await reponse.json();
    res.status(reponse.status).json(data);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- Metriques Prometheus ---
metricsRoute(app);

// --- Demarrage ---
const PORT = parseInt(process.env.PORT || "3000");
app.listen(PORT, () => {
  console.log(`[annexe] Service annexe sur le port ${PORT}`);
  demarrerLePouls();
});
