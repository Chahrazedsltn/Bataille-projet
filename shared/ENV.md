# Variables d'environnement — communes aux 3 services

| Variable | Obligatoire | Description | Exemple |
|----------|-------------|-------------|---------|
| `TABLEAU_URL` | oui | URL du tableau de la classe | `https://tableau.example.com` |
| `GROUPE` | oui | Nom de l'equipage | `quiz-masters` |
| `COULEUR` | non | Couleur hexadecimale du carre | `#e05252` |
| `SERVICE` | oui | Nom du service (`front`, `api`, `annexe`) | `api` |
| `VERSION` | non | Tag de l'image qui tourne | `abc1234` |
| `URL_INTERNE` | non | URL interne du service pour /travail | `http://api:3000` |
| `PAVILLON_FICHIER` | non | Chemin du fichier pavillon sur volume | `/data/pavillon.txt` |

## Specifiques a l'api

| Variable | Obligatoire | Description | Exemple |
|----------|-------------|-------------|---------|
| `DB_HOST` | oui | Hote PostgreSQL | `db` |
| `DB_PORT` | non | Port PostgreSQL | `5432` |
| `DB_USER` | non | Utilisateur PostgreSQL | `postgres` |
| `DB_PASSWORD` | oui | Mot de passe PostgreSQL | `(secret)` |
| `DB_NAME` | non | Nom de la base | `quiz` |

## Specifiques a l'annexe

| Variable | Obligatoire | Description | Exemple |
|----------|-------------|-------------|---------|
| `API_URL` | oui | URL interne de l'api | `http://api:3000` |
