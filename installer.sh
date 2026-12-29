#!/bin/sh
# Installe Cinoche sur Linux, pour l'utilisateur courant et sans sudo. Avec --desinstaller : le retire.
# Stremio et son raccourci d'origine ne sont pas touchés.
set -eu
app=com.stremio.Stremio
source=$(dirname "$(readlink -f "$0")")
donnees=${XDG_DATA_HOME:-$HOME/.local/share}
cible=$donnees/cinoche
raccourci=$donnees/applications/cinoche.desktop

if [ -d "$cible" ] && [ ! -f "$cible/serveur.js" ]; then
  echo "Le dossier $cible existe déjà et contient autre chose. Rien n'a été modifié."
  exit 1
fi

if [ "${1:-}" = "--desinstaller" ]; then
  # Seulement ce que l'installation a posé.
  for f in serveur.js catalogues.js cinoche.sh logo.png LICENSE; do rm -f "$cible/$f"; done
  rm -rf "$cible/modules"
  if [ -d "$cible" ]; then rmdir "$cible" 2>/dev/null || true; fi
  rm -f "$raccourci"
  echo "Cinoche est désinstallé. Stremio reste en place."
  exit 0
fi

if ! command -v flatpak >/dev/null 2>&1 || ! flatpak info "$app" >/dev/null 2>&1; then
  echo "Stremio est introuvable. Installe-le d'abord avec : flatpak install flathub $app"
  exit 1
fi

mkdir -p "$cible/modules" "$donnees/applications"
cp "$source/serveur.js" "$source/catalogues.js" "$source/cinoche.sh" "$source/LICENSE" "$cible/"
cp "$source/images/logo.png" "$cible/logo.png"
cp "$source/modules/"* "$cible/modules/"

cat > "$raccourci" <<FIN
[Desktop Entry]
Type=Application
Name=Cinoche
Comment=Basé sur Stremio, non officiel
Exec=sh "$cible/cinoche.sh"
Icon=$cible/logo.png
Categories=AudioVideo;Video;Player;
Terminal=false
FIN

echo "Cinoche est installé. Lance-le depuis le menu des applications."
