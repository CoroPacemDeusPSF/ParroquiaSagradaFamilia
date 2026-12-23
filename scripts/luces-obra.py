# -*- coding: utf-8 -*-
"""
Localiza las luces pintadas en un fondo de portada para poder encenderlas y
apagarlas una por una en la pagina (js/modules/42-luces-vivas.js).

  @file     scripts/luces-obra.py
  @version  v3.6.13

  python scripts/luces-obra.py 2026-12-25 [2027-01-03 ...]
  python scripts/luces-obra.py                     todas las que tengan "luces"
  python scripts/luces-obra.py 2026-12-25 --ver C:/carpeta    deja pruebas

── LA IDEA ───────────────────────────────────────────────────────────────

Una imagen no tiene interruptores. Lo que se hace es pintar una SEGUNDA
version con las luces apagadas (cielo liso donde habia una estrella, vano
oscuro donde habia una ventana encendida) y pasarla por el MISMO montaje que
la primera, compone() y pon_velo() de montar-obra.py. Las dos salen identicas salvo en las
luces, asi que un parche de la apagada puesto encima de la encendida la apaga,
y a media transparencia la atenua. No hay que recolorear nada en el navegador
ni adivinar el tono de la pared.

De la version apagada solo se guarda lo que cambia: un parche por luz, con
transparencia, todos juntos en un WEBP de pocos KB, y la posicion de cada una.
Cada pixel es de UNA sola luz (la mas cercana), asi que apagar una ventana no
toca a la de al lado aunque sus resplandores se pisen.

── ENTRADA ───────────────────────────────────────────────────────────────

En img/liturgico/obras.json, dentro de la entrada de la fecha y solo para
imagenes propias ("local"). Poligonos en pixeles del ORIGINAL:

  "luces": {
    "cielo":  [[x, y], ...],            donde buscar estrellas
    "pueblo": [[x, y], ...],            donde buscar ventanas encendidas
    "llamas": [[x, y, rx, ry], ...],    fuegos: el resplandor que tiembla
    "umbral": 34                        opcional: cuanto debe destacar un punto
                                        del cielo (0..255) para ser estrella
  }

El poligono hace falta: un brillo en una barba tambien es un punto claro.

── SALIDA ────────────────────────────────────────────────────────────────

  img/liturgico/luces/FECHA-desktop.webp y -mobile.webp
  img/liturgico/luces.json
    { "FECHA": { "desktop": {
        "medida": [ancho, alto],        del fondo montado
        "caja":   [x, y, w, h],         zona que ocupan las luces en ese fondo
        "estrellas": [[x, y, w, h, sx, sy, fuerza, cx, cy], ...],
        "ventanas":  [[x, y, w, h, sx, sy], ...],
        "llamas":    [[x, y, w, h, sx, sy], ...] } } }
    x, y, w, h: rectangulo del parche en el fondo. sx, sy: donde esta en el
    WEBP. fuerza: 0..1, cuanto destaca la estrella en el cielo; 1 solo la
    principal. cx, cy: su centro real dentro del parche, que casi nunca es la
    mitad del rectangulo.

montar-obra.py llama a este guion al remontar una fecha con "luces", y borra
las de una fecha que deja de tenerlas: unas luces de otra imagen encima de la
nueva serian manchas.
"""
import importlib.util, json, os, sys

from PIL import Image

try:
    import cv2
    import numpy as np
except ImportError:             # montar-obra.py puede quitar luces sin ellas
    cv2 = None

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR_IMG = os.path.join(RAIZ, "img", "liturgico")
DIR_LUCES = os.path.join(DIR_IMG, "luces")
SALIDA = os.path.join(DIR_IMG, "luces.json")

_esp = importlib.util.spec_from_file_location(
    "montar_obra", os.path.join(os.path.dirname(os.path.abspath(__file__)), "montar-obra.py"))
montar = importlib.util.module_from_spec(_esp)
_esp.loader.exec_module(montar)


# ── Deteccion, sobre el original ──────────────────────────────────────────

def _zona(forma, puntos):
    m = np.zeros(forma, np.uint8)
    if puntos:
        cv2.fillPoly(m, [np.array(puntos, np.int32)], 255)
    return m


def _luz(rgb):
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def estrellas(rgb, poligono, umbral=34):
    """Puntos claros del cielo. Devuelve [(x, y, radio, fuerza)] y su mascara."""
    zona = _zona(rgb.shape[:2], poligono)
    # Dentro del poligono, solo lo que es cielo: azul una vez quitados los
    # puntos. Se encoge un poco para no tocar el borde de las figuras.
    base = cv2.medianBlur(rgb, 21)
    r, b = base[..., 0].astype(int), base[..., 2].astype(int)
    cielo = ((b - r > 18) & (b > 35) & (zona > 0)).astype(np.uint8) * 255
    cielo = cv2.morphologyEx(cielo, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    cielo = cv2.erode(cielo, np.ones((15, 15), np.uint8))

    resalte = np.clip(_luz(rgb.astype(np.float32)) - _luz(base.astype(np.float32)), 0, 255)
    resalte[cielo == 0] = 0

    lista, mascara = [], np.zeros(rgb.shape[:2], np.uint8)
    n, etiquetas, medidas, centros = cv2.connectedComponentsWithStats((resalte > umbral * 0.41).astype(np.uint8), connectivity=8)
    for i in range(1, n):
        x, y, w, h, area = medidas[i]
        trozo = np.where(etiquetas[y:y + h, x:x + w] == i, resalte[y:y + h, x:x + w], 0)
        pico = float(trozo.max())
        if pico < umbral or area < 2:
            continue
        # Centro por peso: con 3 px de estrella, medio pixel se nota.
        yy, xx = np.mgrid[y:y + h, x:x + w]
        cx, cy = float((xx * trozo).sum() / trozo.sum()), float((yy * trozo).sum() / trozo.sum())
        radio = max(1.2, (area / np.pi) ** 0.5)
        lista.append((cx, cy, radio, min(1.0, pico / 190.0)))
        cv2.circle(mascara, (int(round(cx)), int(round(cy))), int(np.ceil(radio * 1.7 + 2)), 255, -1)
        mascara[y:y + h, x:x + w][etiquetas[y:y + h, x:x + w] == i] = 255
    mascara = cv2.dilate(mascara, np.ones((3, 3), np.uint8))
    # La estrella principal es la MAYOR, no la de pico mas alto: su propio
    # resplandor sube la mediana de alrededor y le resta fuerza. Solo ella
    # lleva 1.0; con eso la reconoce el modulo 42, que no la apaga.
    if lista:
        grande = max(range(len(lista)), key=lambda i: lista[i][2])
        lista = [(x, y, r, 1.0 if i == grande else min(0.97, f)) for i, (x, y, r, f) in enumerate(lista)]
    return lista, mascara


def ventanas(rgb, poligono):
    """Vanos encendidos: manchas calidas y claras. Devuelve [(x, y, w, h)], el
    vano (lo que al apagarse queda como hueco oscuro) y el halo (lo que se
    rellena con la pared)."""
    zona = _zona(rgb.shape[:2], poligono)
    r, g, b = (rgb[..., i].astype(int) for i in range(3))
    nucleo = ((r > 128) & (r - b > 42) & (r >= g) & (zona > 0)).astype(np.uint8)
    # Dos hojas de la misma ventana se encienden juntas.
    junta = cv2.morphologyEx(nucleo, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    lista, halo, vano = [], np.zeros_like(nucleo), np.zeros_like(nucleo)
    luz = _luz(rgb.astype(np.float32))
    n, etiquetas, medidas, _ = cv2.connectedComponentsWithStats(junta, connectivity=8)
    for i in range(1, n):
        x, y, w, h, area = medidas[i]
        if area < 3:
            continue
        lista.append((int(x), int(y), int(w), int(h)))
        # Poco margen: con mas, el relleno alcanza el cielo por encima de la
        # azotea y la casa pierde un trozo de tejado al apagarse.
        crece = 2 + int(round(min(w, h) * 0.3))
        uno = (etiquetas == i).astype(np.uint8)
        # El centro casi blanco no pasa el filtro de color: se rellena.
        bordes = cv2.findContours(uno, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]
        cv2.drawContours(uno, bordes, -1, 1, -1)
        # Hueco es solo lo mas claro; la pared ambar de alrededor es pared.
        vano[(uno > 0) & (luz > 0.72 * luz[uno > 0].max())] = 1
        halo |= cv2.dilate(uno, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * crece + 1, 2 * crece + 1)))
    halo[zona == 0] = 0
    return lista, vano, halo * 255


# ── La version apagada ────────────────────────────────────────────────────

def apaga(rgb, luces):
    """Pinta el original sin luces. Devuelve la imagen y las listas."""
    sale = rgb.copy()
    lis_e, m_e = estrellas(rgb, luces.get("cielo"), luces.get("umbral", 34))
    if lis_e:
        sale = cv2.inpaint(sale, m_e, 4, cv2.INPAINT_TELEA)

    lis_v, vano, halo = ventanas(rgb, luces.get("pueblo"))
    if lis_v:
        # El relleno sale solo de la pared: si la ventana roza una figura, se
        # tapa tambien una banda de ella mientras se calcula, porque si no su
        # borde iluminado se colaria en la pared.
        fuera = cv2.bitwise_not(_zona(rgb.shape[:2], luces["pueblo"]))
        banda = cv2.bitwise_and(fuera, cv2.dilate(halo, np.ones((31, 31), np.uint8)))
        pared = cv2.inpaint(sale, cv2.bitwise_or(halo, banda), 4, cv2.INPAINT_TELEA)
        pared[halo == 0] = sale[halo == 0]
        # Un vano sin luz no es pared: es un hueco mas oscuro que ella.
        hueco = cv2.GaussianBlur(vano.astype(np.float32), (0, 0), 0.8)[..., None]
        sale = (pared * (1 - 0.52 * hueco)).astype(np.uint8)

    lis_f = []
    for x, y, rx, ry in luces.get("llamas", []):
        # El fuego no se apaga: baja. Se oscurece su resplandor en elipse.
        yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
        d = np.sqrt(((xx - x) / float(rx)) ** 2 + ((yy - y) / float(ry)) ** 2)
        k = np.clip(1 - d, 0, 1)
        k = (k * k * (3 - 2 * k))[..., None]
        sale = np.clip(sale * (1 - 0.42 * k), 0, 255).astype(np.uint8)
        lis_f.append((x - rx, y - ry, 2 * rx, 2 * ry))
    return sale, lis_e, lis_v, lis_f


# ── Del original al fondo montado ─────────────────────────────────────────

def geometria(ancho, alto, variante, foco_x):
    """La misma cuenta que hace monta(): escala en x, en y, y desplazamiento."""
    W, H = montar.ENTREGA[variante]
    aspecto = ancho / float(alto)
    if variante == "desktop" or aspecto <= 0.9:
        k = max(W / float(ancho), H / float(alto))
        w, h = max(1, int(ancho * k)), max(1, int(alto * k))
        return w / float(ancho), h / float(alto), -((w - W) // 2), -((h - H) // 2)
    w = 2 * W
    h = max(1, int(w / aspecto))
    centro = max(0.25, min(0.75, float(foco_x)))
    x = max(-(w - W), min(0, -int(round(centro * w - W / 2.0))))
    y = max(int(H * 0.02), (int(H * 0.74) - h) // 2)
    return w / float(ancho), h / float(alto), x, y


def reparte(piezas, ancho=256):
    """Coloca los parches en filas, los altos primero. Devuelve las posiciones
    y la medida de la hoja."""
    orden = sorted(range(len(piezas)), key=lambda i: (-piezas[i][3], -piezas[i][2], i))
    ancho = max([ancho] + [p[2] + 1 for p in piezas])
    sitio, x, y, fila = [None] * len(piezas), 0, 0, 0
    for i in orden:
        w, h = piezas[i][2], piezas[i][3]
        if x + w > ancho:
            x, y, fila = 0, y + fila + 1, 0        # 1 px de aire entre parches
        sitio[i] = (x, y)
        x += w + 1
        fila = max(fila, h)
    return sitio, (ancho, y + fila)


def genera(clave, entrada, ver=None):
    if cv2 is None:
        raise RuntimeError("faltan opencv-python y numpy para rehacer sus luces")
    ruta = os.path.join(RAIZ, entrada["local"])
    rgb = np.array(Image.open(ruta).convert("RGB"))
    apagada, lis_e, lis_v, lis_f = apaga(rgb, entrada["luces"])
    foco = entrada.get("foco_x", 0.5)
    sale = {}

    for variante in ("desktop", "mobile"):
        W, H = montar.ENTREGA[variante]
        c_con = montar.compone(Image.fromarray(rgb), variante, foco)
        c_sin = montar.compone(Image.fromarray(apagada), variante, foco)
        velo = montar.velo_necesario(c_con, variante)      # el mismo para las dos
        con = np.array(montar.pon_velo(c_con, variante, velo)).astype(int)
        sin = np.array(montar.pon_velo(c_sin, variante, velo)).astype(int)
        cambio = np.abs(con - sin).max(axis=2)
        sx, sy, dx, dy = geometria(rgb.shape[1], rgb.shape[0], variante, foco)

        # Cada luz, como rectangulo en el fondo montado y con el margen hasta
        # donde llega su resplandor.
        luces = []
        for x, y, r, f in lis_e:
            X, Y, R = (x + 0.5) * sx + dx, (y + 0.5) * sy + dy, r * sx
            luces.append(("estrellas", X - R, Y - R, X + R, Y + R, R * 1.0 + 5, (f, X, Y)))
        for x, y, w, h in lis_v:
            X, Y, w2, h2 = x * sx + dx, y * sy + dy, w * sx, h * sy
            luces.append(("ventanas", X, Y, X + w2, Y + h2, 5 + 1.0 * min(w2, h2), None))
        for x, y, w, h in lis_f:
            luces.append(("llamas", x * sx + dx, y * sy + dy, (x + w) * sx + dx, (y + h) * sy + dy, 0, None))

        # A que luz pertenece cada pixel: la de rectangulo mas cercano.
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        cerca = np.full((H, W), 1e9, np.float32)
        duena = np.full((H, W), -1, np.int32)
        for i, (tipo, x0, y0, x1, y1, m, f) in enumerate(luces):
            a0, b0 = max(0, int(x0 - m)), max(0, int(y0 - m))
            a1, b1 = min(W, int(np.ceil(x1 + m)) + 1), min(H, int(np.ceil(y1 + m)) + 1)
            if a1 <= a0 or b1 <= b0:
                continue                    # fuera del encuadre
            X, Y = xx[b0:b1, a0:a1] + 0.5, yy[b0:b1, a0:a1] + 0.5
            d = np.hypot(np.maximum(np.maximum(x0 - X, X - x1), 0), np.maximum(np.maximum(y0 - Y, Y - y1), 0))
            gana = (d < cerca[b0:b1, a0:a1]) & (d <= m)
            cerca[b0:b1, a0:a1][gana] = d[gana]
            duena[b0:b1, a0:a1][gana] = i

        # Comprobacion de la geometria: casi todo lo que cambia entre las dos
        # versiones tiene que caer donde se ha calculado que hay una luz.
        fuerte = cambio > 12
        if not fuerte.any():
            print("%s %-8s ninguna luz en este encuadre" % (clave, variante))
            continue
        acierto = (fuerte & (duena >= 0)).sum() / float(fuerte.sum())
        # Un fuego alumbra tambien el fondo desenfocado del celular, fuera de
        # su elipse: ahi el cambio es legitimo y se descarta mas abajo.
        if acierto < (0.88 if lis_f else 0.97):
            raise RuntimeError("%s %s: solo el %.0f%% del cambio cae sobre las luces calculadas; "
                               "la geometria no coincide con la de montar-obra.py" % (clave, variante, acierto * 100))

        # Transparencia: opaco donde cambia, con borde suave.
        alfa = np.clip((cambio - 2) / 6.0, 0, 1).astype(np.float32)
        alfa = cv2.GaussianBlur(cv2.dilate(alfa, np.ones((3, 3), np.uint8)), (0, 0), 0.9)

        # El parche de un fuego se desvanece antes de su borde: sin esto se
        # veria latir un rectangulo.
        for i, (tipo, x0, y0, x1, y1, m, f) in enumerate(luces):
            if tipo == "llamas":
                d = np.hypot((xx - (x0 + x1) / 2) / ((x1 - x0) / 2), (yy - (y0 + y1) / 2) / ((y1 - y0) / 2))
                k = np.clip((1 - d) / 0.35, 0, 1)
                k = k * k * (3 - 2 * k)
                alfa = np.where(duena == i, alfa * k, alfa)

        piezas, recortes = [], []
        for i, (tipo, x0, y0, x1, y1, m, f) in enumerate(luces):
            suyo = (duena == i) & (alfa > 0.03)
            if (cambio[suyo].max() if suyo.any() else 0) < (6 if tipo == "estrellas" else 10):
                continue                    # ya fundida con el desenfoque
            ys, xs = np.where(suyo)
            a0, b0, a1, b1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
            rgba = np.dstack([sin[b0:b1, a0:a1], np.round(alfa[b0:b1, a0:a1] * 255 * suyo[b0:b1, a0:a1])]).astype(np.uint8)
            piezas.append((a0, b0, a1 - a0, b1 - b0, tipo, f))
            recortes.append(rgba)

        sitio, (hw, hh) = reparte(piezas)
        hoja = np.zeros((hh, hw, 4), np.uint8)
        datos = {"estrellas": [], "ventanas": [], "llamas": []}
        for (x, y, w, h, tipo, f), (px, py), rgba in zip(piezas, sitio, recortes):
            hoja[py:py + h, px:px + w] = rgba
            datos[tipo].append([x, y, w, h, px, py] + (
                [round(f[0], 2), round(f[1] - x, 1), round(f[2] - y, 1)] if f is not None else []))

        os.makedirs(DIR_LUCES, exist_ok=True)
        archivo = os.path.join(DIR_LUCES, "%s-%s.webp" % (clave, variante))
        # exact: conserva el color bajo lo transparente; sin el, el borde suave
        # de cada parche se ensucia al escalar en el navegador.
        Image.fromarray(hoja, "RGBA").save(archivo, "WEBP", quality=92, method=6, exact=True)
        x0, y0 = min(p[0] for p in piezas), min(p[1] for p in piezas)
        x1, y1 = max(p[0] + p[2] for p in piezas), max(p[1] + p[3] for p in piezas)
        sale[variante] = dict({"medida": [W, H], "caja": [x0, y0, x1 - x0, y1 - y0]}, **datos)
        print("%s %-8s %3d estrellas  %2d ventanas  %d llamas   zona %dx%d   hoja %dx%d, %.1f KB   acierto %.1f%%" % (
            clave, variante, len(datos["estrellas"]), len(datos["ventanas"]), len(datos["llamas"]),
            x1 - x0, y1 - y0, hw, hh, os.path.getsize(archivo) / 1024.0, acierto * 100))

        if ver:
            # Lo que se vera de verdad: el fondo publicado con TODOS los parches.
            os.makedirs(ver, exist_ok=True)
            fondo = Image.open(os.path.join(DIR_IMG, "%s-%s.webp" % (clave, variante))).convert("RGBA")
            guardada = Image.open(archivo).convert("RGBA")
            todas = fondo.copy()
            for tipo in datos:
                for d in datos[tipo]:
                    p = guardada.crop((d[4], d[5], d[4] + d[2], d[5] + d[3]))
                    todas.alpha_composite(p, (d[0], d[1]))
            marca = np.array(fondo.convert("RGB"))
            for d in datos["estrellas"]:
                cv2.circle(marca, (d[0] + d[2] // 2, d[1] + d[3] // 2), 5, (255, 80, 80), 1)
            for d in datos["ventanas"] + datos["llamas"]:
                cv2.rectangle(marca, (d[0], d[1]), (d[0] + d[2], d[1] + d[3]), (90, 255, 120), 1)
            for nombre, im in (("con", fondo), ("sin", todas), ("marcas", Image.fromarray(marca))):
                t = im.convert("RGB").crop((x0, y0, x1, y1))
                t.resize((t.width * 2, t.height * 2), Image.LANCZOS).save(os.path.join(ver, "%s-%s-%s.png" % (clave, variante, nombre)))
    return sale


# ── luces.json ────────────────────────────────────────────────────────────

def lee():
    if not os.path.exists(SALIDA):
        return {}
    with open(SALIDA, encoding="utf-8") as f:
        return json.load(f)


def guarda(todo):
    """Una luz por fila seria ilegible y tres veces mas grande: va compacto,
    una fecha y una variante por linea."""
    filas = []
    for clave in sorted(todo):
        dentro = ",\n".join('  "%s": %s' % (v, json.dumps(todo[clave][v], separators=(",", ":")))
                            for v in sorted(todo[clave]))
        filas.append('"%s": {\n%s\n}' % (clave, dentro))
    with open(SALIDA, "w", encoding="utf-8", newline="\n") as f:
        f.write("{\n" + ",\n".join(filas) + "\n}\n")


def olvida(clave):
    """Quita las luces de una fecha cuya imagen cambio y ya no las declara."""
    todo = lee()
    if clave in todo:
        del todo[clave]
        guarda(todo)
    for variante in ("desktop", "mobile"):
        archivo = os.path.join(DIR_LUCES, "%s-%s.webp" % (clave, variante))
        if os.path.exists(archivo):
            os.remove(archivo)
            print("%s  luces de la imagen anterior quitadas (%s)" % (clave, variante))


def actualiza(clave, entrada, ver=None):
    if not entrada.get("luces"):
        olvida(clave)
        return
    todo = lee()
    todo[clave] = genera(clave, entrada, ver)
    guarda(todo)


def main():
    args = sys.argv[1:]
    ver = None
    if "--ver" in args:
        i = args.index("--ver")
        ver = args[i + 1]
        del args[i:i + 2]
    with open(montar.OBRAS, encoding="utf-8") as f:
        catalogo = json.load(f)
    claves = args or [k for k in sorted(catalogo) if isinstance(catalogo[k], dict) and catalogo[k].get("luces")]
    for clave in claves:
        entrada = catalogo.get(clave)
        if not entrada or not entrada.get("luces"):
            print('%s  sin "luces" en obras.json' % clave)
            continue
        actualiza(clave, entrada, ver)


if __name__ == "__main__":
    main()
