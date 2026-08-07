// tableau-mock.js : un faux tableau pour tester le pouls en local, AVANT le jour J
// (la vraie adresse TABLEAU_URL n'est donnée qu'en salle).
//   node outils/tableau-mock.js            → écoute sur :9999
//   COUPS=50 node outils/tableau-mock.js   → ordonne 50 coups à chaque pouls (test de charge)
// Affiche chaque pouls reçu : service, pod, version, pavillon, coups encaissés.
import http from "node:http";

const PORT = process.env.PORT || 9999;
const COUPS = parseInt(process.env.COUPS || "0", 10);

const serveur = http.createServer((req, rep) => {
  if (req.method === "POST" && req.url === "/api/pouls") {
    let brut = "";
    req.on("data", (m) => (brut += m));
    req.on("end", () => {
      try {
        const p = JSON.parse(brut);
        const heure = new Date().toLocaleTimeString("fr-FR");
        console.log(
          `[${heure}] ♥ ${p.groupe}/${p.service} (${p.pod}) v=${p.version} ` +
            `pavillon="${p.pavillon}" encaisses=${p.encaisses} total=${p.total_encaisse}`
        );
      } catch {
        console.log("pouls illisible :", brut.slice(0, 120));
      }
      rep.writeHead(200, { "Content-Type": "application/json" });
      rep.end(JSON.stringify({ prochain_pouls_ms: 5000, coups_a_encaisser: COUPS }));
    });
    return;
  }
  rep.writeHead(404);
  rep.end();
});

serveur.listen(PORT, () =>
  console.log(`[tableau-mock] j'écoute sur :${PORT} — coups par pouls : ${COUPS}`)
);
