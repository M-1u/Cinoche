' Lance Stremio avec les modules de Cinoche, sans fenetre de console.
Option Explicit
Dim sh, fso, ici, stremio, runtime, wmi, p, code, ligne
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
ici = fso.GetParentFolderName(WScript.ScriptFullName)
stremio = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Stremio\stremio-shell-ng.exe")
runtime = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Stremio\stremio-runtime.exe")

If Not fso.FileExists(stremio) Or Not fso.FileExists(runtime) Then
  MsgBox "Stremio est introuvable sur ce PC. Installe-le depuis stremio.com, puis relance Cinoche.", 48, "Cinoche"
  WScript.Quit 1
End If

Set wmi = GetObject("winmgmts:\\.\root\cimv2")
For Each p In wmi.ExecQuery("SELECT CommandLine FROM Win32_Process WHERE Name='stremio-shell-ng.exe'")
  ligne = p.CommandLine & ""
  If InStr(ligne, "--webui-url=http://127.0.0.1:11480/") > 0 Then
    On Error Resume Next ' fenetre reduite : on la rouvre
    Set p = CreateObject("MSXML2.ServerXMLHTTP.6.0")
    p.setTimeouts 2000, 2000, 3000, 3000
    p.open "POST", "http://127.0.0.1:11480/__plus/fenetre/restaurer", False
    p.setRequestHeader "Origin", "http://127.0.0.1:11480"
    p.send
    On Error GoTo 0
    sh.Run """" & stremio & """", 1, False ' deja ouverte : Stremio ramene sa fenetre devant
  Else
    MsgBox "Stremio est deja ouvert sans Cinoche." & vbCrLf & vbCrLf & "Quitte-le d'abord (clic droit sur son icone pres de l'horloge, puis Quitter), et relance Cinoche.", 64, "Cinoche"
  End If
  WScript.Quit 0
Next

code = sh.Run("""" & runtime & """ """ & ici & "\serveur.js"" """ & stremio & """", 0, True)
If code = 2 Then MsgBox "Un autre programme utilise deja le port 11480. Redemarre le PC puis reessaie.", 48, "Cinoche"
