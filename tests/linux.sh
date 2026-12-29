#!/bin/bash
# Lance par .github/workflows/linux.yml, dans un ecran virtuel, une fois Stremio et Cinoche installes.
app=com.stremio.Stremio
cinoche=$HOME/.local/share/cinoche/cinoche.sh
url=http://127.0.0.1:11480
rates=0
mkdir -p captures
verifier() { if [ "$2" = "$3" ]; then echo "OK    $1"; else echo "ECHEC $1 : $2 au lieu de $3"; rates=$((rates + 1)); fi; }
capture() { import -window root "captures/$1.png"; echo "--- texte lu sur $1"; tesseract "captures/$1.png" - --psm 11 2>/dev/null | grep -v '^\s*$' | tee "captures/$1.txt"; echo ---; }
attendre() { for _ in $(seq "$1"); do if curl -s "$url/__plus/ping" | grep -q cinoche; then echo oui; return; fi; sleep 1; done; echo non; }
openbox &
sleep 1

echo "== Stremio deja ouvert sans Cinoche"
flatpak run "$app" > captures/stremio-seul.log 2>&1 &
sleep 25
capture stremio-seul
sh "$cinoche"; verifier "refuse quand Stremio est deja ouvert" $? 3
flatpak kill "$app"; sleep 4

echo "== Lancement"
sh "$cinoche" > captures/cinoche.log 2>&1 &
lanceur=$!
verifier "le serveur repond" "$(attendre 30)" oui
sleep 40
capture cinoche
verifier "l'interface de Cinoche est affichee" "$(grep -qiE 'cycle|quelqu.un' captures/cinoche.txt && echo oui || echo non)" oui
xwininfo -root -tree | grep -i stremio
curl -s -X POST -H "Origin: $url" "$url/__plus/fenetre/reduire"; echo

echo "== Deuxieme lancement"
timeout 30 sh "$cinoche"; verifier "le deuxieme lancement ramene la fenetre" $? 0
verifier "Cinoche tourne toujours" "$(attendre 2)" oui

echo "== Quitter"
xdotool key ctrl+q; sleep 6
if kill -0 "$lanceur" 2>/dev/null; then verifier "tout s'arrete avec Stremio" ouvert ferme; else verifier "tout s'arrete avec Stremio" ferme ferme; fi
echo "== Journal"; tail -n 60 captures/cinoche.log
flatpak kill "$app" 2>/dev/null
exit "$rates"
