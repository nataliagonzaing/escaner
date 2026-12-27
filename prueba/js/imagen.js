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
  // Sin efecto elegido, lo decide la foto: Limpio si es un papel, Original si no.
  async function nuevaPagina(blob, filtro) {
    const f = await abrir(blob);
    const original = dibujar(f, LADO_ORIGINAL);
    if (f.close) f.close();
    const pagina = {
      id: nuevoId(), tipo: "foto", original: await aBlob(original, 0.9),
      puntos: buscarHoja(original), filtro: filtro || "original", rot: 0, mini: null
    };
    if (!filtro) { const c = await desplegar(pagina, 200, "original", 0, null, original); if (Motor.esPapel(pixeles(c).data)) pagina.filtro = "limpio"; }
    pagina.mini = await miniatura(pagina, original);
    return pagina;
  }
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- DNI: dos tarjetas en una hoja A4, en tamano real ---------- */
  const DNI = { ancho: 85.6, alto: 53.98, y: [58, 132], radio: 3.2 };   // milimetros
  async function nuevaCara(blob) {
    const f = await abrir(blob), original = dibujar(f, LADO_ORIGINAL);
    if (f.close) f.close();
    return { original: await aBlob(original, 0.92), puntos: buscarHoja(original), rot: 0 };
  }
  async function paginaDni(caras) {
    const p = { id: nuevoId(), tipo: "dni", caras, filtro: "original", rot: 0, puntos: null, mini: null };
    p.mini = await miniatura(p);
    return p;
  }
  async function componerDni(pagina, lado) {
    const mm = lado / 297, c = lienzo(210 * mm, lado), x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high";
    const w = DNI.ancho * mm, h = DNI.alto * mm, izq = (c.width - w) / 2;
    for (let i = 0; i < pagina.caras.length; i++) {
      let t = await desplegar(pagina.caras[i], w * 1.15, pagina.filtro, DNI.ancho / DNI.alto, pagina.ajustes);
      if (t.height > t.width) t = dibujar(t, Math.max(t.width, t.height), 90);
      const y = DNI.y[i] * mm, e = Math.min(w / t.width, h / t.height), tw = t.width * e, th = t.height * e;
      x.save(); x.beginPath(); x.roundRect(izq, y, w, h, DNI.radio * mm); x.clip();
      x.drawImage(t, izq + (w - tw) / 2, y + (h - th) / 2, tw, th); x.restore();
      // Un borde finito, para que se note donde termina la tarjeta al imprimir.
      x.strokeStyle = "#b9bcc6"; x.lineWidth = Math.max(1, 0.25 * mm); x.beginPath(); x.roundRect(izq, y, w, h, DNI.radio * mm); x.stroke();
    }
    return c;
  }

  // Recorta, endereza y filtra una foto. Sirve para una hoja o para una cara del DNI.
  async function desplegar(foto, lado, filtro, propFija, ajustes, abierta) {
    const f = abierta || await abrir(foto.original);
    // Si la hoja ocupa poco lugar en la foto, hace falta mas detalle de origen.
    const c = dibujar(f, foto.puntos ? Math.min(LADO_ORIGINAL, lado * (propFija ? 3 : 1.6)) : lado, foto.rot);
    if (!abierta && f.close) f.close();
    let w = c.width, h = c.height; const p = pixeles(c); let datos = p.data;
    if (foto.puntos) { const r = Motor.enderezar(datos, w, h, foto.puntos, lado, propFija); datos = r.datos; w = r.ancho; h = r.alto; }
    (propFija ? Motor.filtrarTarjeta : Motor.filtrar)(datos, w, h, filtro);
    if (ajustes) Motor.afinarLuz(datos, w, h, ajustes);
    const s = lienzo(w, h);
    s.getContext("2d", { willReadFrequently: true }).putImageData(new ImageData(datos, w, h), 0, 0);
    return s;
  }

  // La pagina como quedo al elegir recorte y aspecto, todavia sin borrador ni firma.
  async function limpia(pagina, lado, abierta) {
    if (pagina.tipo === "dni") return componerDni(pagina, lado);
    return desplegar(pagina, lado, pagina.filtro, 0, pagina.ajustes, abierta);
  }
  /* Aplica todo lo que se eligio.
     lado = cuantos pixeles tiene el lado mas largo del resultado. */
  const procesar = async (pagina, lado, abierta) => retocar(await limpia(pagina, lado, abierta), pagina);
  const miniatura = async (pagina, abierta) => aBlob(await procesar(pagina, 480, abierta), 0.8);

  /* =========================================================
     Borrador y firma. Se guardan como datos y se dibujan al final,
     asi siempre se pueden deshacer.
     borrados: [{ r, pts:[[x,y]...] }]    trazos: [{ que:'lapiz'|'resaltador'|'tapar', color, r, pts }]
     firmas:   [{ img, x, y, ancho, giro, t, color }]   (los textos son sellos con t y color)
     x e y van de 0 a 1; r y ancho son partes del lado mas largo.
     ========================================================= */
  async function retocar(c, { borrados = [], trazos = [], firmas = [] }) {
    if (borrados.length) borrar(c, borrados);
    if (trazos.length) rayar(c, trazos);
    if (firmas.length) {
      const x = c.getContext("2d"), L = Math.max(c.width, c.height); x.imageSmoothingQuality = "high";
      for (const f of firmas) {
        const b = await abrir(f.img), [bw, bh] = medidas(b), w = f.ancho * L, h = w * bh / bw;
        x.save(); x.translate(f.x * c.width, f.y * c.height); x.rotate(f.giro * Math.PI / 180);
        x.drawImage(b, -w / 2, -h / 2, w, h); x.restore();
        if (b.close) b.close();
      }
    }
    return c;
  }
  function rayar(c, trazos) {
    const x = c.getContext("2d"), w = c.width, h = c.height, L = Math.max(w, h);
    for (const t of trazos) {
      x.save(); x.lineJoin = "round"; x.lineCap = t.que === "resaltador" ? "butt" : "round"; x.lineWidth = Math.max(1, t.r * 2 * L); x.strokeStyle = t.color;
      if (t.que === "resaltador") x.globalCompositeOperation = "multiply";   // como un fibron: la letra se sigue viendo
      trazar(x, t.pts, w, h); x.restore();
    }
  }
  // Tapa los trazos con el color que tiene el papel alrededor.
  function borrar(c, borrados) {
    const w = c.width, h = c.height, L = Math.max(w, h), m = lienzo(w, h), x = m.getContext("2d", { willReadFrequently: true });
    x.lineCap = x.lineJoin = "round"; x.strokeStyle = "#000";
    for (const t of borrados) { x.lineWidth = Math.max(2, t.r * 2 * L); trazar(x, t.pts, w, h); }
    const tapa = x.getImageData(0, 0, w, h).data, ctx = c.getContext("2d", { willReadFrequently: true }), im = ctx.getImageData(0, 0, w, h), d = im.data;
    const { canales, W, H, paso } = Motor.fondoDelPapel(d, w, h, (a, b) => tapa[((Math.min(h - 1, b | 0)) * w + Math.min(w - 1, a | 0)) * 4 + 3] > 0);
    for (let i = 3, k = 0; i < tapa.length; i += 4, k++) {
      if (!tapa[i]) continue;
      const a = tapa[i] / 255, u = Math.min(W - 1.001, Math.max(0, (k % w + 0.5) / paso - 0.5)), v = Math.min(H - 1.001, Math.max(0, ((k / w | 0) + 0.5) / paso - 0.5));
      const X = u | 0, Y = v | 0, fx = u - X, fy = v - Y, j = Y * W + X;
      for (let q = 0; q < 3; q++) {
        const n = canales[q], f = (n[j] * (1 - fx) + n[j + 1] * fx) * (1 - fy) + (n[j + W] * (1 - fx) + n[j + W + 1] * fx) * fy;
        d[i - 3 + q] = d[i - 3 + q] * (1 - a) + f * a;
      }
    }
    ctx.putImageData(im, 0, 0);
  }
  function trazar(x, pts, w, h) {
    x.beginPath(); x.moveTo(pts[0][0] * w, pts[0][1] * h);
    if (pts.length === 1) x.lineTo(pts[0][0] * w + 0.01, pts[0][1] * h);
    for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0] * w, pts[i][1] * h);
    x.stroke();
  }

  // Un texto escrito se convierte en una imagen transparente, igual que la firma.
  async function sello(t, color) {
    const T = 96, lineas = t.split("\n"), m = lienzo(1, 1).getContext("2d"), fuente = "600 " + T + "px Atkinson, sans-serif";
    m.font = fuente; const w = Math.max(...lineas.map((l) => m.measureText(l).width), 20);
    const c = lienzo(w + 16, lineas.length * T * 1.25 + 12), x = c.getContext("2d");
    x.font = fuente; x.fillStyle = color; x.textBaseline = "top"; lineas.forEach((l, i) => x.fillText(l, 8, 10 + i * T * 1.25));
    return new Promise((ok) => c.toBlob(ok, "image/png"));
  }
  // Lo que se agrega recien al exportar: marca de agua y numero de pagina.
  function terminar(c, { agua, numero }) {
    const x = c.getContext("2d"), w = c.width, h = c.height, L = Math.max(w, h);
    if (agua) {
      x.save(); x.font = "700 " + L * 0.026 + "px Atkinson, sans-serif"; x.fillStyle = "rgba(60,60,70,.24)"; x.textAlign = "center"; x.textBaseline = "middle";
      const paso = Math.max(L * 0.2, x.measureText(agua).width + L * 0.07);
      x.translate(w / 2, h / 2); x.rotate(-0.5);
      for (let f = -9; f <= 9; f++) for (let k = -7; k <= 7; k++) x.fillText(agua, (k + (f % 2) / 2) * paso, f * L * 0.095);
      x.restore();
    }
    if (numero) {
      x.save(); x.font = "600 " + L * 0.0125 + "px Atkinson, sans-serif"; const an = x.measureText(numero).width + L * 0.014;
      x.fillStyle = "rgba(255,255,255,.85)"; x.fillRect(w / 2 - an / 2, h - L * 0.032, an, L * 0.02);
      x.fillStyle = "#222"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(numero, w / 2, h - L * 0.0215); x.restore();
    }
    return c;
  }

  // Al girar un cuarto de vuelta, gira todo lo que esta marcado sobre la pagina.
  function girar(p) {
    p.rot = (p.rot + 90) % 360;
    if (p.puntos) {
      const g = p.puntos.map((q) => ({ x: 1 - q.y, y: q.x }));
      p.puntos = [g[3], g[0], g[1], g[2]];
    }
    [...(p.borrados || []), ...(p.trazos || [])].forEach((t) => { t.pts = t.pts.map(([x, y]) => [1 - y, x]); });
    (p.firmas || []).forEach((f) => { [f.x, f.y] = [1 - f.y, f.x]; f.giro = (f.giro + 90) % 360; });
  }
  /* Al cambiar el recorte, lo borrado y la firma tienen que quedar sobre el mismo
     lugar de la hoja: se llevan de la pagina vieja a la foto y de ahi a la nueva. */
  function recortar(p, puntos) {
    const uno = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], antes = p.puntos || uno, ahora = puntos || uno;
    p.puntos = puntos;
    const lineas = [...(p.borrados || []), ...(p.trazos || [])];
    if (!lineas.length && !(p.firmas || []).length) return;
    const ida = Motor.homografia(uno, antes), vuelta = Motor.homografia(ahora, uno);
    const pasar = (m, x, y) => { const d = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; };
    const lleva = (x, y) => pasar(vuelta, ...pasar(ida, x, y));
    const area = (q) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % 4]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
    const k = Math.sqrt(area(antes) / area(ahora));
    lineas.forEach((t) => { t.pts = t.pts.map(([x, y]) => lleva(x, y)); t.r *= k; });
    (p.firmas || []).forEach((f) => { [f.x, f.y] = lleva(f.x, f.y); f.ancho *= k; });
  }

  return { abrir, dibujar, pixeles, lienzo, aBlob, buscarHoja, nuevaPagina, nuevaCara, paginaDni, nuevoId, limpia, retocar, trazar, sello, terminar, procesar, miniatura, girar, recortar };
})();
