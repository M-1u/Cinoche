#!/bin/sh
# Ouvre Cinoche sur Linux. Tout tourne dans le Flatpak officiel de Stremio, avec le Node qu'il contient.
app=com.stremio.Stremio
ici=$(dirname "$(readlink -f "$0")")

dire() {
  echo "$1"
  if command -v notify-send >/dev/null 2>&1; then notify-send -i "$ici/logo.png" Cinoche "$1"; fi
}

if ! command -v flatpak >/dev/null 2>&1 || ! flatpak info "$app" >/dev/null 2>&1; then
  dire "Stremio est introuvable. Installe-le d'abord avec : flatpak install flathub $app"
  exit 1
fi

deja=
if flatpak ps --columns=application | grep -qx "$app"; then deja=1; fi

# Le dossier de Cinoche est ouvert en lecture seule, et seulement pour ce lancement.
flatpak run --filesystem="$ici:ro" --env=CINOCHE_DEJA_OUVERT="$deja" --command=node "$app" "$ici/serveur.js" /app/bin/stremio
code=$?
case $code in
  2) dire "Un autre programme utilise le port 11480. Ferme-le puis recommence." ;;
  3) dire "Stremio est déjà ouvert sans Cinoche. Quitte-le (icône près de l'horloge, ou Ctrl+Q), puis relance Cinoche." ;;
esac
exit $code
