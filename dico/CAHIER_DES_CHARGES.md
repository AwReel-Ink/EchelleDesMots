# Cahier des charges du dictionnaire

Ce dossier contient tous les mots du jeu. On n'écrit jamais les mots dans le code : on modifie les fichiers ci-dessous, puis on lance le script qui fabrique `js/words.js`.

## 1. Règles d'écriture d'un mot

- Une ligne = un mot. Les lignes qui commencent par `#` sont des commentaires.
- Les mots sont écrits **en minuscules et sans accent**, comme au Scrabble : `echelle` pour « échelle », `oeuf` pour « œuf ».
  Le script retire de toute façon les accents et remplace œ/æ. Un mot écrit avec accents est donc accepté aussi.
- Les mots avec tiret, apostrophe ou espace sont ignorés (« à-pic », « a-t-il »).
- La longueur se compte **après** retrait des accents : « âge » fait 3 lettres, « échelle » 7.
- Le jeu utilise les mots de **3 à 7 lettres**. Les 3 lettres ne servent qu'à la roue des mots.

## 2. Organisation des fichiers

| Fichier | Rôle |
|---|---|
| `sources/liste-fournie-4-a-7-lettres.txt` | Liste de référence fournie le 28/11/2026 (environ 40 000 mots, pluriels et conjugaisons compris). Ne pas modifier. |
| `sources/ancienne-liste-4-5-lettres.txt` | Liste écrite pour les versions 1 à 7 du jeu (4 et 5 lettres). |
| `ajouts/AAAA-MM-JJ-vN.txt` | **Un fichier par lot d'ajouts**, daté, avec un commentaire par catégorie. C'est ici qu'on ajoute des mots. |
| `courants/courants-N.txt` | Mots **courants** de N lettres : les seuls utilisés comme réponse du pendu, cible de l'échelle ou mot de la roue. Un mot courant doit aussi exister dans les mots acceptés. |
| `exclus.txt` | Mots à refuser partout, par exemple des mots grossiers. |
| `../outils/construire-dico.py` | Fabrique `js/words.js` et met à jour les statistiques ci-dessous. |

Deux niveaux de mots :
- **Mots acceptés** : tout ce qu'un joueur a le droit de proposer (sources + ajouts − exclus). La liste est large et contient des mots rares.
- **Mots courants** : ce que le jeu *impose* (mot à deviner, mot de départ et d'arrivée, mot de la roue). La liste est volontairement restreinte, pour que les enfants puissent jouer.

## 3. Ajouter des mots (marche à suivre)

1. Créez un fichier `ajouts/AAAA-MM-JJ-vN.txt`, par exemple `ajouts/2027-01-15-v9.txt`, en commençant par un commentaire qui explique le lot.
2. Écrivez un mot par ligne, sans accent. Pour qu'un mot puisse aussi être *imposé* par le jeu, ajoutez-le en plus dans `courants/courants-N.txt`.
3. Lancez `python3 outils/construire-dico.py` depuis la racine du dépôt. Le script affiche les totaux et signale les mots courants absents du dictionnaire.
4. Dans `sw.js`, changez `VERSION`, puis publiez.

Avant d'ajouter un mot, cherchez-le dans `js/words.js` pour éviter les doublons. Le script les supprime de toute façon.

## 4. Journal des ajouts

### 28/11/2026, version 8 du jeu (`ajouts/2026-11-28-v8.txt`)

La liste fournie comptait chaque accent comme une lettre de plus : « échelle » y faisait 8 caractères, et manquait donc dans les 7 lettres. Le même défaut touchait de nombreuses formes conjuguées (« brûlons », « arrivée »). Ce lot comble ce trou :

| Catégorie | Nombre | Exemples |
|---|---:|---|
| A. Mots de l'ancienne liste absents de la liste fournie | 10 | blog, tofu, patin, drone |
| B. Mots courants accentués manquants | 18 | echelle, chateau, fenetre, theatre |
| C. Pluriels de mots courants accentués | 34 | etoiles, legumes, garcons, gateaux |
| D. Mots de 3 lettres (pour la roue) | 108 | ami, eau, feu, nid |
| E. Formes conjuguées de verbes réguliers en -er | 1 636 | arrivee, donnees, aimames |

Les formes conjuguées (E) ont été générées automatiquement, avec des garde-fous :
- seulement pour les verbes confirmés par la liste fournie (formes « il …e » et « il …a » présentes) ;
- en excluant les verbes en -cer, -ger, -yer, -eler et -eter, dont l'orthographe change.

Les mots courants de 6 et 7 lettres ont été écrits à la main, puis vérifiés : un mot absent du dictionnaire est ignoré.

**Limites connues, à compléter dans un prochain lot :**
- les mots de 3 lettres sont peu nombreux ;
- les listes de mots courants de 6 et 7 lettres restent courtes (environ 270 et 170 mots) ;
- les mots accentués de 7 lettres sont encore incomplets, hors de ceux ajoutés ici.

## 5. Statistiques (mises à jour par le script)

<!-- STATS -->
| Longueur | Mots acceptés | Mots courants (réponses, cibles) |
|---|---:|---:|
| 3 lettres | 189 | 129 |
| 4 lettres | 1804 | 773 |
| 5 lettres | 5913 | 1434 |
| 6 lettres | 13574 | 267 |
| 7 lettres | 18466 | 169 |
| **Total** | **39946** | **2772** |

Dernière construction : 2026-11-28 · 0 mot(s) exclu(s) · 75 ligne(s) ignorée(s) (tirets, apostrophes, longueur hors 3-7).
<!-- /STATS -->
