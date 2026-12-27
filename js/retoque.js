/* =========================================================
   retoque.js — la pantalla donde se borra, se dibuja, se escribe
   y se firma. Un dedo trabaja; dos dedos acercan la pagina.
   ========================================================= */
const Retoque = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const color = (n) => getComputedStyle(document.documentElement).getPropertyValue("--" + n).trim();
  const c = $("#lienzoRetoque"), x = c.getContext("2d");
  let modo = "borrar", base = null, hecha = null;       // base: pagina sin retoques; hecha: con lo borrado
  let borrados = [], trazos = [], firmas = [], imagenes = [], activa = -1, radio = 0.014, alTerminar = null;
  let caja = null, vista = { z: 1, x: 0, y: 0 }, dpr = 1, dedos = new Map(), trazo = null, que = "resaltador", tinta = { resaltador: "#ffe45c", lapiz: "#16181f", tapar: "#101014" }, arrastre = null, pinza = null, turno = 0;

  const TINTAS = { resaltador: ["#ffe45c", "#a8f0a0", "#ffb3d1", "#9fdcff", "#ffc98a"], lapiz: ["#16181f", "#1c3fa8", "#c0261c", "#0b7a3e", "#ffffff"], tapar: ["#101014", "#ffffff"] };
  const AYUDA = { borrar: "Pasá el dedo por lo que quieras tapar. Con dos dedos, acercás.", dibujar: "Dibujá con un dedo. Con dos dedos, acercás.",
    firmar: "Arrastrá la firma. Desde el círculo la agrandás.", escribir: "Arrastrá el texto. Desde el círculo lo agrandás." };
  const conTrazo = () => modo === "borrar" || modo === "dibujar";
  const lista = () => modo === "borrar" ? borrados : trazos;
  async function abrir(pagina, cual, listo) {
    modo = cual; alTerminar = listo; hecha = null; base = null; caja = null;
    borrados = (pagina.borrados || []).map((t) => ({ r: t.r, pts: t.pts.slice() }));
    trazos = (pagina.trazos || []).map((t) => ({ ...t, pts: t.pts.slice() }));
    firmas = (pagina.firmas || []).map((f) => ({ ...f })); activa = ultimaMia();
    vista = { z: 1, x: 0, y: 0 }; dedos.clear(); trazo = arrastre = pinza = null;
    $("#opcionesTrazo").hidden = !conTrazo(); $("#opcionesDibujo").hidden = modo !== "dibujar";
    $("#opcionesFirma").hidden = modo !== "firmar"; $("#opcionesTexto").hidden = modo !== "escribir";
    $("#retoqueAyuda").textContent = AYUDA[modo]; dibujarTintas();
    marcarGrosor();
    base = await Imagen.limpia(pagina, 1700);
    await rehacer();
    imagenes = await Promise.all(firmas.map((f) => Imagen.abrir(f.img)));
    medir();
    if (modo === "escribir" && activa < 0) Papelito.abrir(null, ponerTexto);
    if (modo === "firmar" && activa < 0) {
      const guardada = await Guardado.firma().catch(() => null);
      if (guardada) await poner(guardada); else Firma.abrir(poner);
    }
  }
  // En Firmar se elige solo entre firmas, y en Escribir, solo entre textos.
  const mia = (f) => modo === "escribir" ? !!f.t : modo === "firmar" ? !f.t : false;
  const ultimaMia = () => { for (let i = firmas.length - 1; i >= 0; i--) if (mia(firmas[i])) return i; return -1; };
  // Vuelve a aplicar todos los trazos sobre la pagina limpia.
  async function rehacer() {
    const este = ++turno, copia = Imagen.lienzo(base.width, base.height);
    copia.getContext("2d", { willReadFrequently: true }).drawImage(base, 0, 0);
    const r = await Imagen.retocar(copia, { borrados, trazos });
    if (este === turno) { hecha = r; $("#borradorDeshacer").disabled = !lista().length; }
  }
  // La firma entra abajo a la derecha; si ya habia una elegida, ocupa su lugar.
  async function poner(img) {
    if (!base) return;
    const b = await Imagen.abrir(img), L = Math.max(base.width, base.height);
    if (activa >= 0) { firmas[activa].img = img; imagenes[activa] = b; }
    else {
      firmas.push({ img, x: 0.7, y: 0.82, ancho: Math.min(0.24, 0.42 * base.width / L), giro: 0 });
      imagenes.push(b); activa = firmas.length - 1;
    }
    pintar();
  }

  async function ponerTexto(t, col) {
    if (!base) return;
    const img = await Imagen.sello(t, col), b = await Imagen.abrir(img), L = Math.max(base.width, base.height), n = t.split("\n").length;
    if (activa >= 0) { const f = firmas[activa], antes = imagenes[activa]; f.ancho *= b.width / antes.width; Object.assign(f, { img, t, color: col }); imagenes[activa] = b; }
    else {
      firmas.push({ img, t, color: col, x: 0.5, y: 0.45, ancho: Math.min(0.62 * base.width / L, 0.03 * n * b.width / b.height), giro: 0 });
      imagenes.push(b); activa = firmas.length - 1;
    }
    pintar();
  }

  function medir() {
    if (!base) return;
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight, m = 14;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const e = Math.min((w - m * 2) / base.width, (h - m * 2) / base.height);
    caja = { x: (w - base.width * e) / 2, y: (h - base.height * e) / 2, w: base.width * e, h: base.height * e };
    pintar();
  }
  // De la pagina (0 a 1) a la pantalla, y al reves.
  const aPantalla = (px, py) => [(caja.x + px * caja.w) * vista.z + vista.x, (caja.y + py * caja.h) * vista.z + vista.y];
  const aPagina = (sx, sy) => [((sx - vista.x) / vista.z - caja.x) / caja.w, ((sy - vista.y) / vista.z - caja.y) / caja.h];
  const largo = () => Math.max(caja.w, caja.h) * vista.z;
  function medidasFirma(i) {
    const f = firmas[i], b = imagenes[i], [cx, cy] = aPantalla(f.x, f.y), w = f.ancho * largo(), h = w * b.height / b.width;
    return { cx, cy, w, h, a: f.giro * Math.PI / 180 };
  }
  const manija = (m) => { const mx = m.w / 2 + 12, my = m.h / 2 + 12; return [m.cx + mx * Math.cos(m.a) - my * Math.sin(m.a), m.cy + mx * Math.sin(m.a) + my * Math.cos(m.a)]; };

  function pintar() {
    if (!hecha || !caja) return;
    const w = c.width / dpr, h = c.height / dpr;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); x.imageSmoothingQuality = "high";
    const [ox, oy] = aPantalla(0, 0);
    x.drawImage(hecha, ox, oy, caja.w * vista.z, caja.h * vista.z);
    if (trazo) {
      x.save(); x.translate(ox, oy); x.lineCap = x.lineJoin = "round"; x.globalAlpha = modo === "borrar" ? 0.6 : trazo.que === "resaltador" ? 0.65 : 1; x.strokeStyle = trazo.color || color("acento"); if (trazo.que === "resaltador") x.lineCap = "butt";
      x.lineWidth = trazo.r * 2 * largo(); Imagen.trazar(x, trazo.pts, caja.w * vista.z, caja.h * vista.z); x.restore();
    }
    firmas.forEach((f, i) => {
      const m = medidasFirma(i);
      x.save(); x.translate(m.cx, m.cy); x.rotate(m.a); x.drawImage(imagenes[i], -m.w / 2, -m.h / 2, m.w, m.h);
      if (!conTrazo() && i === activa) { x.setLineDash([7, 6]); x.lineWidth = 2; x.strokeStyle = color("principal"); x.strokeRect(-m.w / 2 - 12, -m.h / 2 - 12, m.w + 24, m.h + 24); }
      x.restore();
      if (!conTrazo() && i === activa) {
        const [a, b] = manija(m); x.beginPath(); x.arc(a, b, 13, 0, 7); x.fillStyle = color("principal"); x.fill(); x.lineWidth = 4; x.strokeStyle = color("acento"); x.stroke();
      }
    });
    $("#firmaQuitar").disabled = $("#textoQuitar").disabled = $("#textoCambiar").disabled = activa < 0;
    $("#firmaOtra").textContent = activa >= 0 ? "Hacer otra firma" : "Poner firma";
  }

  /* ---------- Dedos ---------- */
  const lugar = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const entreDos = () => { const [a, b] = [...dedos.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  c.addEventListener("pointerdown", (e) => {
    if (!hecha || !caja) return;
    e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (err) {}
    const p = lugar(e); dedos.set(e.pointerId, p);
    if (dedos.size === 2) { trazo = arrastre = null; pinza = { ...entreDos(), v: { ...vista } }; pintar(); return; }
    if (dedos.size > 2) return;
    if (modo === "borrar") { trazo = { r: radio / vista.z, pts: [aPagina(...p)] }; pintar(); return; }
    if (modo === "dibujar") { trazo = { que, color: tinta[que], r: radio / vista.z * (que === "lapiz" ? 0.22 : 0.8), pts: [aPagina(...p)] }; pintar(); return; }
    if (activa >= 0) {
      const m = medidasFirma(activa), [a, b] = manija(m);
      if (Math.hypot(a - p[0], b - p[1]) < 34) { arrastre = { que: "tamano", d: Math.hypot(p[0] - m.cx, p[1] - m.cy), ancho: firmas[activa].ancho }; return; }
    }
    for (let i = firmas.length - 1; i >= 0; i--) {
      if (!mia(firmas[i])) continue;
      const m = medidasFirma(i), dx = p[0] - m.cx, dy = p[1] - m.cy, u = dx * Math.cos(m.a) + dy * Math.sin(m.a), v = -dx * Math.sin(m.a) + dy * Math.cos(m.a);
      if (Math.abs(u) < m.w / 2 + 18 && Math.abs(v) < m.h / 2 + 18) { activa = i; arrastre = { que: "lugar", p, x: firmas[i].x, y: firmas[i].y }; break; }
    }
    pintar();
  });
  c.addEventListener("pointermove", (e) => {
    if (!dedos.has(e.pointerId)) return;
    const p = lugar(e); dedos.set(e.pointerId, p);
    if (pinza && dedos.size >= 2) {
      const n = entreDos(), z = Math.min(6, Math.max(1, pinza.v.z * n.d / pinza.d)), k = z / pinza.v.z;
      vista = { z, x: n.x - (pinza.x - pinza.v.x) * k, y: n.y - (pinza.y - pinza.v.y) * k };
      if (z === 1) vista.x = vista.y = 0;
    } else if (trazo) trazo.pts.push(aPagina(...p));
    else if (arrastre) {
      const f = firmas[activa];
      if (arrastre.que === "lugar") {
        f.x = Math.min(1, Math.max(0, arrastre.x + (p[0] - arrastre.p[0]) / (caja.w * vista.z)));
        f.y = Math.min(1, Math.max(0, arrastre.y + (p[1] - arrastre.p[1]) / (caja.h * vista.z)));
      } else { const m = medidasFirma(activa); f.ancho = Math.min(0.9, Math.max(0.05, arrastre.ancho * Math.hypot(p[0] - m.cx, p[1] - m.cy) / arrastre.d)); }
    }
    pintar();
  });
  const soltar = async (e) => {
    if (!dedos.delete(e.pointerId)) return;
    if (dedos.size < 2) pinza = null;
    arrastre = null;
    if (trazo) {
      if (e.type === "pointerup") lista().push(trazo);
      const este = trazo; await rehacer(); if (trazo === este) trazo = null; pintar();
    }
  };
  c.addEventListener("pointerup", soltar); c.addEventListener("pointercancel", soltar);
  window.addEventListener("resize", medir);

  /* ---------- Botones ---------- */
  const marcarGrosor = () => document.querySelectorAll(".grosores button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.r === radio));
  document.querySelectorAll(".grosores button").forEach((b) => b.addEventListener("click", () => { radio = +b.dataset.r; marcarGrosor(); }));
  $("#borradorDeshacer").addEventListener("click", async () => { lista().pop(); await rehacer(); pintar(); });
  $("#firmaOtra").addEventListener("click", async () => {
    const guardada = activa >= 0 ? null : await Guardado.firma().catch(() => null);
    if (guardada) poner(guardada); else Firma.abrir(poner);
  });
  const quitar = () => { firmas.splice(activa, 1); imagenes.splice(activa, 1); activa = ultimaMia(); pintar(); };
  $("#firmaQuitar").addEventListener("click", quitar); $("#textoQuitar").addEventListener("click", quitar);
  $("#textoOtro").addEventListener("click", () => { activa = -1; Papelito.abrir(null, ponerTexto); });
  $("#textoCambiar").addEventListener("click", () => Papelito.abrir(firmas[activa], ponerTexto));
  function dibujarTintas() {
    document.querySelectorAll("#lapices button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.que === que));
    const caja = $("#colores"); caja.textContent = "";
    TINTAS[que].forEach((t, i) => {
      const b = document.createElement("button"); b.type = "button"; b.style.setProperty("--c", t); b.setAttribute("aria-label", "Color " + (i + 1)); b.setAttribute("aria-pressed", tinta[que] === t);
      b.addEventListener("click", () => { tinta[que] = t; dibujarTintas(); }); caja.append(b);
    });
  }
  document.querySelectorAll("#lapices button").forEach((b) => b.addEventListener("click", () => { que = b.dataset.que; dibujarTintas(); }));
  $("#retoqueListo").addEventListener("click", () => { if (hecha) alTerminar({ borrados, trazos, firmas }); });

  return { abrir, cerrar() { base = hecha = caja = null; imagenes = []; } };
})();

/* =========================================================
   El papelito para firmar. La firma se guarda con fondo
   transparente, asi se puede poner arriba de cualquier hoja.
   ========================================================= */
const Firma = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s), d = $("#pad"), c = $("#lienzoFirma"), x = c.getContext("2d");
  let trazos = [], actual = null, tinta = "#16181f", alUsar = null;
  const E = 3;   // se dibuja a mas resolucion que la pantalla, para que no se vea pixelada

  function abrir(usar) {
    alUsar = usar; trazos = []; d.showModal();
    c.width = c.clientWidth * E; c.height = c.clientHeight * E; pintar();
  }
  function pintar() {
    x.clearRect(0, 0, c.width, c.height); x.lineCap = x.lineJoin = "round"; x.strokeStyle = x.fillStyle = tinta;
    for (const t of trazos) {
      if (t.length === 1) { x.beginPath(); x.arc(t[0].x, t[0].y, 1.7 * E, 0, 7); x.fill(); continue; }
      // Curvas entre puntos medios; mas rapido el dedo, mas fina la linea.
      let g = 2.6 * E;
      for (let i = 1; i < t.length; i++) {
        const a = t[Math.max(0, i - 2)], b = t[i - 1], e = t[i], v = Math.hypot(e.x - b.x, e.y - b.y) / Math.max(1, e.t - b.t) / E;
        g += (Math.max(1.5, 3.4 - v * 1.1) * E - g) * 0.3;
        x.lineWidth = g; x.beginPath(); x.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); x.quadraticCurveTo(b.x, b.y, (b.x + e.x) / 2, (b.y + e.y) / 2); x.stroke();
      }
    }
    $("#firmaUsar").disabled = !trazos.length;
    document.querySelectorAll("#tintas [data-valor]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === tinta));
  }
  const punto = (e) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * E, y: (e.clientY - r.top) * E, t: e.timeStamp }; };
  c.addEventListener("pointerdown", (e) => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (err) {} actual = [punto(e)]; trazos.push(actual); pintar(); });
  c.addEventListener("pointermove", (e) => { if (!actual) return; (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach((q) => actual.push(punto(q))); pintar(); });
  ["pointerup", "pointercancel"].forEach((n) => c.addEventListener(n, () => { actual = null; }));
  document.querySelectorAll("#tintas [data-valor]").forEach((b) => b.addEventListener("click", () => { tinta = b.dataset.valor; pintar(); }));
  $("#firmaBorrar").addEventListener("click", () => { trazos = []; pintar(); });
  $("#firmaUsar").addEventListener("click", async () => {
    // Se recorta al tamano justo de la firma.
    const ps = trazos.flat(), m = 5 * E, x0 = Math.max(0, Math.min(...ps.map((p) => p.x)) - m), y0 = Math.max(0, Math.min(...ps.map((p) => p.y)) - m);
    const x1 = Math.min(c.width, Math.max(...ps.map((p) => p.x)) + m), y1 = Math.min(c.height, Math.max(...ps.map((p) => p.y)) + m);
    const r = Imagen.lienzo(x1 - x0, y1 - y0); r.getContext("2d").drawImage(c, -x0, -y0);
    const img = await new Promise((ok) => r.toBlob(ok, "image/png"));
    d.close(); await Guardado.guardarFirma(img).catch(() => {}); alUsar(img);
  });
  return { abrir };
})();

/* El papelito para escribir un texto y elegirle el color. */
const Papelito = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s), d = $("#papelito"), t = $("#papelitoTexto"), botones = [...document.querySelectorAll("#papelitoColores [data-valor]")];
  let color = "#16181f", alPoner = null;
  const marcar = () => botones.forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === color));
  botones.forEach((b) => b.addEventListener("click", () => { color = b.dataset.valor; marcar(); }));
  $("#papelitoFecha").addEventListener("click", () => { t.value += (t.value && !/\s$/.test(t.value) ? " " : "") + new Date().toLocaleDateString("es-AR"); });
  $("#papelitoListo").addEventListener("click", () => { const v = t.value.replace(/\s+$/, ""); d.close(); if (v.trim()) alPoner(v, color); });
  return { abrir(antes, poner) { alPoner = poner; t.value = antes ? antes.t : ""; if (antes) color = antes.color; marcar(); d.showModal(); t.focus(); } };
})();
