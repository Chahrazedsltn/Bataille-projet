# Runbook de la Flotte — Quiz en Direct

## Remonter la flotte de zero sur une autre machine

### Prerequis
- Docker et Docker Compose installes
- Acces au registry GitHub (ghcr.io)
- Le repo clone localement

### Etapes

1. **Cloner le repo**
   ```bash
   git clone https://github.com/Chahrazedsltn/Bataille-projet.git
   cd Bataille-projet
   ```

2. **Creer le fichier .env**
   ```bash
   cp .env.example .env
   # Editer .env avec les vraies valeurs :
   #   TABLEAU_URL, GROUPE, COULEUR, DB_PASSWORD, TAG, REGISTRY
   ```

3. **Creer le dossier du pavillon**
   ```bash
   mkdir -p /data
   ```

4. **Lancer la flotte**
   ```bash
   docker compose -f compose.prod.yml up -d
   ```

5. **Verifier que tout tourne**
   ```bash
   # Les 3 services doivent repondre sur /sante
   curl http://localhost:3000/sante   # front
   curl http://localhost:3001/sante   # api (si expose)
   docker compose ps                  # tous "healthy"
   ```

6. **Verifier le tableau**
   - Les 3 carres doivent apparaitre en < 10 secondes
   - Le pavillon doit s'afficher sous les carres

---

## Les 6 pannes — symptome, cause, manoeuvre

### Panne 1 : Le conteneur tue
- **Symptome au tableau** : un carre s'eteint puis revient tout seul (ou pas)
- **Ce qui a casse** : le process est mort, la politique de redemarrage (`restart: unless-stopped`) decide de la suite
- **Manoeuvre** : verifier `docker compose ps`, si le conteneur ne revient pas : `docker compose up -d <service>`
- **Temps de reparation** : ___ s

### Panne 2 : La base coupee
- **Symptome au tableau** : le carre de l'API palit ou s'eteint, celui du front depend de la degradation gracieuse
- **Ce qui a casse** : rien n'est casse dans l'API, sa dependance a disparu
- **Manoeuvre** : `docker compose up -d db`, attendre que l'API repasse healthy
- **Temps de reparation** : ___ s

### Panne 3 : Le pavillon muet
- **Symptome au tableau** : le pavillon disparait, tous les carres restent pleins
- **Ce qui a casse** : le dossier du volume n'est plus lisible, le service tourne pourtant tres bien
- **Manoeuvre** : `docker exec <conteneur> chmod 755 /data` ou redemarrer le conteneur concerne
- **Temps de reparation** : ___ s

### Panne 4 : Le secret efface
- **Symptome au tableau** : un carre s'eteint au redemarrage suivant
- **Ce qui a casse** : la configuration est incomplete (DB_PASSWORD vide), l'image est intacte
- **Manoeuvre** : restaurer le .env (`DB_PASSWORD=<valeur>`), puis `docker compose up -d api`
- **Temps de reparation** : ___ s

### Panne 5 : La version introuvable
- **Symptome au tableau** : un carre s'eteint et ne revient pas
- **Ce qui a casse** : le tag demande (TAG=nexistepas) n'existe pas sur le registry
- **Manoeuvre** : corriger le TAG dans .env avec un tag existant, puis `docker compose pull && docker compose up -d`
- **Temps de reparation** : ___ s

### Panne 6 : Le tableau injoignable
- **Symptome au tableau** : un carre s'eteint alors que le service va parfaitement bien
- **Ce qui a casse** : rien du tout, sauf le chemin entre votre service et le tableau (TABLEAU_URL pointe vers 127.0.0.1:1)
- **Manoeuvre** : restaurer TABLEAU_URL dans .env, puis `docker compose up -d <service>`
- **Temps de reparation** : ___ s

---

## 3 commandes de diagnostic

Quand un carre s'eteint, dans cet ordre :

1. **Etat des conteneurs** — est-ce que le process tourne ?
   ```bash
   docker compose -f compose.prod.yml ps
   ```

2. **Logs recents** — qu'est-ce que le service dit ?
   ```bash
   docker compose -f compose.prod.yml logs --tail=30 <service>
   ```

3. **Sante de la base** — est-ce que la dependance repond ?
   ```bash
   docker compose -f compose.prod.yml exec db pg_isready
   ```

---

## Journal des pannes

| # | Panne | Heure | Symptome observe | Cause identifiee | Manoeuvre appliquee | Temps |
|---|-------|-------|------------------|------------------|---------------------|-------|
| 1 |       |       |                  |                  |                     |       |
| 2 |       |       |                  |                  |                     |       |
| 3 |       |       |                  |                  |                     |       |
| 4 |       |       |                  |                  |                     |       |
| 5 |       |       |                  |                  |                     |       |
| 6 |       |       |                  |                  |                     |       |
