/* =========================================================
   recorte.js — mover las cuatro esquinas con el dedo.
   La lupa muestra la zona de la esquina en la otra punta de la
   pantalla, porque el dedo la tapa.
   ========================================================= */
const Recorte = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const color = (n) => getComputedStyle(document.documentElement).getPropertyValue("--" + n).trim();   // colores definidos en app.css
  const c = $("#lienzoRecorte"), x = c.getContext("2d");
  let img = null, pts = null, caja = null, dpr = 1, agarre = null, alTerminar = null, vueltas = 0;
  const TODA = () => [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

  async function abrir(pagina, listo) {
    const f = await Imagen.abrir(pagina.original);
    img = Imagen.dibujar(f, 1800, pagina.rot); if (f.close) f.close();
    pts = (pagina.puntos || TODA()).map((p) => ({ ...p }));
    alTerminar = listo; agarre = null; vueltas = 0;
    requestAnimationFrame(medir);
  }
  function medir() {
    if (!img) return;
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const m = 26, e = Math.min((w - m * 2) / img.width, (h - m * 2) / img.height);
    caja = { x: (w - img.width * e) / 2, y: (h - img.height * e) / 2, w: img.width * e, h: img.height * e };
    pintar();
  }
  const enPantalla = (p) => [caja.x + p.x * caja.w, caja.y + p.y * caja.h];

  function pintar() {
    const w = c.width / dpr, h = c.height / dpr, q = pts.map(enPantalla);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    x.imageSmoothingQuality = "high";
    x.drawImage(img, caja.x, caja.y, caja.w, caja.h);
    // Se oscurece lo que queda afuera.
    x.fillStyle = "rgba(5,7,26,.62)"; x.beginPath(); x.rect(caja.x, caja.y, caja.w, caja.h);
    q.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill("evenodd");
    x.strokeStyle = color("acento"); x.lineWidth = 2.5; x.beginPath(); q.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.stroke();
    // Manijas de los lados: mueven dos esquinas juntas.
    q.forEach((p, i) => {
      const s = q[(i + 1) % 4], mx = (p[0] + s[0]) / 2, my = (p[1] + s[1]) / 2, a = Math.atan2(s[1] - p[1], s[0] - p[0]);
      x.save(); x.translate(mx, my); x.rotate(a); x.fillStyle = color("acento"); x.beginPath(); x.roundRect(-17, -5, 34, 10, 5); x.fill(); x.restore();
    });
    q.forEach((p, i) => {
      x.beginPath(); x.arc(p[0], p[1], 14, 0, 7); x.fillStyle = agarre && agarre.i === i && !agarre.lado ? color("acento") : color("principal"); x.fill();
      x.lineWidth = 4; x.strokeStyle = color("acento"); x.stroke();
    });
    if (agarre && !agarre.lado) lupa(pts[agarre.i], q[agarre.i], w);
  }
  function lupa(p, [px, py], w) {
    const r = Math.min(78, w * 0.2), izq = px > w / 2, cx = izq ? r + 12 : w - r - 12, cy = r + 6, zoom = 3;
    const e = caja.w / img.width * zoom;
    x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = color("noche"); x.fill(); x.clip();
    x.drawImage(img, cx - p.x * img.width * e, cy - p.y * img.height * e, img.width * e, img.height * e);
    const q = pts.map((s) => [cx + (s.x - p.x) * img.width * e, cy + (s.y - p.y) * img.height * e]);
    x.strokeStyle = color("acento"); x.lineWidth = 2; x.beginPath(); q.forEach((s, i) => i ? x.lineTo(...s) : x.moveTo(...s)); x.closePath(); x.stroke();
    x.strokeStyle = color("principal"); x.lineWidth = 2; x.beginPath(); x.moveTo(cx - 11, cy); x.lineTo(cx + 11, cy); x.moveTo(cx, cy - 11); x.lineTo(cx, cy + 11); x.stroke();
    x.restore(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.lineWidth = 4; x.strokeStyle = "#fff"; x.stroke();
  }

  /* No se acepta un movimiento si las esquinas se cruzan, o si un lado pasa al otro
     del de enfrente: la hoja quedaria dada vuelta, como en un espejo. */
  const sirve = (q) => Motor.convexo(q) && q.reduce((s, a, i) => { const b = q[(i + 1) % 4]; return s + a.x * b.y - b.x * a.y; }, 0) > 0.01;
  const lugar = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener("pointerdown", (e) => {
    if (!caja) return;
    const [ex, ey] = lugar(e), q = pts.map(enPantalla);
    let mejor = null, dist = 64;
    q.forEach((p, i) => { const d = Math.hypot(p[0] - ex, p[1] - ey); if (d < dist) { dist = d; mejor = { i }; } });
    if (!mejor) { dist = 40; q.forEach((p, i) => { const s = q[(i + 1) % 4], d = Math.hypot((p[0] + s[0]) / 2 - ex, (p[1] + s[1]) / 2 - ey); if (d < dist) { dist = d; mejor = { i, lado: true }; } }); }
    if (!mejor) return;
    e.preventDefault();
    try { c.setPointerCapture(e.pointerId); } catch (err) {}
    agarre = { ...mejor, ex, ey, antes: pts.map((p) => ({ ...p })) };
    pintar();
  });
  c.addEventListener("pointermove", (e) => {
    if (!agarre) return;
    const [ex, ey] = lugar(e), dx = (ex - agarre.ex) / caja.w, dy = (ey - agarre.ey) / caja.h;
    const nuevos = pts.map((p) => ({ ...p }));
    (agarre.lado ? [agarre.i, (agarre.i + 1) % 4] : [agarre.i]).forEach((i) => {
      nuevos[i] = { x: Math.min(1, Math.max(0, agarre.antes[i].x + dx)), y: Math.min(1, Math.max(0, agarre.antes[i].y + dy)) };
    });
    if (sirve(nuevos)) pts = nuevos;
    pintar();
  });
  const soltar = () => { if (agarre) { agarre = null; pintar(); } };
  c.addEventListener("pointerup", soltar); c.addEventListener("pointercancel", soltar);
  window.addEventListener("resize", medir);

  $("#recorteTodo").addEventListener("click", () => { pts = TODA(); pintar(); });
  $("#recorteGirar").addEventListener("click", () => {
    const g = { rot: 0, puntos: pts }; Imagen.girar(g); pts = g.puntos;
    img = Imagen.dibujar(img, 1800, 90); vueltas = (vueltas + 1) % 4; medir();
  });
  $("#recorteDetectar").addEventListener("click", () => {
    const h = Imagen.buscarHoja(img);
    if (h) { pts = h; pintar(); } else App.avisar("No encontré los bordes. Marcalos con el dedo.");
  });
  $("#recorteListo").addEventListener("click", () => {
    const completa = pts.every((p) => Math.min(p.x, 1 - p.x) < 0.004 && Math.min(p.y, 1 - p.y) < 0.004);
    alTerminar(completa ? null : pts, vueltas);
  });

  return { abrir, cerrar() { img = null; caja = null; } };
})();
