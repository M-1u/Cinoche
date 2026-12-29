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
# Clique sur un mot affiche a l'ecran.
cliquer() {
  import -window root /tmp/mots.png
  pos=$(convert /tmp/mots.png -resize 200% /tmp/mots2.png && tesseract /tmp/mots2.png - --psm 11 tsv 2>/dev/null | awk -F'\t' -v m="$1" '$12 ~ m { print int(($7 + $9 / 2) / 2), int(($8 + $10 / 2) / 2); exit }')
  if [ -z "$pos" ]; then echo "mot introuvable : $1"; return 1; fi
  # shellcheck disable=SC2086
  xdotool mousemove $pos; sleep 0.5; xdotool click 1; sleep 3
}
xdg-user-dirs-update # comme sur un vrai bureau : dossier Telechargements connu
openbox &
pulseaudio --start --exit-idle-time=-1 && pactl load-module module-null-sink >/dev/null # la machine n'a pas de carte son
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
sleep 30
capture accueil
xdotool mousemove 800 600; for _ in 1 2 3 4 5 6; do xdotool click 5; sleep 0.3; done; sleep 4
capture cinoche
verifier "l'interface de Cinoche est affichee" "$(grep -qiE 'cycle|quelqu.un' captures/cinoche.txt && echo oui || echo non)" oui
xwininfo -root -tree | grep -i stremio
curl -s -X POST -H "Origin: $url" "$url/__plus/fenetre/reduire"; echo

echo "== Sauvegarde"
telechargements=$(xdg-user-dir DOWNLOAD 2>/dev/null || echo "$HOME/Downloads")
mkdir -p "$telechargements"
xdotool mousemove 42 864 click 1; sleep 3
capture menu
cliquer '^Sauvegarde'
xdotool mousemove 678 531; sleep 0.5; xdotool click 1 # texte clair sur orange : illisible pour tesseract
sleep 3
capture sauvegarde
fichier=$(find "$HOME" -name 'Cinoche sauvegarde*.json' 2>/dev/null | head -n 1)
echo "fichier : $fichier"
verifier "la sauvegarde est enregistree" "$(grep -q '"application": "cinoche"' "$fichier" 2>/dev/null && echo oui || echo non)" oui

echo "== Deuxieme lancement"
timeout 30 sh "$cinoche"; verifier "le deuxieme lancement ramene la fenetre" $? 0
verifier "Cinoche tourne toujours" "$(attendre 2)" oui

echo "== Quitter"
xdotool key ctrl+q; sleep 6
if kill -0 "$lanceur" 2>/dev/null; then verifier "tout s'arrete avec Stremio" ouvert ferme; else verifier "tout s'arrete avec Stremio" ferme ferme; fi
echo "== Lecture d'une video"
ffmpeg -loglevel error -f lavfi -i testsrc=size=1280x720:rate=25 -f lavfi -i sine -t 120 -c:v libx264 -pix_fmt yuv420p -c:a aac /tmp/essai.mp4
(cd /tmp && python3 -m http.server 8099 >/dev/null 2>&1) &
flatpak run --filesystem="$HOME/.local/share/cinoche:ro" --command=node "$app" "$HOME/.local/share/cinoche/serveur.js" > captures/lecture.log 2>&1 &
attendre 20
adresse=$(node -e 'console.log(encodeURIComponent(require("zlib").deflateSync(JSON.stringify({ url: "http://127.0.0.1:8099/essai.mp4", name: "Essai" })).toString("base64")))')
flatpak run "$app" --url="$url/#/player/$adresse" >> captures/lecture.log 2>&1 &
sleep 15
capture video
sleep 5
capture video-suite
xdotool mousemove 800 450 click --delay 100 1; sleep 1; xdotool click 1; sleep 1; xdotool key p; sleep 3
capture lecteur
verifier "le panneau Lecteur+ s'ouvre" "$(grep -q 'Lecteur+' captures/lecteur.txt && echo oui || echo non)" oui
grep -vE 'force-media-title|^ +at ' captures/lecture.log | tail -n 30
flatpak kill "$app"; sleep 4
echo "== La meme video dans le Stremio d'origine, pour comparer"
flatpak run "$app" --url="http://127.0.0.1:11470/proxy/d=https%3A%2F%2Fweb.stremio.com/#/player/$adresse" > captures/origine.log 2>&1 &
sleep 20
capture video-origine
if grep -qi 'failed to load' captures/video-origine.txt; then origine=echec; else origine=lit; fi
if grep -qi 'failed to load' captures/video.txt captures/video-suite.txt; then ici=echec; else ici=lit; fi
if [ "$origine" = echec ]; then echo "NON VERIFIE la lecture : cette machine ne lit pas la video, meme avec le Stremio d'origine"
else verifier "Cinoche lit la video comme le Stremio d'origine" "$ici" "$origine"; fi
echo "== Images"
for i in captures/*.png; do echo "IMAGE $(basename "$i" .png) $(convert "$i" -resize 1000x -quality 55 jpg:- | base64 -w 0)"; done
echo "== Journal"; tail -n 60 captures/cinoche.log
flatpak kill "$app" 2>/dev/null
exit "$rates"
