import express from "express";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { demarrerLePouls } from "../shared/pouls.js";
import { metricsRoute, coupsEncaisses, dureeTravail, dependanceEtat } from "../shared/metrics.js";

const app = express();
app.use(express.json());

// --- Connexion base ---
const pool = new pg.Pool({
  host: process.env.DB_HOST || "db",
  port: parseInt(process.env.DB_PORT || "5432"),
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "quiz",
});

// --- Init schema au demarrage ---
async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS questions (
        id SERIAL PRIMARY KEY,
        texte TEXT NOT NULL,
        reponse_correcte TEXT NOT NULL,
        choix TEXT[] NOT NULL DEFAULT '{}',
        active BOOLEAN DEFAULT false
      );
      CREATE TABLE IF NOT EXISTS votes (
        id SERIAL PRIMARY KEY,
        question_id INTEGER REFERENCES questions(id),
        pseudo TEXT NOT NULL,
        reponse TEXT NOT NULL,
        correct BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    // Inserer des questions par defaut si la table est vide
    const { rows } = await client.query("SELECT COUNT(*) FROM questions");
    if (parseInt(rows[0].count) === 0) {
      await client.query(`
        INSERT INTO questions (texte, reponse_correcte, choix, active) VALUES
        ('Quel port HTTP par defaut ?', '80', ARRAY['22','80','443','3000'], true),
        ('Quel est le format d''image Docker le plus leger ?', 'Alpine', ARRAY['Ubuntu','Debian','Alpine','CentOS'], false),
        ('Que verifie un healthcheck ?', 'La sante du service', ARRAY['Le CPU','La RAM','La sante du service','Le disque'], false),
        ('Quel outil collecte les metriques ?', 'Prometheus', ARRAY['Grafana','Prometheus','Nginx','Redis'], false),
        ('Combien de replicas par defaut dans un Deployment K8s ?', '1', ARRAY['0','1','3','5'], false),
        ('Quelle commande liste les conteneurs actifs ?', 'docker ps', ARRAY['docker ls','docker ps','docker list','docker show'], false),
        ('Quel fichier decrit une image Docker ?', 'Dockerfile', ARRAY['docker.yml','Dockerfile','image.conf','build.json'], false),
        ('Quel objet Kubernetes expose une adresse stable ?', 'Service', ARRAY['Pod','Ingress','Service','ConfigMap'], false),
        ('Que fait un Secret Kubernetes ?', 'Stocke des donnees sensibles', ARRAY['Cree un volume','Stocke des donnees sensibles','Lance un pod','Route le trafic'], false),
        ('Quelle commande revient a la version precedente ?', 'kubectl rollout undo', ARRAY['kubectl delete','kubectl rollout undo','kubectl scale','kubectl restart'], false),
        ('Quel composant route le trafic entrant HTTP dans K3s ?', 'Traefik', ARRAY['etcd','Traefik','kubelet','kube-proxy'], false),
        ('Que signifie CI/CD ?', 'Integration et livraison continues', ARRAY['Code Interne','Integration et livraison continues','Conteneur Isole','Cluster Distribue'], false),
        ('Quel statut de pod indique une image introuvable ?', 'ImagePullBackOff', ARRAY['Pending','Running','ImagePullBackOff','Completed'], false),
        ('Quelle commande suit les logs d''un pod en direct ?', 'kubectl logs -f', ARRAY['kubectl logs -f','kubectl watch','kubectl tail','kubectl status'], false),
        ('Quel format de fichier decrit un manifeste Kubernetes ?', 'YAML', ARRAY['JSON','XML','YAML','TOML'], false)
      `);
    }
  } finally {
    client.release();
  }
}

// --- Route /sante : repond 200 seulement si la base repond ---
app.get("/sante", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (err) {
    res.status(503).json({ status: "ko", error: err.message });
  }
});

// --- Route /travail : vrai travail en base (lire, calculer, ecrire) ---
app.get("/travail", async (req, res) => {
  const fin = dureeTravail.startTimer({ service: "api" });
  coupsEncaisses.inc({ service: "api" });
  const client = await pool.connect();
  try {
    // 1. Lire : compter les votes de la derniere question
    const { rows: questions } = await client.query(
      "SELECT id FROM questions ORDER BY id DESC LIMIT 1"
    );
    if (questions.length === 0) {
      await client.query("SELECT pg_sleep(0.002)");
      return res.json({ status: "ok", travail: "aucune question" });
    }
    const qId = questions[0].id;

    // 2. Calculer : agreger les stats de cette question
    const { rows: stats } = await client.query(
      `SELECT COUNT(*) as total,
              COUNT(*) FILTER (WHERE correct) as bonnes
       FROM votes WHERE question_id = $1`,
      [qId]
    );

    // 3. Ecrire : log du travail dans une table dediee
    await client.query(`
      CREATE TABLE IF NOT EXISTS travail_log (
        id SERIAL PRIMARY KEY,
        question_id INTEGER,
        total_votes INTEGER,
        bonnes_reponses INTEGER,
        fait_a TIMESTAMP DEFAULT NOW()
      )
    `);
    await client.query(
      "INSERT INTO travail_log (question_id, total_votes, bonnes_reponses) VALUES ($1, $2, $3)",
      [qId, parseInt(stats[0].total), parseInt(stats[0].bonnes)]
    );

    dependanceEtat.set({ service: "api", dependance: "db" }, 1);
    fin();
    res.json({ status: "ok", question: qId, total: stats[0].total, bonnes: stats[0].bonnes });
  } catch (err) {
    dependanceEtat.set({ service: "api", dependance: "db" }, 0);
    fin();
    res.status(503).json({ status: "ko", error: err.message });
  } finally {
    client.release();
  }
});

// --- GET /questions/active : la question en cours ---
app.get("/questions/active", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, texte, choix FROM questions WHERE active = true LIMIT 1"
    );
    if (rows.length === 0) return res.status(404).json({ error: "Aucune question active" });
    res.json(rows[0]);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- POST /questions/:id/next : passer a la question suivante ---
app.post("/questions/:id/next", async (req, res) => {
  const currentId = parseInt(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("UPDATE questions SET active = false WHERE id = $1", [currentId]);
    const { rows } = await client.query(
      "SELECT id FROM questions WHERE id > $1 ORDER BY id LIMIT 1",
      [currentId]
    );
    if (rows.length > 0) {
      await client.query("UPDATE questions SET active = true WHERE id = $1", [rows[0].id]);
      res.json({ next: rows[0].id });
    } else {
      res.json({ next: null, message: "Quiz termine" });
    }
  } catch (err) {
    res.status(503).json({ error: err.message });
  } finally {
    client.release();
  }
});

// --- POST /votes : recevoir une reponse ---
app.post("/votes", async (req, res) => {
  if (!partieActive) {
    return res.status(423).json({ error: "La partie est arretee", active: false });
  }
  const { question_id, pseudo, reponse } = req.body;
  if (!question_id || !pseudo || !reponse) {
    return res.status(400).json({ error: "question_id, pseudo et reponse sont requis" });
  }
  try {
    // Verifier la bonne reponse
    const q = await pool.query("SELECT reponse_correcte FROM questions WHERE id = $1", [question_id]);
    if (q.rows.length === 0) return res.status(404).json({ error: "Question introuvable" });

    const correct = q.rows[0].reponse_correcte === reponse;
    await pool.query(
      "INSERT INTO votes (question_id, pseudo, reponse, correct) VALUES ($1, $2, $3, $4)",
      [question_id, pseudo, reponse, correct]
    );
    // Un vote fait avancer directement a la question suivante — pas besoin
    // d'attendre le tick de rotation automatique (qui reste le filet de securite
    // si personne ne repond).
    await passerALaSuivante();
    res.status(201).json({ correct });
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- GET /votes/:questionId : resultats d'une question ---
app.get("/votes/:questionId", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT reponse, COUNT(*) as total,
       BOOL_OR(correct) as est_correcte
       FROM votes WHERE question_id = $1
       GROUP BY reponse, correct ORDER BY total DESC`,
      [req.params.questionId]
    );
    res.json(rows);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- GET /classement/raw : donnees brutes pour l'annexe ---
app.get("/classement/raw", async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT pseudo,
        COUNT(*) as total_reponses,
        COUNT(*) FILTER (WHERE correct) as bonnes_reponses,
        COUNT(*) FILTER (WHERE correct) * 10 as score
      FROM votes
      GROUP BY pseudo
      ORDER BY score DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// --- POST /pavillon : ecrire le pavillon sur le volume ---
const PAVILLON_FICHIER = process.env.PAVILLON_FICHIER || "/data/pavillon.txt";

app.post("/pavillon", (req, res) => {
  const message = typeof req.body === "string" ? req.body : req.body?.message;
  if (!message || message.trim().length === 0) {
    return res.status(400).json({ error: "Le message ne peut pas etre vide" });
  }
  if (message.length > 140) {
    return res.status(400).json({ error: "Le message ne doit pas depasser 140 caracteres" });
  }
  try {
    const dir = path.dirname(PAVILLON_FICHIER);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(PAVILLON_FICHIER, message.trim(), "utf8");
    res.status(201).json({ pavillon: message.trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Etat de la partie : au demarrage du service, personne n'a encore lance
// le quiz (page d'accueil cote front). Le createur clique "Lancer", ou peut
// arreter/reprendre en cours de route. En memoire seulement : un interrupteur,
// pas un systeme de comptes ou de salons.
let partieActive = false;

app.post("/partie/demarrer", (req, res) => {
  partieActive = true;
  res.json({ active: partieActive });
});
app.post("/partie/arreter", (req, res) => {
  partieActive = false;
  res.json({ active: partieActive });
});
app.post("/partie/reprendre", (req, res) => {
  partieActive = true;
  res.json({ active: partieActive });
});
app.get("/partie/etat", (req, res) => {
  res.json({ active: partieActive });
});

// --- Rotation automatique : sans elle, la meme question reste affichee toute
// la demo. Passe a la suivante, et boucle sur la premiere apres la derniere.
async function passerALaSuivante() {
  if (!partieActive) return;
  const client = await pool.connect();
  try {
    const { rows: actives } = await client.query("SELECT id FROM questions WHERE active = true LIMIT 1");
    if (actives.length === 0) return;
    const idActuelle = actives[0].id;
    await client.query("UPDATE questions SET active = false WHERE id = $1", [idActuelle]);
    const { rows: suivante } = await client.query(
      "SELECT id FROM questions WHERE id > $1 ORDER BY id LIMIT 1",
      [idActuelle]
    );
    const cible = suivante.length > 0 ? suivante[0].id : (await client.query(
      "SELECT id FROM questions ORDER BY id LIMIT 1"
    )).rows[0]?.id;
    // Re-verifie juste avant d'activer la suivante : si "arreter" est arrive
    // pendant ces requetes, on ne doit pas quand meme faire avancer la partie.
    if (cible && partieActive) await client.query("UPDATE questions SET active = true WHERE id = $1", [cible]);
  } catch (err) {
    console.error("[api] rotation question :", err.message);
  } finally {
    client.release();
  }
}
const ROTATION_MS = parseInt(process.env.ROTATION_QUESTION_MS || "15000", 10);

// --- Metriques Prometheus ---
metricsRoute(app);

// --- Demarrage ---
const PORT = parseInt(process.env.PORT || "3000");
initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[api] Quiz API sur le port ${PORT}`);
      demarrerLePouls();
      setInterval(passerALaSuivante, ROTATION_MS);
    });
  })
  .catch((err) => {
    console.error("[api] Impossible d'initialiser la base :", err.message);
    process.exit(1);
  });
