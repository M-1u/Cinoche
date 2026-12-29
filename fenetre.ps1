# Reduit, agrandit ou deplace la fenetre de Stremio. Lit un ordre par ligne ; s'arrete avec le serveur.
param([int]$Numero)
Add-Type -Namespace Plus -Name Fenetre -MemberDefinition @"
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
[DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
[DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")] public static extern short GetAsyncKeyState(int touche);
[StructLayout(LayoutKind.Sequential)] public struct Point { public int X; public int Y; }
[DllImport("user32.dll")] public static extern bool GetCursorPos(out Point p);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool ReleaseCapture();
[DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool lier);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);
[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
"@
[void][Plus.Fenetre]::SetProcessDPIAware()
Add-Type -Path (Join-Path $PSScriptRoot 'barre-des-taches.cs')

# Attend la fenetre, puis lui donne le nom, l'icone et l'identite du raccourci.
function Set-Identite {
  for ($i = 0; $i -lt 600; $i++) {
    $p = Get-Process -Id $Numero -ErrorAction SilentlyContinue
    if (-not $p) { return 'absente' }
    if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
      $commande = '"' + (Join-Path $env:SystemRoot 'System32\wscript.exe') + '" "' + (Join-Path $PSScriptRoot 'Lancer.vbs') + '"'
      try { [Cinoche.Barre]::Fenetre($p.MainWindowHandle, 'Cinoche', (Join-Path $PSScriptRoot 'logo.ico'), $commande) } catch { return 'erreur' }
      return 'ok'
    }
    Start-Sleep -Milliseconds 50
  }
  return 'absente'
}
while ($null -ne ($ordre = [Console]::In.ReadLine())) {
  $reponse = 'absente'
  $p = Get-Process -Id $Numero -ErrorAction SilentlyContinue
  if ($ordre -eq 'pret') { $reponse = 'ok' }
  elseif ($ordre -eq 'identite') { $reponse = Set-Identite }
  elseif ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
    $h = $p.MainWindowHandle
    $reponse = 'ok'
    $code = 0
    if ($ordre -eq 'reduire') { $code = 0xF020 }
    elseif ($ordre -eq 'restaurer') { if ([Plus.Fenetre]::IsIconic($h)) { $code = 0xF120 } }
    # Sans barre de titre, la fenetre est en plein ecran : c'est a Stremio d'en sortir.
    elseif (([Plus.Fenetre]::GetWindowLong($h, -16) -band 0xC00000) -ne 0xC00000) { $reponse = 'plein' }
    elseif ($ordre -eq 'deplacer') {
      # Bouton deja relache (gauche, ou droit si les boutons sont inverses) : sinon la fenetre resterait collee a la souris.
      if ((([Plus.Fenetre]::GetAsyncKeyState(1) -bor [Plus.Fenetre]::GetAsyncKeyState(2)) -band 0x8000) -ne 0) {
        $c = New-Object Plus.Fenetre+Point
        [void][Plus.Fenetre]::GetCursorPos([ref]$c)
        $ou = (($c.Y -band 0xFFFF) * 65536) + ($c.X -band 0xFFFF)
        # La page garde la souris pour elle tant que le bouton est tenu : on la lui fait lacher, sinon Windows ignore la demande.
        $moi = [Plus.Fenetre]::GetCurrentThreadId()
        $fil = [Plus.Fenetre]::GetWindowThreadProcessId($h, [IntPtr]::Zero)
        if ([Plus.Fenetre]::AttachThreadInput($moi, $fil, $true)) {
          [void][Plus.Fenetre]::ReleaseCapture()
          [void][Plus.Fenetre]::AttachThreadInput($moi, $fil, $false)
        }
        # Comme si la souris avait appuye sur la barre de titre : Windows s'occupe du reste.
        [void][Plus.Fenetre]::PostMessage($h, 0xA1, [IntPtr]2, [IntPtr]$ou)
      }
    }
    elseif ([Plus.Fenetre]::IsZoomed($h)) { $code = 0xF120 }
    else { $code = 0xF030 }
    if ($code) { [void][Plus.Fenetre]::PostMessage($h, 0x112, [IntPtr]$code, [IntPtr]::Zero) }
  }
  [Console]::Out.WriteLine($reponse)
  [Console]::Out.Flush()
}