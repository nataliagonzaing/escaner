/* =========================================================
   imagen.js — puente entre las fotos (archivos) y el motor.
   ========================================================= */
const Imagen = (() => {
  "use strict";
  const LADO_ORIGINAL = 2600;   // tamano maximo con que se guarda cada foto

  function lienzo(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  const aBlob = (c, calidad) => new Promise((ok, mal) =>
    c.toBlob((b) => b ? ok(b) : mal(new Error("imagen")), "image/jpeg", calidad));

  async function abrir(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); }
    catch (e) {
      return new Promise((ok, mal) => {
        const url = URL.createObjectURL(blob), img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); ok(img); };
        img.onerror = () => { URL.revokeObjectURL(url); mal(new Error("imagen")); };
        img.src = url;
      });
    }
  }
  const medidas = (f) => [f.naturalWidth || f.videoWidth || f.width, f.naturalHeight || f.videoHeight || f.height];

  // Dibuja la imagen achicada (si hace falta) y girada en cuartos de vuelta.
  function dibujar(fuente, lado, rot = 0) {
    const [w, h] = medidas(fuente), e = Math.min(1, lado / Math.max(w, h));
    const dw = Math.round(w * e), dh = Math.round(h * e), acostada = rot % 180 !== 0;
    const c = acostada ? lienzo(dh, dw) : lienzo(dw, dh);
    const x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high";
    x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180);
    x.drawImage(fuente, -dw / 2, -dh / 2, dw, dh);
    return c;
  }
  const pixeles = (c) => c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);

  // Busca la hoja en dos tamanos: lo que no se ve en uno suele verse en el otro.
  function buscarHoja(fuente) {
    let hallado = null;
    for (const lado of [320, 220]) {
      const p = pixeles(dibujar(fuente, lado));
      const r = Motor.detectar(p.data, p.width, p.height);
      if (r && (!hallado || r.confianza > hallado.confianza + 0.05)) hallado = r;
      if (hallado && hallado.confianza > 0.8) break;
    }
    if (!hallado) return null;
    const g = pixeles(dibujar(fuente, 1400));
    const finos = Motor.afinar(g.data, g.width, g.height, hallado.puntos);
    // Se mete apenas para adentro, asi no queda un hilito de mesa en el borde.
    const cx = finos.reduce((s, p) => s + p.x, 0) / 4, cy = finos.reduce((s, p) => s + p.y, 0) / 4;
    return finos.map((p) => ({ x: p.x + (cx - p.x) * 0.006, y: p.y + (cy - p.y) * 0.006 }));
  }

  // De un archivo de foto a una pagina lista para guardar.
  async function nuevaPagina(blob, filtro = "limpio") {
    const f = await abrir(blob);
    const original = dibujar(f, LADO_ORIGINAL);
    if (f.close) f.close();
    const pagina = {
      id: nuevoId(), tipo: "foto", original: await aBlob(original, 0.9),
      puntos: buscarHoja(original), filtro, rot: 0, mini: null
    };
    pagina.mini = await miniatura(pagina, original);
    return pagina;
  }
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* Aplica todo lo que se eligio: giro, recorte y aspecto.
     lado = cuantos pixeles tiene el lado mas largo del resultado. */
  async function procesar(pagina, lado, abierta) {
    const f = abierta || await abrir(pagina.original);
    const recortada = pagina.puntos && pagina.tipo === "foto";
    // Si la hoja ocupa poco lugar en la foto, hace falta mas detalle de origen.
    const c = dibujar(f, recortada ? Math.min(LADO_ORIGINAL, lado * 1.6) : lado, pagina.rot);
    if (!abierta && f.close) f.close();
    if (pagina.tipo !== "foto") return c;
    let datos, w = c.width, h = c.height;
    const p = pixeles(c);
    if (recortada) {
      const r = Motor.enderezar(p.data, w, h, pagina.puntos, lado);
      datos = r.datos; w = r.ancho; h = r.alto;
    } else datos = p.data;
    Motor.filtrar(datos, w, h, pagina.filtro);
    const s = lienzo(w, h);
    s.getContext("2d").putImageData(new ImageData(datos, w, h), 0, 0);
    return s;
  }
  const miniatura = async (pagina, abierta) => aBlob(await procesar(pagina, 480, abierta), 0.8);

  // Al girar un cuarto de vuelta, las esquinas marcadas giran con la foto.
  function girar(pagina) {
    pagina.rot = (pagina.rot + 90) % 360;
    if (pagina.puntos) {
      const g = pagina.puntos.map((p) => ({ x: 1 - p.y, y: p.x }));
      pagina.puntos = [g[3], g[0], g[1], g[2]];
    }
  }

  return { abrir, dibujar, pixeles, lienzo, aBlob, buscarHoja, nuevaPagina, nuevoId, procesar, miniatura, girar };
})();
