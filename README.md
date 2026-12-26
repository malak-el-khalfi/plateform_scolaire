# Plateforme universitaire de gestion des tâches

Application web en français pour gérer les tâches universitaires avec des espaces étudiant, professeur et administrateur. Le serveur utilise Flask, les pages utilisent HTML, CSS et JavaScript, et les données sont stockées dans `users.json` et `tasks.json`. Node.js n'est pas nécessaire.

## Fonctionnalités réalisées

- Inscription avec prénom, nom, Code Apogée, école, filière, niveau scolaire, e-mail et mot de passe.
- Enregistrement des comptes dans `users.json` par l'API Flask.
- Refus d'une inscription si l'e-mail ou le Code Apogée est déjà utilisé.
- Connexion avec l'e-mail et le mot de passe.
- Affichage d'une salutation selon l'heure, avec le nom et le prénom de l'étudiant.
- Ajout d'une tâche avec titre obligatoire, description facultative et date limite.
- Affichage des tâches du compte connecté, avec filtres « Toutes », « À faire » et « Terminées ».
- Marquage des tâches comme terminées et affichage du nombre de tâches restantes.
- Mise en page de la page des tâches inspirée de la maquette fournie.
- Espace professeur pour attribuer, modifier et supprimer des tâches.
- Espace administrateur avec statistiques, graphiques, gestion des comptes et ajout, modification, changement de statut et suppression des tâches.
- Les routes étudiant/professeur et les API d'administration vérifient le compte et le rôle de la session Flask côté serveur.

## Lancer l'application

Python doit être installé. Dans PowerShell, ouvrir le dossier du projet et installer Flask une fois si nécessaire :

```powershell
py -m pip install flask
```

Démarrer ensuite le serveur :

```powershell
py app.py
```

Laisser PowerShell ouvert et ouvrir <http://127.0.0.1:3000> dans le navigateur. Pour arrêter le serveur, utiliser `Ctrl+C` dans PowerShell.

### Créer le premier compte administrateur

Le compte initial est créé uniquement si `ADMIN_EMAIL` et `ADMIN_PASSWORD` sont définis au premier démarrage. Utiliser une adresse qui n'existe pas déjà dans `users.json`. Dans PowerShell :

```powershell
$env:ADMIN_EMAIL = "admin@example.com"
$securePassword = Read-Host "Mot de passe administrateur" -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
$secretKey = [Environment]::GetEnvironmentVariable("FLASK_SECRET_KEY", "User")
if (-not $secretKey) {
  $secretKey = py -c "import secrets; print(secrets.token_hex(32))"
  [Environment]::SetEnvironmentVariable("FLASK_SECRET_KEY", $secretKey, "User")
}
$env:FLASK_SECRET_KEY = $secretKey
py app.py
```

Le mot de passe est stocké sous forme hachée. Garder `FLASK_SECRET_KEY` confidentielle et stable entre les redémarrages; ne pas l'ajouter au dépôt. En production HTTPS, définir aussi `$env:FLASK_COOKIE_SECURE = "true"`. Si l'adresse configurée existe déjà sans le rôle `admin`, le serveur s'arrête explicitement au lieu de promouvoir silencieusement le compte. Les mots de passe historiques en clair restent acceptés à la connexion et sont hachés après une connexion réussie.

## Fichiers principaux

- `app.py` : serveur Flask et API d'inscription/connexion.
- `admin.html`, `admin.js`, `admin.css` : tableau de bord et gestion administrative.
- `users.json` : comptes enregistrés.
- `index.html` : page de connexion.
- `register.html` : formulaire de création de compte.
- `tasks.html`, `tasks.js` : page et interactions de gestion des tâches.
- `style.css` : styles des pages.

## Note sur les données

Les comptes et tâches sont stockés localement dans les fichiers JSON du projet. Les anciennes tâches sans date de création restent visibles; elles ne sont simplement pas incluses dans le graphique d'évolution. Une clé de session aléatoire est utilisée si `FLASK_SECRET_KEY` n'est pas configurée, ce qui invalide les sessions lorsque le serveur redémarre.
