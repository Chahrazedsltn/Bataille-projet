import client from "prom-client";

// Metriques par defaut (CPU, memoire, event loop, etc.)
client.collectDefaultMetrics();

// --- Metriques custom ---

// Compteur de coups encaisses (requetes sur /travail)
export const coupsEncaisses = new client.Counter({
  name: "quiz_coups_encaisses_total",
  help: "Nombre total de coups encaisses sur /travail",
  labelNames: ["service"],
});

// Histogramme de la duree de /travail
export const dureeTravail = new client.Histogram({
  name: "quiz_travail_duree_secondes",
  help: "Duree de la route /travail en secondes",
  labelNames: ["service"],
  buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
});

// Gauge de l'etat des dependances (0 = down, 1 = up)
export const dependanceEtat = new client.Gauge({
  name: "quiz_dependance_etat",
  help: "Etat de la dependance (0 = down, 1 = up)",
  labelNames: ["service", "dependance"],
});

// Info sur la version qui tourne
export const versionInfo = new client.Gauge({
  name: "quiz_version_info",
  help: "Version du service qui tourne",
  labelNames: ["service", "version"],
});

// Route /metrics pour Express
export function metricsRoute(app) {
  const serviceName = process.env.SERVICE || "inconnu";
  const version = process.env.VERSION || "dev";

  // Enregistrer la version au demarrage
  versionInfo.set({ service: serviceName, version }, 1);

  app.get("/metrics", async (req, res) => {
    try {
      res.set("Content-Type", client.register.contentType);
      res.end(await client.register.metrics());
    } catch (err) {
      res.status(500).end(err.message);
    }
  });
}
