// Donne la meme identite Windows au raccourci et a la fenetre : la barre des taches n'affiche alors qu'une seule icone.
// Compile a la volee par Installer.ps1 (raccourci) et fenetre.ps1 (fenetre). C# 5, pour PowerShell 5.1.
using System;
using System.Runtime.InteropServices;

namespace Cinoche {
  [StructLayout(LayoutKind.Sequential, Pack = 4)]
  public struct Cle { public Guid Famille; public uint Numero; }

  [StructLayout(LayoutKind.Sequential)]
  public struct Valeur { public ushort Type; public ushort R1, R2, R3; public IntPtr P; public IntPtr P2; }

  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IPropertyStore {
    void GetCount(out uint n);
    void GetAt(uint i, out Cle c);
    void GetValue(ref Cle c, out Valeur v);
    void SetValue(ref Cle c, ref Valeur v);
    void Commit();
  }

  public static class Barre {
    public const string Identite = "Cinoche.BaseSurStremio";
    static readonly Guid Famille = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"); // System.AppUserModel

    [DllImport("shell32.dll", PreserveSig = false)]
    static extern void SHGetPropertyStoreForWindow(IntPtr h, ref Guid id, out IPropertyStore s);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHGetPropertyStoreFromParsingName(string chemin, IntPtr contexte, int options, ref Guid id, out IPropertyStore s);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr LoadImage(IntPtr module, string nom, uint type, int l, int h, uint options);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint options, uint ms, out IntPtr r);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, string l, uint options, uint ms, out IntPtr r);

    static void Ecrire(IPropertyStore s, uint numero, string texte) {
      Cle c = new Cle(); c.Famille = Famille; c.Numero = numero;
      Valeur v = new Valeur(); v.Type = 31; v.P = Marshal.StringToCoTaskMemUni(texte);
      try { s.SetValue(ref c, ref v); } finally { Marshal.FreeCoTaskMem(v.P); }
    }

    public static void Raccourci(string chemin) {
      Guid id = typeof(IPropertyStore).GUID; IPropertyStore s;
      SHGetPropertyStoreFromParsingName(chemin, IntPtr.Zero, 2, ref id, out s);
      Ecrire(s, 5, Identite);
      s.Commit();
      Marshal.ReleaseComObject(s);
    }

    // Commande, nom et icone servent si on epingle la fenetre elle-meme. L'identite se pose en dernier.
    public static void Fenetre(IntPtr h, string nom, string icone, string commande) {
      Guid id = typeof(IPropertyStore).GUID; IPropertyStore s;
      SHGetPropertyStoreForWindow(h, ref id, out s);
      Ecrire(s, 2, commande);
      Ecrire(s, 3, icone + ",0");
      Ecrire(s, 4, nom);
      Ecrire(s, 5, Identite);
      s.Commit();
      Marshal.ReleaseComObject(s);
      IntPtr r;
      // L'icone reste valable tant que ce programme tourne, donc aussi longtemps que la fenetre.
      SendMessageTimeout(h, 0x80, new IntPtr(1), LoadImage(IntPtr.Zero, icone, 1, 48, 48, 0x10), 2, 2000, out r);
      SendMessageTimeout(h, 0x80, IntPtr.Zero, LoadImage(IntPtr.Zero, icone, 1, 24, 24, 0x10), 2, 2000, out r);
      SendMessageTimeout(h, 0x0C, IntPtr.Zero, nom, 2, 2000, out r);
    }
  }
}
