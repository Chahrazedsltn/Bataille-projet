# ICE team — Quiz en Direct

Equipe #3 | Couleur `#152975` | Pavillon : "Ezzzzz"

## L'application

Un quiz en direct jouable depuis un telephone. La classe repond aux questions, les votes sont stockes en base, le classement se met a jour en temps reel.

### Architecture

```
Navigateur (joueur)
       |
     FRONT (:3000) — page web du quiz
       |            \
     API (:3000)    ANNEXE (:3000) — classement
       |
   PostgreSQL — questions + votes
```

| Service | Role |
|---------|------|
| **front** | Page web, degradation gracieuse si l'API tombe |
| **api** | Questions, votes, pavillon, healthcheck base |
| **annexe** | Classement agrege, stats |
| **db** | PostgreSQL 16 |

### Le tableau de la classe

3 carres sur [services-battle.vercel.app](https://services-battle.vercel.app) — un par service. Chaque service envoie un pouls toutes les 5s.

## Lancer en local

```bash
docker compose -f compose.dev.yml up -d front api annexe db
# Quiz : http://localhost:3000
# Grafana : http://localhost:3001
# Prometheus : http://localhost:9090
```

## Pipeline CI/CD

Un `git push` sur `main` declenche :
1. Build des 3 images en parallele (Docker Hub)
2. Deploy sur la machine cible via SSH
3. Verification de sante (`/sante`)

## Monitoring

4 panneaux Grafana :
- Trafic (coups/s par service)
- Latence p95 de `/travail`
- Dependances (0/1)
- Version qui tourne

## Equipe

| Role | Qui | Responsabilites |
|------|-----|-----------------|
| **Chantier** (images + livraison) | Abdel | Dockerfiles, pipeline CI/CD, machine cible, compose |
| **Vigie** (etat + mesure + astreinte) | Chahrazed | API, annexe, monitoring, pannes, runbook |

## Carres jures : 3

## Structure

```
front/          — service front (Express)
api/            — service api (Express + PostgreSQL)
annexe/         — service annexe (Express)
shared/         — pouls.js, metrics.js, doc variables
monitoring/     — prometheus.yml, dashboard Grafana JSON
k8s/            — PVC, ConfigMap, Secret
docs/           — RUNBOOK_FLOTTE.md, CARNET.md
pannes.sh       — script 6 pannes
compose.prod.yml
compose.dev.yml
.github/workflows/flotte.yml
```
