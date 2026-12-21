# Application de gestion des tâches

Ce projet est une petite application web en français pour organiser les tâches des étudiants. Le serveur est écrit avec Flask et les pages utilisent HTML, CSS et JavaScript. Node.js n'est pas nécessaire.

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

## Lancer l'application

Python doit être installé. Dans PowerShell, ouvrir le dossier du projet et installer Flask une fois :

```powershell
py -m pip install flask
```

Démarrer ensuite le serveur :

```powershell
py app.py
```

Laisser PowerShell ouvert et ouvrir <http://127.0.0.1:3000> dans le navigateur. Pour arrêter le serveur, utiliser `Ctrl+C` dans PowerShell.

## Fichiers principaux

- `app.py` : serveur Flask et API d'inscription/connexion.
- `users.json` : comptes enregistrés.
- `index.html` : page de connexion.
- `register.html` : formulaire de création de compte.
- `tasks.html`, `tasks.js` : page et interactions de gestion des tâches.
- `style.css` : styles des pages.

## Périmètre

Le parcours étudiant est réalisé : un étudiant peut créer et consulter ses tâches. L'attribution de tâches par un professeur à un étudiant via le Code Apogée est une évolution envisagée ; l'interface complète du professeur ne fait pas partie du travail réalisé ici.

## Note sur les données

Les comptes sont stockés localement dans `users.json`. Les tâches sont actuellement stockées dans le `localStorage` du navigateur et sont donc liées au navigateur utilisé.
