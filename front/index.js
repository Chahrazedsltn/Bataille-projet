import express from "express";
import { demarrerLePouls } from "../shared/pouls.js";
import { metricsRoute } from "../shared/metrics.js";

const app = express();
app.use(express.json());

const API_URL = process.env.API_URL || "http://api:3000";
const ANNEXE_URL = process.env.ANNEXE_URL || "http://annexe:3000";

// --- Relais du vote : le navigateur ne peut pas joindre api:3000 (nom interne
// Docker), il poste donc sur le front, qui transmet a l'api sur le reseau
// interne. Si l'api est tombee : 503 propre, le front ne tombe pas avec.
app.post("/votes", async (req, res) => {
  try {
    const r = await fetch(`${API_URL}/votes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(2000),
    });
    res.status(r.status).json(await r.json());
  } catch {
    res.status(503).json({ indisponible: true });
  }
});

// --- Route /sante : le front reste sain meme si l'api tombe ---
app.get("/sante", (req, res) => {
  res.json({ status: "ok" });
});

// --- Route /travail ---
app.get("/travail", (req, res) => {
  res.json({ status: "ok" });
});

// --- Page principale avec degradation gracieuse ---
app.get("/", async (req, res) => {
  let question = null;
  let classement = null;
  let apiDisponible = true;

  try {
    const qRes = await fetch(`${API_URL}/questions/active`);
    if (qRes.ok) question = await qRes.json();
  } catch {
    apiDisponible = false;
  }

  try {
    const cRes = await fetch(`${ANNEXE_URL}/classement`);
    if (cRes.ok) classement = await cRes.json();
  } catch {
    // annexe indisponible, pas grave
  }

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Quiz en Direct</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; min-height: 100vh; padding: 2rem; }
    .container { max-width: 800px; margin: 0 auto; }
    h1 { text-align: center; font-size: 2rem; margin-bottom: 2rem; color: #38bdf8; }
    .card { background: #1e293b; border-radius: 12px; padding: 1.5rem; margin-bottom: 1.5rem; border: 1px solid #334155; }
    .card h2 { color: #38bdf8; margin-bottom: 1rem; }
    .warning { background: #7c2d12; border-color: #ea580c; color: #fed7aa; text-align: center; font-weight: 600; }
    .choix { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: 1rem; }
    .choix button { padding: 1rem; border-radius: 8px; border: 2px solid #475569; background: #334155; color: #e2e8f0;
      font-size: 1rem; cursor: pointer; transition: all 0.2s; }
    .choix button:hover { border-color: #38bdf8; background: #1e3a5f; }
    .classement { list-style: none; }
    .classement li { display: flex; justify-content: space-between; padding: 0.5rem 0; border-bottom: 1px solid #334155; }
    .classement li .rang { color: #38bdf8; font-weight: 700; min-width: 2rem; }
    .classement li .score { color: #22c55e; font-weight: 600; }
    #pseudo-form { display: flex; gap: 0.5rem; margin-bottom: 1.5rem; }
    #pseudo-form input { flex: 1; padding: 0.75rem; border-radius: 8px; border: 1px solid #475569; background: #334155; color: #e2e8f0; font-size: 1rem; }
    #pseudo-form button { padding: 0.75rem 1.5rem; border-radius: 8px; border: none; background: #38bdf8; color: #0f172a; font-weight: 700; cursor: pointer; }
    .version { text-align: center; margin-top: 2rem; color: #64748b; font-size: 0.8rem; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Quiz en Direct</h1>

    ${!apiDisponible ? '<div class="card warning">Donnees indisponibles — l\'API ne repond pas</div>' : ''}

    <div id="pseudo-form">
      <input type="text" id="pseudo" placeholder="Ton pseudo..." />
      <button onclick="savePseudo()">OK</button>
    </div>

    ${question ? `
    <div class="card">
      <h2>Question #${question.id}</h2>
      <p style="font-size:1.2rem; margin-bottom:0.5rem;">${question.texte}</p>
      <div class="choix">
        ${question.choix.map(c => `<button onclick="voter(${question.id}, '${c}')">${c}</button>`).join("")}
      </div>
    </div>
    ` : (apiDisponible ? '<div class="card"><p>Aucune question active pour le moment.</p></div>' : '')}

    <div class="card">
      <h2>Classement</h2>
      ${classement && classement.length > 0 ? `
        <ul class="classement">
          ${classement.map(j => `<li><span class="rang">#${j.rang}</span><span>${j.pseudo}</span><span class="score">${j.score} pts (${j.taux}%)</span></li>`).join("")}
        </ul>
      ` : '<p>Aucun vote pour le moment.</p>'}
    </div>

    <div class="version">Version : ${process.env.VERSION || "dev"}</div>
  </div>

  <script>
    function savePseudo() {
      const p = document.getElementById('pseudo').value.trim();
      if (p) localStorage.setItem('pseudo', p);
    }
    async function voter(questionId, reponse) {
      const pseudo = localStorage.getItem('pseudo') || document.getElementById('pseudo').value.trim();
      if (!pseudo) { alert('Entre ton pseudo d\\'abord !'); return; }
      try {
        // URL relative : le navigateur d'un joueur ne connait pas 'api:3000'
        // (nom interne Docker) — c'est le front qui relaie (route POST /votes).
        const res = await fetch('/votes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question_id: questionId, pseudo, reponse })
        });
        const data = await res.json();
        alert(data.correct ? 'Bonne reponse !' : 'Mauvaise reponse...');
        location.reload();
      } catch(e) { alert('Erreur : API indisponible'); }
    }
  </script>
</body>
</html>`;
  res.send(html);
});

// --- Metriques Prometheus ---
metricsRoute(app);

// --- Demarrage ---
const PORT = parseInt(process.env.PORT || "3000");
app.listen(PORT, () => {
  console.log(`[front] Quiz Front sur le port ${PORT}`);
  demarrerLePouls();
});
