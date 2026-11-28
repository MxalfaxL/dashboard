"""Disegna le icone di Dashboard: tre colonne che salgono (bianca, blu, arancio) su fondo nero.

Uso:  python3 strumenti/disegna_icone.py        (dalla cartella del progetto)
Se cambiano, alza il ?v= delle icone in index.html e manifest.webmanifest.
"""
from pathlib import Path
from PIL import Image, ImageDraw

FONDO, BIANCO, BLU, ARANCIO = "#0b0b0b", "#fcfcfb", "#2a78d6", "#eb6834"
BARRE = [((7.5, 16, 12, 24), BIANCO), ((13.75, 12, 18.25, 24), BLU), ((20, 8, 24.5, 24), ARANCIO)]   # su una griglia di 32


def icona(lato, raggio_fondo=0.0, trasparente=False):
    k = 4                                    # si disegna in grande e si rimpicciolisce: bordi puliti
    n = lato * k
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0) if trasparente else FONDO)
    d = ImageDraw.Draw(img)
    u = n / 32
    if trasparente:
        d.rounded_rectangle((0, 0, n - 1, n - 1), radius=raggio_fondo * n, fill=FONDO)
    for (x0, y0, x1, y1), colore in BARRE:
        d.rounded_rectangle((x0 * u, y0 * u, x1 * u, y1 * u), radius=2 * u, fill=colore)
    return img.resize((lato, lato), Image.LANCZOS)


if __name__ == "__main__":
    qui = Path(__file__).resolve().parent.parent
    for lato in (180, 192, 512):
        icona(lato).convert("RGB").save(qui / f"icona-{lato}.png")
    icona(1024, raggio_fondo=0.225, trasparente=True).save(qui / "strumenti" / "icona-grande.png")   # per l'app sul desktop
    print("icone scritte")
