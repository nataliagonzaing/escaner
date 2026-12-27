/* =========================================================
   camara.js — camara propia, con la hoja marcada en vivo.
   Varias veces por segundo se achica lo que ve la camara,
   se busca la hoja y se dibuja el marco de color encima.
   ========================================================= */
const Camara = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const color = (n) => getComputedStyle(document.documentElement).getPropertyValue("--" + n).trim();   // colores definidos en app.css
  const video = $("#video"), guia = $("#guia"), pista = $("#pista"), escena = $("#escena");
  let flujo = null, reloj = 0, alSacar = null, marco = null, perdidas = 0, quieta = 0, ocupada = false, yaSalio = false;
  let auto = false, consigna = "Apuntá a la hoja", hallada = "Hoja encontrada";
  try { auto = localStorage.getItem("escaner.fotoAutomatica") === "1"; } catch (e) {}

  let lentes = [], cualLente = "";
  // Algunos telefonos tienen varias camaras atras y el navegador puede elegir una que no enfoca de cerca.
  async function verLentes() {
    try { lentes = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"); } catch (e) { lentes = []; }
    $("#lente").hidden = lentes.length < 2;
  }
  $("#lente").addEventListener("click", async () => {
    const via = flujo && flujo.getVideoTracks()[0], ahora = via ? via.getSettings().deviceId : "", k = lentes.findIndex((l) => l.deviceId === ahora);
    cualLente = lentes[(k + 1) % lentes.length].deviceId; const saca = alSacar; cerrar();
    try { await abrir(saca); localStorage.setItem("escaner.lente", cualLente); } catch (e) { cualLente = ""; await abrir(saca).catch(() => {}); }
  });
  try { cualLente = localStorage.getItem("escaner.lente") || ""; } catch (e) {}

  async function abrir(cuandoSaca) {
    alSacar = cuandoSaca;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("sin camara");
    flujo = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { ...(cualLente ? { deviceId: { ideal: cualLente } } : { facingMode: { ideal: "environment" } }), width: { ideal: 1920 }, height: { ideal: 1440 } }
    });
    video.srcObject = flujo;
    await video.play().catch(() => {});
    verLentes();
    const via = flujo.getVideoTracks()[0];
    const puede = via.getCapabilities ? via.getCapabilities() : {};
    $("#linterna").hidden = !puede.torch;
    $("#linterna").setAttribute("aria-pressed", "false");
    if (puede.focusMode && puede.focusMode.includes("continuous")) via.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
    marco = null; quieta = 0; yaSalio = false; ocupada = false;
    $("#autom").setAttribute("aria-pressed", auto);
    $("#disparar").disabled = false;
    clearTimeout(reloj); mirar();
  }
  function cerrar() {
    clearTimeout(reloj); reloj = 0;
    if (flujo) flujo.getTracks().forEach((t) => t.stop());
    flujo = null; video.srcObject = null;
  }

  function mirar() {
    if (!flujo) return;
    const t0 = performance.now();
    if (video.videoWidth && !ocupada) {
      const p = Imagen.pixeles(Imagen.dibujar(video, 240));
      const r = Motor.detectar(p.data, p.width, p.height);
      if (r) {
        perdidas = 0;
        const salto = marco ? Math.max(...r.puntos.map((q, i) => Math.hypot(q.x - marco[i].x, q.y - marco[i].y))) : 1;
        // Suavizado: si se movio poco, el marco se acerca de a poco y no tiembla.
        marco = salto < 0.12 ? marco.map((m, i) => ({ x: m.x + (r.puntos[i].x - m.x) * 0.5, y: m.y + (r.puntos[i].y - m.y) * 0.5 })) : r.puntos;
        quieta = salto < 0.018 && r.confianza > 0.7 ? quieta + 1 : 0;
        if (salto > 0.08) yaSalio = false;
      } else if (++perdidas > 4) { marco = null; quieta = 0; yaSalio = false; }
      dibujarGuia();
      if (auto && !yaSalio && quieta >= 7) { yaSalio = true; sacar(); }
    }
    // Descansa un rato entre busquedas, para no gastar bateria de mas.
    reloj = setTimeout(mirar, Math.max(60, (performance.now() - t0) * 1.2));
  }

  function dibujarGuia() {
    const w = escena.clientWidth, h = escena.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (guia.width !== Math.round(w * dpr) || guia.height !== Math.round(h * dpr)) { guia.width = Math.round(w * dpr); guia.height = Math.round(h * dpr); }
    const x = guia.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    let texto = consigna;
    if (marco) {
      const e = Math.min(w / video.videoWidth, h / video.videoHeight), vw = video.videoWidth * e, vh = video.videoHeight * e;
      const q = marco.map((p) => [(w - vw) / 2 + p.x * vw, (h - vh) / 2 + p.y * vh]);
      x.beginPath(); q.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath();
      x.fillStyle = x.strokeStyle = color("acento"); x.globalAlpha = 0.16; x.fill();
      x.lineWidth = 2; x.globalAlpha = 0.75; x.stroke(); x.globalAlpha = 1;
      // Esquinas gruesas: primero un borde oscuro, para que se vean sobre cualquier mesa.
      x.lineCap = x.lineJoin = "round";
      [[12, "noche"], [7, "acento"]].forEach(([grueso, tono]) => { x.lineWidth = grueso; x.strokeStyle = color(tono); q.forEach((p, i) => {
        const a = q[(i + 3) % 4], b = q[(i + 1) % 4], hacia = (o) => { const d = Math.hypot(o[0] - p[0], o[1] - p[1]) || 1, k = Math.min(30, d * 0.25) / d; return [p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k]; };
        x.beginPath(); x.moveTo(...hacia(a)); x.lineTo(...p); x.lineTo(...hacia(b)); x.stroke();
      }); });
      texto = auto && !yaSalio ? "No te muevas…" : hallada;
      if (auto && yaSalio) texto = consigna === "Apuntá a la hoja" ? "Listo, poné la siguiente hoja" : consigna;
    }
    if (pista.textContent !== texto) pista.textContent = texto;
  }

  async function sacar() {
    if (ocupada || !flujo) return;
    ocupada = true; $("#disparar").disabled = true;
    escena.classList.remove("disparo"); void escena.offsetWidth; escena.classList.add("disparo");
    if (navigator.vibrate) navigator.vibrate(30);
    try { await alSacar(await foto()); }
    finally { ocupada = false; quieta = 0; $("#disparar").disabled = false; }
  }
  // Foto en la mejor resolucion del telefono; si no se puede, el cuadro del video.
  async function foto() {
    const via = flujo.getVideoTracks()[0];
    if (window.ImageCapture) {
      try {
        const ic = new ImageCapture(via), cap = await ic.getPhotoCapabilities(), pide = {};
        if (cap.imageWidth && cap.imageWidth.max > 0) { pide.imageWidth = cap.imageWidth.max; pide.imageHeight = cap.imageHeight.max; }
        const b = await Promise.race([ic.takePhoto(pide), new Promise((_, no) => setTimeout(() => no(new Error("demora")), 4000))]);
        if (b && b.size > 5000) return b;
      } catch (e) { /* sigue con el video */ }
    }
    return Imagen.aBlob(Imagen.dibujar(video, 2600), 0.92);
  }

  $("#disparar").addEventListener("click", sacar);
  $("#autom").addEventListener("click", (e) => {
    auto = !auto; yaSalio = false; quieta = 0;
    e.currentTarget.setAttribute("aria-pressed", auto);
    try { localStorage.setItem("escaner.fotoAutomatica", auto ? "1" : "0"); } catch (err) {}
  });
  $("#linterna").addEventListener("click", async (e) => {
    const b = e.currentTarget, on = b.getAttribute("aria-pressed") !== "true";
    try { await flujo.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); b.setAttribute("aria-pressed", on); } catch (err) {}
  });
  document.addEventListener("visibilitychange", () => {
    if (!flujo) return;
    clearTimeout(reloj);
    if (!document.hidden) { video.play().catch(() => {}); mirar(); }
  });

  return { abrir, cerrar, sacando: () => ocupada, indicar(sinHoja, conHoja) { consigna = sinHoja; hallada = conHoja; } };
})();
