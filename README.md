<p align="center"><img src="images/logo.png" width="112" alt=""></p>
<h1 align="center">Cinoche</h1>
<p align="center">Stremio, avec un nouveau style et des fonctions en plus.<br><b>Basé sur Stremio. Projet non officiel.</b></p>

**Cinoche n'est pas un nouveau lecteur : c'est Stremio qui tourne derrière.** Il ajoute des fonctions et un style à Stremio, [pour Windows](https://www.stremio.com/downloads) ou [pour Linux](https://flathub.org/apps/com.stremio.Stremio), qui doit être installé. Ton Stremio d'origine n'est pas modifié : les deux raccourcis restent utilisables.

| Ce qui vient de Stremio | Ce que Cinoche ajoute |
|---|---|
| L'application, l'interface de base, le lecteur vidéo, le compte, la bibliothèque et les add-ons | Les fichiers de ce dépôt : filtres, dossiers, catalogues, import Letterboxd, design |

Ce dépôt ne contient pas le code de Stremio, qui est publié par son équipe : [interface web](https://github.com/Stremio/stremio-web), applications [Windows](https://github.com/Stremio/stremio-shell-ng) et [Linux](https://github.com/Stremio/stremio-linux-shell), [moteur](https://github.com/Stremio/stremio-core).

> Cinoche n'a aucun lien avec l'équipe de Stremio, qui ne le soutient pas et ne l'a pas validé. « Stremio » est la marque de ses propriétaires. En cas de problème avec Cinoche, écris ici et pas à Stremio. Cinoche ne fournit aucun film, aucun flux et aucun add-on tiers.

![Accueil](images/accueil.jpg)

## Les fonctions

- **Flux** : filtres par qualité, codec (x265, AV1…), HDR, langue, source et taille, avec des profils à un clic.
- **Ce soir** : trois films pas encore vus, selon ton temps et le genre.
- **Bibliothèque** : dossiers, sélection multiple et glisser-déposer. Un bouton retire tous les films d'un coup, avec retour en arrière.
- **Letterboxd** : importe tes films vus et ta watchlist depuis l'export de ton compte.
- **Mon année en films** : durée, mois, genres, réalisateurs, films les mieux notés.
- **Accueil et Découvrir** : cycles autour d'un acteur ou d'un cinéaste, catalogues sur mesure, films vus masqués.
- **Lecteur** : vitesse, boucle, zoom, décalage du son, passage de l'intro.
- **Design** : couleurs, polices, affiches, boutons de fenêtre.
- **Sauvegarde** : tes dossiers et réglages dans un fichier.

![On regarde quoi ce soir ?](images/ce-soir.jpg)

## Installer sur Windows

1. Installe [Stremio 5](https://www.stremio.com/downloads) et ouvre-le une fois.
2. Télécharge Cinoche : bouton vert **Code**, puis **Download ZIP**. Décompresse le dossier.
3. Double-clique sur `Installer.cmd`. Si Windows affiche un avertissement, c'est parce que le fichier vient d'Internet et n'est pas signé : tu peux lire son contenu avant de continuer.
4. Quitte Stremio, puis lance **Cinoche** depuis le Bureau. Tu peux l'épingler à la barre des tâches.

Pour mettre à jour, recommence avec la nouvelle version. Pour retirer Cinoche, double-clique sur `Desinstaller.cmd`.

## Installer sur Linux

> Version d'essai : installation, lancement et affichage vérifiés sur Ubuntu 24.04. La lecture d'une vidéo reste à vérifier sur un vrai PC. Tes retours sont les bienvenus.

Il faut le Stremio officiel de Flathub, version 1.3 ou plus récente :

```sh
flatpak install flathub com.stremio.Stremio
```

Télécharge et décompresse Cinoche, puis ouvre un terminal dans le dossier :

```sh
sh installer.sh
```

Quitte Stremio, puis lance **Cinoche** depuis le menu des applications. Il faudra te connecter une fois à ton compte. Rien n'est installé en dehors de ton dossier personnel, et `sudo` n'est pas nécessaire. Pour retirer Cinoche : `sh installer.sh --desinstaller`.

Deux différences avec Windows : la fenêtre garde la barre et les boutons de ton bureau, et l'icône dans la barre des tâches peut rester celle de Stremio.

## Comment ça marche

Cinoche lance un petit serveur sur ton PC (`127.0.0.1:11480`, inaccessible depuis l'extérieur). Il affiche l'interface officielle de Stremio et y ajoute les fichiers du dossier `modules`. Il n'y a rien à compiler, et rien d'autre à installer : tout tourne avec le Node livré avec Stremio.

Une mise à jour de Stremio peut casser une fonction en attendant que Cinoche soit adapté. Version testée : 5.0.31 pour Windows.

## Tes données

Dossiers, réglages et journal Letterboxd restent sur ton PC. Aucune statistique n'est collectée. Pour retrouver les films, leurs titres et identifiants sont envoyés à Cinemeta, le catalogue de Stremio. Marquer un film vu ou l'ajouter à la bibliothèque passe par ton compte Stremio, comme d'habitude.

## Développer

```powershell
$node = "$env:LOCALAPPDATA\Programs\Stremio\stremio-runtime.exe"
& $node tests\analyse.test.js
& $node tests\letterboxd.test.js
& $node serveur.js
```

La dernière commande ouvre le serveur seul, sur http://127.0.0.1:11480.

## Licence

[GPL-2.0](LICENSE), comme l'interface web de Stremio.
