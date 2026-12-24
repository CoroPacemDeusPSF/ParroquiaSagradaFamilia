# -*- coding: utf-8 -*-
"""
Genera una pagina de enlace por canto, para que al compartirlo la vista previa
diga de que canto se trata.

  @file     scripts/generar-enlaces-cantos.py
  @version  v3.6.14

  v3.6.14: la vista previa sigue el tema vigente del cancionero (Navidad, o el
  verde de todo el ano). La fecha es la de Lima y los rangos salen del modulo
  del tema: no hay una lista mas que mantener. El momento de los cantos de
  Navidad lleva ahora el suyo («Navidad · Salida»), como en la ficha.

  v3.6.9r1: cada canto tiene ademas su propia imagen de vista previa
  (c/img/cpd-XXX.jpg) con el titulo al estilo de su ficha, en lugar de la
  imagen generica del cancionero. Ver scripts/imagen_canto.py.

── POR QUE HACE FALTA ─────────────────────────────────────────────────────

El boton de compartir de cada canto copiaba dominical.html#d57. Eso nunca
podia mostrar el canto en la vista previa de WhatsApp, Telegram o Facebook:

  - lo que va despues de # no llega al servidor, asi que para el robot que
    arma la vista previa todos los enlaces de cantos son la misma pagina;
  - ese robot no ejecuta JavaScript: solo lee las etiquetas <meta> fijas del
    HTML, y las de dominical.html hablan del cancionero entero.

GitHub Pages no tiene servidor que pueda cambiar esas etiquetas segun el
canto. Lo que si puede es servir un archivo distinto por canto. Por eso cada
canto tiene su pagina c/cpd-XXX.html con sus propias og:title y
og:description; el robot lee eso, y la persona que abre el enlace es enviada
al canto dentro del cancionero.

El envio se hace con JavaScript y NO con <meta http-equiv="refresh">: algunos
robots (Facebook) siguen el refresh y terminarian leyendo las etiquetas
genericas de dominical.html, que es justo lo que se quiere evitar.

── QUIEN LO CORRE ─────────────────────────────────────────────────────────

Nadie a mano. El workflow .github/workflows/enlaces-cantos.yml lo ejecuta en
GitHub cada vez que llega a main un cambio en data/songs.json (o en este
guion), y si las paginas cambian las sube el mismo. Asi un canto nuevo tiene
su vista previa aunque nadie se acuerde de este archivo. En los meses en que
cambia el tema corre ademas cada madrugada: el dia que empieza o termina
rehace las imagenes; los demas no encuentra nada que cambiar.

Correrlo en local solo hace falta para probar:

    python scripts/generar-enlaces-cantos.py
    python scripts/generar-enlaces-cantos.py --fecha 2027-01-11   (simula ese dia)

Reescribe todas las paginas (es idempotente) y avisa de las que sobran si un
canto dejara de existir; no borra nada por su cuenta.

Si alguien comparte un canto cuya pagina aun no existe (el minuto que tarda
el workflow, o si fallara), 404.html lo detecta y lleva igual al canto: el
enlace nunca se rompe, solo la vista previa saldria generica.
"""
import datetime
import html
import io
import json
import hashlib
import os
import re
import sys

import imagen_canto  # scripts/imagen_canto.py — la imagen de vista previa (v3.6.9r1)

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SONGS = os.path.join(RAIZ, "data", "songs.json")
SALIDA = os.path.join(RAIZ, "c")
SALIDA_IMG = os.path.join(SALIDA, "img")

SITIO = "https://coropacemdeuspsf.github.io/ParroquiaSagradaFamilia"
LARGO_MAX = 150  # las vistas previas cortan la descripcion hacia aqui

# Subir este numero si cambia el diseno de la imagen: entra en el ?v= de
# og:image, y una URL nueva obliga a WhatsApp y compania a bajarla otra vez.
DISENO_IMAGEN = "3"   # 3 (v3.6.14): temas, y margenes a salvo del recorte de WhatsApp

# Temas de temporada: nombre en imagen_canto.TEMAS y modulo que dice, en su
# lista RANGOS, desde que dia y hasta cual esta activo. Fuera de ellos, «base».
TEMAS_CON_FECHA = [("navidad", os.path.join(RAIZ, "js", "modules", "40-navidad.js"))]


def hoy_en_lima():
    """AAAA-MM-DD en Lima (UTC-5 todo el ano): GitHub corre en UTC."""
    lima = datetime.timezone(datetime.timedelta(hours=-5))
    return datetime.datetime.now(lima).strftime("%Y-%m-%d")


def tema_vigente(fecha):
    for tema, modulo in TEMAS_CON_FECHA:
        with io.open(modulo, encoding="utf-8") as f:
            m = re.search(r"\bRANGOS\s*=\s*(\[\[.*?\]\]);", f.read(), re.S)
        rangos = re.findall(r"'(\d{4}-\d\d-\d\d)'\s*,\s*'(\d{4}-\d\d-\d\d)'", m.group(1)) if m else []
        if not rangos:
            raise SystemExit("No encuentro las fechas del tema «%s» (RANGOS) en %s" % (tema, modulo))
        if any(desde <= fecha <= hasta for desde, hasta in rangos):
            return tema
    return "base"


def texto_plano(fragmento):
    sin_tags = re.sub(r"<[^>]+>", " ", fragmento)
    return " ".join(html.unescape(sin_tags).split())


# Lo que no es un verso y no debe salir en la vista previa (v3.6.12r4):
#   - las notas tecnicas de la letra, <p class="song-note ...">: «Tonalidad:
#     MIm (+3)», «Capo +1», el nombre de quien arreglo el canto. Seis cantos
#     abrian su vista previa con una de ellas en lugar del primer verso.
#   - un verso que es solo tarareo («Mmmm Mmmm», cpd-168): se canta, pero en
#     una vista previa parece un error.
NOTA_RE = re.compile(r'<p[^>]*class="[^"]*\bsong-note\b[^"]*"[^>]*>.*?</p>', re.S)
TARAREO_RE = re.compile(r"^(?:m{2,}[\s,.…]*)+$", re.I)


def primeras_lineas(body_html, cuantas=2):
    """Primeros versos de la letra (los <p> de la primera estrofa o coro)."""
    sin_notas = NOTA_RE.sub("", body_html)
    lineas = [texto_plano(p) for p in re.findall(r"<p[^>]*>(.*?)</p>", sin_notas, re.S)]
    lineas = [l for l in lineas if l and not TARAREO_RE.match(l)]
    return lineas[:cuantas]


def momento_legible(canto):
    """«Ofertorio», o «Navidad · Ofertorio» si la seccion se divide en momentos."""
    partes = [canto["moment"], canto.get("submoment")]
    return " · ".join(p.replace("✦", "").strip() for p in partes if p)


def descripcion(canto):
    momento = momento_legible(canto)
    versos = primeras_lineas(canto.get("body_html", ""))
    cierre = "Cancionero del Coro Pacem Deus"
    if not versos:
        return "%s · %s" % (momento, cierre)
    # Sin la coma o el punto y coma con que suele terminar un verso: dentro
    # de las comillas queda como una frase cortada a medias.
    cita = " / ".join(versos).rstrip(" ,;:")
    fijo = len(momento) + len(cierre) + 10
    if len(cita) + fijo > LARGO_MAX:
        cita = cita[:max(20, LARGO_MAX - fijo)].rstrip(" ,;:/") + "…"
    return "%s · «%s» · %s" % (momento, cita, cierre)


PLANTILLA = """<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<!-- Generado por scripts/generar-enlaces-cantos.py a partir de data/songs.json.
     No editar a mano: se sobrescribe. -->
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{titulo} — Coro Pacem Deus</title>
<meta name="description" content="{desc}">
<meta name="robots" content="noindex">
<meta property="og:type" content="music.song">
<meta property="og:site_name" content="Coro Pacem Deus">
<meta property="og:locale" content="es_PE">
<meta property="og:title" content="{titulo}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{imagen}">
<meta property="og:image:secure_url" content="{imagen}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Coro Pacem Deus — {titulo}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{titulo}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{imagen}">
<link rel="canonical" href="{url}">
<script>location.replace({destino_js});</script>
<style>
  html, body {{ margin: 0; height: 100%; background: {pag_fondo}; color: {pag_texto};
    font-family: Georgia, 'Times New Roman', serif; }}
  main {{ min-height: 100%; display: flex; flex-direction: column;
    align-items: center; justify-content: center; text-align: center; padding: 0 1.5rem; }}
  p {{ margin: .4rem 0; }}
  a {{ color: {pag_enlace}; }}
</style>
</head>
<body>
<main>
  <p>{momento}</p>
  <p><strong>{titulo}</strong></p>
  <p><a href="{destino}">Abrir el canto en el cancionero</a></p>
</main>
</body>
</html>
"""


def escribir_imagen(canto, tema):
    """Escribe c/img/cpd-XXX.jpg y devuelve su URL publica con ?v=.

    Solo reescribe el archivo si los bytes cambian: Pillow genera el mismo
    JPEG para el mismo titulo, momento y tema, asi que un canto que no cambio
    no produce diferencias en git. Y al volver a un tema ya usado, git
    reconoce los mismos bytes y el repositorio no engorda otra vez.
    """
    momento = momento_legible(canto)
    datos = imagen_canto.imagen(canto["title"], momento, tema)
    ruta = os.path.join(SALIDA_IMG, canto["cpd"] + ".jpg")
    previo = None
    if os.path.exists(ruta):
        with open(ruta, "rb") as f:
            previo = f.read()
    if previo != datos:
        with open(ruta, "wb") as f:
            f.write(datos)
    firma = hashlib.sha1(("%s|%s|%s|%s" % (DISENO_IMAGEN, tema, canto["title"], momento))
                         .encode("utf-8")).hexdigest()[:8]
    return "%s/c/img/%s.jpg?v=%s" % (SITIO, canto["cpd"], firma)


def pagina(canto, url_imagen, tema):
    cpd, did = canto["cpd"], canto["did"]
    titulo = html.escape(canto["title"], quote=True)
    destino = "../cancioneros/dominical.html#" + did
    fondo, texto, enlace = imagen_canto.TEMAS[tema]["pagina"]
    return PLANTILLA.format(
        pag_fondo=fondo,
        pag_texto=texto,
        pag_enlace=enlace,
        titulo=titulo,
        desc=html.escape(descripcion(canto), quote=True),
        url="%s/c/%s.html" % (SITIO, cpd),
        imagen=html.escape(url_imagen, quote=True),
        destino=html.escape(destino, quote=True),
        destino_js=json.dumps(destino),
        momento=html.escape(momento_legible(canto), quote=True),
    )


def main():
    fecha = hoy_en_lima()
    if "--fecha" in sys.argv:
        fecha = sys.argv[sys.argv.index("--fecha") + 1]
        datetime.date.fromisoformat(fecha)      # una fecha mal escrita se dice aqui
    tema = tema_vigente(fecha)
    print("Tema del %s: %s" % (fecha, tema))
    with io.open(SONGS, encoding="utf-8") as f:
        cantos = json.load(f)
    os.makedirs(SALIDA_IMG, exist_ok=True)

    esperados = set()
    for canto in cantos:
        nombre = canto["cpd"] + ".html"
        esperados.add(nombre)
        url_imagen = escribir_imagen(canto, tema)
        with io.open(os.path.join(SALIDA, nombre), "w", encoding="utf-8", newline="\n") as f:
            f.write(pagina(canto, url_imagen, tema))

    sobran = sorted(n for n in os.listdir(SALIDA) if n.endswith(".html") and n not in esperados)
    sobran += sorted("img/" + n for n in os.listdir(SALIDA_IMG)
                     if n.endswith(".jpg") and n[:-4] + ".html" not in esperados)
    print("%d paginas e imagenes escritas en c/" % len(esperados))
    if sobran:
        print("Sobran %d (cantos que ya no existen; borrarlas a mano si corresponde):" % len(sobran))
        for n in sobran:
            print("   c/" + n)


if __name__ == "__main__":
    main()
