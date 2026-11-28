# L'échelle des mots

Trois jeux de mots en PWA, à jouer seul, à plusieurs sur un même téléphone ou en ligne :

- **L'échelle des mots** : passer du mot de départ au mot d'arrivée en changeant une seule lettre à chaque tour ;
- **La roue des mots** : avec les lettres d'un mot placées en cercle, remplir les cases des mots à trouver (on voit la longueur de chacun) ; les autres mots valides comptent en bonus ;
- **Le pendu** : deviner un mot lettre par lettre avant d'avoir trop d'erreurs.

Pour chaque jeu, on coche les longueurs de mots voulues (4, 5, 6 et/ou 7 lettres) : chaque niveau en tire une au sort. On choisit aussi une difficulté, un minuteur par tour et, en option, un **tableau des scores**. Il vaut mieux le laisser décoché quand on joue avec des enfants.

Les points se gagnent en trouvant des mots ; passer son tour ou laisser filer le temps ne rapporte rien :
- échelle : 1 point par mot, +2 pour le mot final ;
- roue : 1 point par lettre du mot trouvé ;
- pendu : 1 point par lettre découverte, +3 pour le mot.

Les mots sont dans le dossier `dico/`. Pour en ajouter, suivez **`dico/CAHIER_DES_CHARGES.md`**.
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

## Lien direct et relais de secours

Le jeu essaie d'abord de relier les téléphones **directement** (WebRTC). Si ce lien échoue ou tarde plus de 8 secondes, il bascule tout seul sur le **relais de secours** : trois relais publics MQTT (EMQX, HiveMQ, Mosquitto), utilisés en même temps pour qu'une panne de l'un ne bloque rien. C'est le cas, par exemple, de deux téléphones Android sous Chrome ou Brave sur le même Wi-Fi.

- Le sujet MQTT et la clé de chiffrement sont dérivés du code. Les relais ne voient que des paquets chiffrés (AES-GCM) sur un sujet illisible.
- Chaque paire de téléphones convient en plus d'une clé secrète à elle (échange ECDH P-256). Même quelqu'un qui connaîtrait le code ne pourrait pas lire les coups.
- Les 3 émojis sont alors calculés à partir de ces clés ECDH. Si quelqu'un s'intercale, ils diffèrent.
- Les paquets reçus en double sont ignorés, et les paquets anciens (plus de 5 minutes) ou rejoués sont refusés.

Dans la salle, un joueur relié par le relais est marqué « par le relais », et le diagnostic indique « Connecté par le relais de secours ».

## Dépannage : « je ne vois pas l'autre joueur dans la salle »

**Deux téléphones Android dans la même maison (Chrome, Brave…)** : Chrome exige maintenant l'autorisation « Réseau local » pour qu'un site se connecte aux appareils de la maison. Sans elle, deux Android sous Chrome ou Brave ne se connectent pas entre eux, alors qu'ils y arrivent avec un PC, un iPad ou Firefox. Le jeu affiche un encadré orange **« Autorisez l'accès au réseau local »** : touchez « Autoriser » sur **les deux téléphones**. Si l'autorisation a été refusée, réactivez-la dans les paramètres du site (icône à gauche de l'adresse, ou Paramètres → Paramètres des sites → Réseau local).


Sous la liste des joueurs, une ligne **Réseau** indique combien de relais sont joignables et combien de téléphones sont connectés.

1. **L'hôte reste sur l'écran de la salle.** Après avoir envoyé l'invitation sur WhatsApp, revenez dans le jeu. Au retour, l'app relance d'elle-même la connexion si elle a été coupée.
2. **Message « le réseau bloque la connexion directe ».** Les deux téléphones se sont bien trouvés, mais le lien direct est impossible. C'est fréquent en 4G/5G, et aussi entre deux téléphones Android sur le même Wi-Fi : Chrome y masque les adresses locales, et beaucoup de box ne savent pas renvoyer une connexion vers leur propre réseau. Dans les deux cas, la solution est le relais TURN (voir ci-dessous).
3. **« 0 relais joignable ».** Le téléphone n'a pas accès à internet, ou un bloqueur empêche les connexions WebSocket. Dans Brave, essayez en désactivant les Shields pour le site.
4. **« Toujours personne… » sans message d'erreur.** Vérifiez que l'hôte a la salle ouverte à l'écran. Une faute de frappe dans le code est signalée tout de suite (le dernier caractère sert de contrôle), et les confusions 5/S, 8/B, 2/Z, 6/G, V/U sont corrigées automatiquement.
5. **« Versions différentes ».** Sur les deux téléphones, fermez complètement l'app puis rouvrez-la. Le numéro de version est affiché en bas de l'accueil.

### Ajouter un relais TURN (gratuit)

1. Créez un compte gratuit sur Metered Open Relay : https://www.metered.ca/tools/openrelay/
2. Dans le tableau de bord, ouvrez **TURN Server**, puis « Add New Credential ».
3. Recopiez les adresses `turn:` avec le nom d'utilisateur et le mot de passe dans `js/config.js`.
4. Changez `VERSION` dans `sw.js`, puis publiez.

Le relais ne sert qu'aux téléphones qui ne peuvent pas se connecter directement, et il ne voit que des données chiffrées. Le fichier étant public sur GitHub, quelqu'un pourrait utiliser votre quota : en cas d'abus, supprimez l'identifiant dans Metered et créez-en un autre.

## Sécurité : ce qui est fait et pourquoi

| Risque | Protection |
|---|---|
| Deviner le code | 11 caractères tirés au hasard (`crypto.getRandomValues`) + 1 caractère de contrôle, soit environ 4 × 10¹⁵ possibilités. Le code ne vit que le temps de la partie, et l'hôte doit de toute façon accepter chaque joueur. |
| Les relais publics lisent les échanges | Le nom de salle et le mot de passe sont des empreintes SHA-256 du code. Le code ne circule donc jamais, et les relais (réseau Nostr) ne voient que des données chiffrées (AES-GCM). |
| Quelqu'un s'intercale entre deux téléphones | Les 3 émojis sont calculés à partir des empreintes des clés de chiffrement des deux téléphones. Un intermédiaire produirait des émojis différents. |
| Un inconnu entre dans la salle | Personne n'entre sans l'accord de l'hôte. Le nombre de places est fixé à l'avance, et la salle se ferme quand elle est pleine ou que la partie commence. |
| Un invité triche | Le téléphone de l'hôte arbitre : il vérifie chaque coup (tour, une seule lettre, mot existant, déjà joué). Les invités n'envoient que des propositions. |
| Messages piégés, inondation | Tout message reçu est contrôlé (format, taille, type). Au-delà de 12 messages par seconde, le téléphone est bloqué. Les textes sont toujours affichés comme du texte, jamais comme du code. |
| Injection de code dans la page | Une politique de sécurité (CSP) n'autorise que les scripts du site et la bibliothèque réseau. |
| Le lien reste dans l'historique | Le code est retiré de la barre d'adresse dès sa lecture. La partie après le `#` n'est jamais envoyée à GitHub. |

Limites honnêtes : sur certains réseaux (quelques box 4G ou réseaux d'entreprise), la connexion directe entre téléphones est impossible sans serveur relais (TURN). Le relais de secours MQTT règle la plupart des cas ; un relais TURN reste possible en option (voir plus haut). Le seul vrai point faible reste le message WhatsApp lui-même, qui est chiffré de bout en bout.

## Structure

- `index.html` : les écrans
- `css/style.css` : le style
- `js/app.js` : l'interface, le mode local, l'hôte et l'invité
- `js/game.js` : niveaux, tours, scores et règles de l'échelle
- `js/net.js` : le code de partie, la salle (lien direct + relais de secours), les émojis et la reconnexion
- `js/relay.js` : le relais de secours (client MQTT minimal et canal chiffré)
- `js/config.js` : le relais TURN (facultatif)
- `js/words.js` : le dictionnaire, généré par `outils/construire-dico.py` à partir de `dico/` (ne pas modifier à la main)
- `js/dico.js`, `js/wheel.js`, `js/hangman.js` : l'accès au dictionnaire, la roue des mots et le pendu
- `dico/` : les listes de mots et le cahier des charges
- `sw.js` et `manifest.webmanifest` : l'installation et le jeu hors ligne
- `icons/` : les icônes de l'app
- `vendor/` : la bibliothèque réseau (Trystero 0.26.0, licence MIT)
