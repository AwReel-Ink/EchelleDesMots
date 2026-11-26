# L'échelle des mots

Jeu de mots coopératif en PWA : passez du mot de départ au mot d'arrivée en changeant une seule lettre à chaque tour.
On peut jouer seul, à plusieurs sur un même téléphone, ou **en ligne, chacun sur son téléphone, avec un code envoyé par WhatsApp**.
Il n'y a aucun serveur à vous : le site est statique (GitHub Pages) et les téléphones se parlent directement.

## Mise en ligne sur GitHub Pages

1. Créez un dépôt (par exemple `echelle`) et envoyez-y **tout le contenu de ce dossier**, à la racine.
2. Téléchargez la bibliothèque réseau dans `vendor/` (recommandé, voir `vendor/LISEZMOI.txt`) :
   ```sh
   curl -L -o vendor/trystero-nostr.min.js https://github.com/dmotz/trystero/releases/download/0.26.0/trystero-nostr.min.js
   ```
3. Dans le dépôt, allez dans **Settings → Pages**, puis dans **Source** choisissez « Deploy from a branch ». Sélectionnez la branche `main` et le dossier `/ (root)`.
4. Le jeu est en ligne à l'adresse `https://votre-pseudo.github.io/echelle/`.
5. Sur chaque téléphone, ouvrez cette adresse puis installez l'app :
   - **iPhone** : dans Safari, touchez Partager puis « Sur l'écran d'accueil » ;
   - **Android** : dans Chrome, ouvrez le menu ⋮ puis « Installer l'application ».

**À chaque mise à jour du site**, changez `VERSION` dans `sw.js` (par exemple `echelle-v2`) pour que les téléphones récupèrent la nouvelle version.

## Jouer en ligne

1. **J1** : « Créer une partie en ligne ». Il indique son prénom et le nombre de joueurs (2 à 4), puis « Ouvrir la salle ».
2. **J1** : il touche le gros bouton **« Copier l'invitation »** et la colle dans WhatsApp. L'invitation contient un lien et le code.
3. **J2** : il touche le lien, ou ouvre l'app puis « Rejoindre » et colle le message (le code est retrouvé tout seul). Il indique son prénom, puis « Rejoindre ».
4. **J2** voit **3 émojis** avec leur nom (par exemple 🔑 clé, 🍒 cerise, 🍎 pomme). **J1** reçoit l'invitation avec 3 émojis.
5. **J1** demande à J2 (au téléphone ou par message) s'il voit **les mêmes**. Si oui, il touche **« Mêmes émojis : accepter »**. Sinon, il refuse.
6. Quand la salle est pleine, les autres demandes sont refusées automatiquement. J1 lance la partie : l'ordre de jeu est tiré au sort et la salle se ferme.

Pendant la partie, seul le joueur dont c'est le tour peut jouer. Le minuteur (30, 60 ou 90 s) fait passer la main si quelqu'un tarde. Si un mot absent du dictionnaire est proposé, l'hôte décide de l'accepter ou non. Un joueur qui perd la connexion revient avec le même lien, après une nouvelle vérification des émojis.

## Sécurité : ce qui est fait et pourquoi

| Risque | Protection |
|---|---|
| Deviner le code | 12 caractères tirés au hasard (`crypto.getRandomValues`), soit environ 10¹⁸ possibilités. Le code ne vit que le temps de la partie. |
| Les relais publics lisent les échanges | Le nom de salle et le mot de passe sont des empreintes SHA-256 du code. Le code ne circule donc jamais, et les relais (réseau Nostr) ne voient que des données chiffrées (AES-GCM). |
| Quelqu'un s'intercale entre deux téléphones | Les 3 émojis sont calculés à partir des empreintes des clés de chiffrement des deux téléphones. Un intermédiaire produirait des émojis différents. |
| Un inconnu entre dans la salle | Personne n'entre sans l'accord de l'hôte. Le nombre de places est fixé à l'avance, et la salle se ferme quand elle est pleine ou que la partie commence. |
| Un invité triche | Le téléphone de l'hôte arbitre : il vérifie chaque coup (tour, une seule lettre, mot existant, déjà joué). Les invités n'envoient que des propositions. |
| Messages piégés, inondation | Tout message reçu est contrôlé (format, taille, type). Au-delà de 12 messages par seconde, le téléphone est bloqué. Les textes sont toujours affichés comme du texte, jamais comme du code. |
| Injection de code dans la page | Une politique de sécurité (CSP) n'autorise que les scripts du site et la bibliothèque réseau. |
| Le lien reste dans l'historique | Le code est retiré de la barre d'adresse dès sa lecture. La partie après le `#` n'est jamais envoyée à GitHub. |

Limites honnêtes : sur certains réseaux (quelques box 4G ou réseaux d'entreprise), la connexion directe entre téléphones est impossible sans serveur relais (TURN). Le cas échéant, il faudra en ajouter un (option `turnConfig` dans `js/net.js`). Le seul vrai point faible reste le message WhatsApp lui-même, qui est chiffré de bout en bout.

## Structure

- `index.html` : les écrans
- `css/style.css` : le style
- `js/app.js` : l'interface, le mode local, l'hôte et l'invité
- `js/game.js` : les règles, partagées par tous les modes
- `js/net.js` : le code de partie, la salle chiffrée et les émojis
- `js/words.js` : le dictionnaire (mots de 4 et 5 lettres, sans accents)
- `sw.js` et `manifest.webmanifest` : l'installation et le jeu hors ligne
- `icons/` : les icônes de l'app
- `vendor/` : la bibliothèque réseau (Trystero 0.26.0, licence MIT)
