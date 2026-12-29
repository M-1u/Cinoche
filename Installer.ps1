# Copie Cinoche dans le dossier personnel et ajoute un raccourci sur le Bureau.
# Stremio et son raccourci d'origine ne sont pas touches. Avec -Desinstaller : retire les deux.
param([switch]$Desinstaller)
$ErrorActionPreference = 'Stop'
$cible = Join-Path $env:USERPROFILE 'Cinoche'
$raccourci = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Cinoche.lnk'
if ((Test-Path $cible) -and -not (Test-Path (Join-Path $cible 'serveur.js'))) {
    throw "Le dossier $cible existe deja et contient autre chose. Rien n'a ete modifie."
}
$fichiers = 'serveur.js', 'catalogues.js', 'fenetre.ps1', 'barre-des-taches.cs', 'Lancer.vbs', 'logo.ico', 'LICENSE'

if ($Desinstaller) {
    if ($PSScriptRoot -eq $cible) { throw "Lance la desinstallation depuis le dossier telecharge, pas depuis $cible." }
    if (Get-CimInstance Win32_Process -Filter "Name='stremio-shell-ng.exe'" | Where-Object { $_.CommandLine -match '127\.0\.0\.1:11480' }) { throw "Cinoche est ouvert. Quitte-le d'abord." }
    # Seulement ce que l'installation a pose.
    foreach ($f in $fichiers) { Remove-Item (Join-Path $cible $f) -Force -ErrorAction SilentlyContinue }
    Remove-Item (Join-Path $cible 'modules') -Recurse -Force -ErrorAction SilentlyContinue
    if ((Test-Path $cible) -and -not (Get-ChildItem $cible -Force)) { Remove-Item $cible }
    Remove-Item $raccourci -Force -ErrorAction SilentlyContinue
    return "Cinoche est desinstalle. Stremio reste en place."
}

if (-not (Test-Path (Join-Path $env:LOCALAPPDATA 'Programs\Stremio\stremio-shell-ng.exe'))) {
    throw "Stremio 5 est introuvable. Installe-le depuis https://www.stremio.com/downloads puis recommence."
}
New-Item -ItemType Directory -Force (Join-Path $cible 'modules') | Out-Null
foreach ($f in $fichiers) { Copy-Item (Join-Path $PSScriptRoot $f) $cible -Force }
Copy-Item (Join-Path $PSScriptRoot 'modules\*') (Join-Path $cible 'modules') -Force
# Fichiers venus d'Internet : sans cela, Windows redemanderait confirmation a chaque lancement.
Get-ChildItem $cible -Recurse -File | Unblock-File

$lien = (New-Object -ComObject WScript.Shell).CreateShortcut($raccourci)
$lien.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
$lien.Arguments = '"' + (Join-Path $cible 'Lancer.vbs') + '"'
$lien.WorkingDirectory = $cible
$lien.IconLocation = (Join-Path $cible 'logo.ico') + ',0'
$lien.Description = 'Cinoche, base sur Stremio'
$lien.Save()
Add-Type -Path (Join-Path $PSScriptRoot 'barre-des-taches.cs')
[Cinoche.Barre]::Raccourci($raccourci)
"Cinoche est installe dans $cible. Lance-le avec le raccourci du Bureau."
