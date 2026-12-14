# Profil projet — Tableau de bord

Appli web installable sur iPhone (PWA) de Diagamter Bordeaux Nord : suivi du chiffre d'affaires et de l'activité (avis Google et Trustpilot, appels, apporteurs d'affaires), notifications push, widgets iPhone via Scriptable, et une page « Performance du site ».

## Stack
- HTML, CSS et JavaScript sans framework ; presque tout est dans `index.html` (~500 Ko).
- PWA : `sw.js` (cache `tb-vNNN`, réseau d'abord), `manifest.webmanifest`, icônes.
- Hébergement GitHub Pages, dépôt **public**.
- Données de CA chiffrées dans `vault.json` et `vault-a.json` (AES-GCM, clé dérivée par PBKDF2 dans le navigateur).
- Données fraîches et actions via un script Google (Apps Script) appelé par `callUrl`.
- `widget.js` : code des widgets Scriptable (public, sans clé).

## Contraintes
- Dépôt public : jamais de secret, de clé ni de donnée client en clair.
- Incrémenter la version du cache dans `sw.js` à chaque mise en ligne.
- Compatibilité Safari iOS en mode application.
- Priorité à la rapidité de livraison.

## Zones sensibles (routeur : au moins Opus 5.5 · high)
Chiffrement et fichiers `vault*.json`, service worker, widget, appels au script Google, notifications push.
