# -*- coding: utf-8 -*-
"""
Imagen de vista previa (1200x630) de un canto, con la estetica de la
cabecera de su ficha en el cancionero.

  @file     scripts/imagen_canto.py
  @version  v3.6.14

La usa scripts/generar-enlaces-cantos.py para la etiqueta og:image de cada
pagina c/cpd-XXX.html. Copia la cabecera de la ficha (.song-header):

  - fondo con el degradado verde a 105 grados (--theme-song-header-bg-*),
  - barra vertical a la izquierda (--theme-song-header-bar-*),
  - momento liturgico arriba, en EB Garamond cursiva espaciada y verde
    claro (.song-moment-label, --theme-song-header-moment),
  - titulo en Cinzel seminegrita, color hueso (--theme-song-header-title),
    con la misma sombra suave.

TEMAS (v3.6.14)
  La imagen lleva el tema vigente del cancionero, no siempre el verde. Cada
  tema es una entrada de TEMAS: los colores son los de la cabecera de la ficha
  en ese tema (css/tokens.css; css/components/navidad.css para Navidad) y
  «adornos» es la funcion que dibuja lo suyo sobre el fondo. Que tema toca lo
  decide generar-enlaces-cantos.py. Para uno nuevo: anadir su entrada aqui y
  sus fechas alli.

MARGENES (v3.6.14)
  WhatsApp recorta la vista previa a los lados (visto el 24-dic-2026: deja
  unos 956 de los 1200 px) y se comia la primera letra del titulo. El texto
  va ahora dentro de los 860 px centrales.

Una diferencia deliberada con la ficha:

  - SIN NUMERO DE CANTO. El 57 de la ficha es la posicion en el cancionero y
    cambia cada vez que se inserta un canto antes. Si fuera en la imagen,
    cada canto nuevo regeneraria decenas de imagenes (y engordaria el repo
    con binarios) y las vistas previas ya compartidas quedarian con un
    numero viejo. El titulo y el momento, en cambio, no cambian.

Fuentes:
  - Cinzel: del base64 de js/modules/26b-cinzel-font.js, la misma que usan
    los PDF. Una sola fuente de verdad.
  - EB Garamond cursiva: scripts/fuentes/EBGaramond-Italic.ttf (Google
    Fonts, licencia OFL en OFL-EBGaramond.txt). Es variable; se usa su peso
    por defecto, 400, el mismo de la ficha. v3.6.9r2: antes el momento iba
    en Cinzel porque esta fuente no estaba en el repo; Renzo pidio la
    cursiva de la ficha.
"""
import base64
import io
import os
import random
import re

from PIL import Image, ImageDraw, ImageFilter, ImageFont

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODULO_FUENTES = os.path.join(RAIZ, "js", "modules", "26b-cinzel-font.js")
GARAMOND_CURSIVA = os.path.join(RAIZ, "scripts", "fuentes", "EBGaramond-Italic.ttf")

ANCHO, ALTO = 1200, 630

MARGEN_IZQ = 170
MARGEN_DER = 170
ANCHO_TEXTO = ANCHO - MARGEN_IZQ - MARGEN_DER

_fuentes = {}
_fondos = {}


def _bytes_fuente(variante):
    with io.open(MODULO_FUENTES, encoding="utf-8") as f:
        js = f.read()
    m = re.search(r"\b%s:\s*'([A-Za-z0-9+/=]+)'" % variante, js)
    if not m:
        raise SystemExit("No encuentro Cinzel '%s' en %s" % (variante, MODULO_FUENTES))
    return base64.b64decode(m.group(1))


def fuente(variante, tam):
    clave = (variante, tam)
    if clave not in _fuentes:
        _fuentes[clave] = ImageFont.truetype(io.BytesIO(_bytes_fuente(variante)), tam)
    return _fuentes[clave]


def garamond_cursiva(tam):
    clave = ("garamond-italic", tam)
    if clave not in _fuentes:
        f = ImageFont.truetype(GARAMOND_CURSIVA, tam)
        try:
            f.set_variation_by_axes([400])    # peso de la ficha, explicito
        except (OSError, AttributeError):
            pass                              # sin soporte de ejes: 400 ya es el defecto
        _fuentes[clave] = f
    return _fuentes[clave]


def _mezcla(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def _rgb(hexa):
    return tuple(int(hexa[i:i + 2], 16) for i in (1, 3, 5))


# -- Adornos del tema de Navidad «Noche de Belen» ---------------------------
# Los mismos de la cabecera de la ficha en css/components/navidad.css: la
# estrella (--nv-astro) y el borde de hojalata festoneada y calada.

ASTRO = [(0, -11.5), (1, -2.3), (4.4, -4.4), (2.3, -1), (11, 0), (2.3, 1), (4.4, 4.4), (1, 2.3),
         (0, 23), (-1, 2.3), (-4.4, 4.4), (-2.3, 1), (-11, 0), (-2.3, -1), (-4.4, -4.4), (-1, -2.3)]


def _adornos_navidad(lienzo):
    S = 4                                       # se dibuja a 4x y se reduce: bordes suaves

    # Cielo: pocas estrellas y tenues. Semilla fija: la imagen no cambia de
    # una corrida a otra.
    azar = random.Random(25)
    cielo = Image.new("L", (ANCHO * 2, ALTO * 2), 0)
    d = ImageDraw.Draw(cielo)
    for _ in range(70):
        x, y, r = azar.uniform(24, ANCHO), azar.uniform(0, 590), azar.choice((.8, .8, 1.1, 1.6))
        d.ellipse([(x - r) * 2, (y - r) * 2, (x + r) * 2, (y + r) * 2], fill=azar.randint(50, 135))
    lienzo.paste(_rgb("#C9D3E6"), (0, 0), cielo.resize((ANCHO, ALTO), Image.LANCZOS))

    # Estrella de Belen, arriba a la derecha y dentro de lo que WhatsApp no
    # recorta, con su resplandor.
    cx, cy, e = 968, 112, 7.6
    halo = Image.new("L", (ANCHO, ALTO), 0)
    ImageDraw.Draw(halo).ellipse([cx - 95, cy - 95, cx + 95, cy + 95], fill=85)
    lienzo.paste(_rgb("#F1D08A"), (0, 0), halo.filter(ImageFilter.GaussianBlur(48)))
    astro = Image.new("L", (ANCHO * S, ALTO * S), 0)
    ImageDraw.Draw(astro).polygon([((cx + x * e) * S, (cy + y * e) * S) for x, y in ASTRO], fill=165)
    lienzo.paste(_rgb("#F1D08A"), (0, 0), astro.resize((ANCHO, ALTO), Image.LANCZOS))

    # Borde de hojalata: arcos, base y calados.
    paso, alto = 40, 26
    tira = Image.new("RGBA", (ANCHO * S, alto * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(tira)
    oro, base, hueco = _rgb("#D4A04A"), _rgb("#A87A30"), _rgb("#152450")
    for i in range(ANCHO // paso + 1):
        x0 = i * paso
        d.ellipse([x0 * S, 1 * S, (x0 + paso) * S, 37 * S], fill=oro + (255,))
    d.rectangle([0, 19 * S, ANCHO * S, alto * S], fill=oro + (255,))
    d.rectangle([0, 23 * S, ANCHO * S, alto * S], fill=base + (255,))
    for i in range(ANCHO // paso + 2):
        for x, y, r in ((i * paso + paso / 2, 13, 3.6), (i * paso, 19, 2)):
            d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=hueco + (255,))
    tira = tira.resize((ANCHO, alto), Image.LANCZOS)
    lienzo.paste(tira, (0, ALTO - alto), tira)


# fondo: los tres colores del degradado. barra: arriba y abajo.
TEMAS = {
    "base": {
        "fondo": ("#14220E", "#1E3416", "#2A4A20"), "barra": ("#7AA858", "#5C8A3A"),
        "momento": "#B0D888", "titulo": "#ECF4DC", "marca": "#A8D080", "adornos": None,
        "pagina": ("#0E1A0C", "#CFE4BC", "#86BC63"),        # fondo, texto y enlace de c/cpd-XXX.html
    },
    "navidad": {
        "fondo": ("#0D1734", "#152450", "#20346A"), "barra": ("#F1D08A", "#C8943C"),
        "momento": "#C9D3E6", "titulo": "#FBF5E6", "marca": "#F1D08A", "adornos": _adornos_navidad,
        "pagina": ("#0A1226", "#F7EFDC", "#F1D08A"),
    },
}


def _fondo_base(tema):
    """Degradado y adornos del tema, calculados una vez y reutilizados."""
    if tema in _fondos:
        return _fondos[tema].copy()
    desde, medio, hasta = (_rgb(c) for c in TEMAS[tema]["fondo"])
    barra_desde, barra_hasta = (_rgb(c) for c in TEMAS[tema]["barra"])
    # linear-gradient(105deg, ...): direccion casi horizontal, un poco
    # inclinada. Se calcula a escala 1/4 y se amplia: el degradado es suave
    # y asi tarda una fraccion.
    import math
    w, h = ANCHO // 4, ALTO // 4
    ang = math.radians(105)
    dx, dy = math.sin(ang), -math.cos(ang)
    largo = abs(w * dx) + abs(h * dy)
    peq = Image.new("RGB", (w, h))
    px = peq.load()
    for y in range(h):
        for x in range(w):
            t = ((x - w / 2) * dx + (y - h / 2) * dy) / largo + 0.5
            t = min(1.0, max(0.0, t))
            px[x, y] = (_mezcla(desde, medio, t * 2) if t < 0.5
                        else _mezcla(medio, hasta, (t - 0.5) * 2))
    _fondo = peq.resize((ANCHO, ALTO), Image.BICUBIC)

    if TEMAS[tema]["adornos"]:
        TEMAS[tema]["adornos"](_fondo)

    # Barra vertical izquierda: 4 px en la ficha, a escala de la imagen.
    d = ImageDraw.Draw(_fondo)
    for y in range(ALTO):
        d.line([(0, y), (11, y)], fill=_mezcla(barra_desde, barra_hasta, y / (ALTO - 1)))
    _fondos[tema] = _fondo
    return _fondo.copy()


def _ancho_espaciado(texto, f, tracking):
    if not texto:
        return 0
    return sum(f.getlength(c) for c in texto) + tracking * (len(texto) - 1)


def _dibujar_espaciado(d, xy, texto, f, tracking, fill):
    x, y = xy
    for c in texto:
        d.text((x, y), c, font=f, fill=fill)
        x += f.getlength(c) + tracking


def _partir(texto, f, ancho):
    palabras, lineas, actual = texto.split(), [], ""
    for p in palabras:
        prueba = (actual + " " + p).strip()
        if f.getlength(prueba) <= ancho or not actual:
            actual = prueba
        else:
            lineas.append(actual)
            actual = p
    if actual:
        lineas.append(actual)
    return lineas


def _titulo_que_cabe(titulo):
    """Mayor tamano con el que el titulo cabe en tres lineas como maximo."""
    for tam in range(96, 47, -4):
        f = fuente("bold", tam)
        lineas = _partir(titulo, f, ANCHO_TEXTO)
        if len(lineas) <= 3 and all(f.getlength(l) <= ANCHO_TEXTO for l in lineas):
            return f, tam, lineas
    f = fuente("bold", 48)
    return f, 48, _partir(titulo, f, ANCHO_TEXTO)[:3]


def imagen(titulo, momento, tema="base"):
    """Devuelve los bytes JPEG de la vista previa del canto, en ese tema."""
    lienzo = _fondo_base(tema)
    color = {k: _rgb(TEMAS[tema][k]) for k in ("momento", "titulo", "marca")}

    # Momento como en la ficha: EB Garamond cursiva, letter-spacing .2em, en
    # mayusculas y minusculas tal cual (no en versales).
    TAM_MOM = 40
    f_mom = garamond_cursiva(TAM_MOM)
    track_mom = TAM_MOM * 0.2
    f_tit, tam_tit, lineas = _titulo_que_cabe(titulo)
    alto_linea = int(tam_tit * 1.2)           # line-height: 1.2, como en la ficha

    # Bloque momento + titulo centrado en la franja que deja libre el pie.
    alto_mom, hueco = 40, 22
    alto_bloque = alto_mom + hueco + alto_linea * len(lineas)
    zona_alta, zona_baja = 40, 500
    y0 = zona_alta + (zona_baja - zona_alta - alto_bloque) // 2

    d = ImageDraw.Draw(lienzo)
    _dibujar_espaciado(d, (MARGEN_IZQ, y0), momento, f_mom, track_mom, color["momento"])

    # Sombra del titulo (text-shadow: 0 1px 10px rgba(0,0,0,.30)), a escala.
    y_tit = y0 + alto_mom + hueco
    sombra = Image.new("L", (ANCHO, ALTO), 0)
    ds = ImageDraw.Draw(sombra)
    for i, linea in enumerate(lineas):
        ds.text((MARGEN_IZQ, y_tit + i * alto_linea + 3), linea, font=f_tit, fill=255)
    sombra = sombra.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * 0.45))
    lienzo.paste((0, 0, 0), (0, 0), sombra)

    d = ImageDraw.Draw(lienzo)
    for i, linea in enumerate(lineas):
        d.text((MARGEN_IZQ, y_tit + i * alto_linea), linea, font=f_tit, fill=color["titulo"])

    # Pie: filete fino y la firma del coro.
    y_pie = 548
    d.line([(MARGEN_IZQ, y_pie - 22), (MARGEN_IZQ + 64, y_pie - 22)], fill=_rgb(TEMAS[tema]["barra"][1]), width=2)
    f_marca = fuente("regular", 22)
    _dibujar_espaciado(d, (MARGEN_IZQ, y_pie), "CORO PACEM DEUS  \u00b7  CANCIONERO DOMINICAL",
                       f_marca, 22 * 0.18, color["marca"])

    salida = io.BytesIO()
    lienzo.save(salida, "JPEG", quality=88, optimize=True, progressive=True)
    return salida.getvalue()
