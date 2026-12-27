/* =========================================================
   pdf.js — abre archivos PDF y arma los que se exportan.
   Para abrir usa pdf.js (de Mozilla) y para armar, jsPDF.
   ========================================================= */
const Pdf = (() => {
  "use strict";
  // pixeles del lado largo de cada pagina y compresion del JPEG (0 a 1)
  const CALIDAD = { liviano: [1300, 0.6], normal: [2000, 0.78], maxima: [2600, 0.9] };
  const HOJAS = { a4: [210, 297], letter: [215.9, 279.4] };
  const respiro = () => new Promise((r) => setTimeout(r, 0));

  // La pagina tal como sale en cualquier formato, con marca de agua y numero.
  async function final(doc, paginas, i) {
    const p = paginas[i], [lado] = CALIDAD[doc.calidad], c = await Imagen.procesar(p, p.tipo === "dni" ? Math.max(3000, lado) : lado);
    return Imagen.terminar(c, { agua: (doc.agua || "").trim(), numero: doc.numerar === "1" ? (i + 1) + " / " + paginas.length : "" });
  }

  async function crear(doc, paginas, avisar, clave) {
    await Word.cargar("lib/jspdf.umd.min.js");
    const { jsPDF } = window.jspdf, comp = CALIDAD[doc.calidad][1];
    // Con contrasena, el PDF sale cifrado: sin la clave no se abre.
    const cifrado = clave ? { encryption: { userPassword: clave, ownerPassword: clave, userPermissions: ["print", "modify", "copy", "annot-forms"] } } : {};
    let pdf = null;
    for (let i = 0; i < paginas.length; i++) {
      avisar("Armando la página " + (i + 1) + " de " + paginas.length + "…"); await respiro();
      const dni = paginas[i].tipo === "dni";      // va siempre en A4 y sin margen, para respetar el tamano real
      const c = await final(doc, paginas, i), bytes = new Uint8Array(await (await Imagen.aBlob(c, comp)).arrayBuffer());
      const acostada = c.width > c.height, margen = dni ? 0 : +doc.margen, hoja = dni ? "a4" : doc.hoja;
      let W, H;
      if (hoja === "justa") {
        const largo = 297; W = acostada ? largo : largo * c.width / c.height; H = acostada ? largo * c.height / c.width : largo;
      } else { [W, H] = HOJAS[hoja]; if (acostada) [W, H] = [H, W]; }
      const dir = W > H ? "landscape" : "portrait";
      if (!pdf) pdf = new jsPDF({ unit: "mm", format: [W, H], orientation: dir, ...cifrado }); else pdf.addPage([W, H], dir);
      const e = Math.min((W - margen * 2) / c.width, (H - margen * 2) / c.height), w = c.width * e, h = c.height * e, x = (W - w) / 2, y = (H - h) / 2;
      if (paginas[i].ocr) textoInvisible(pdf, paginas[i].ocr.lineas, x, y, w, h);
      pdf.addImage(bytes, "JPEG", x, y, w, h, undefined, "NONE");
    }
    pdf.setProperties({ title: doc.nombre, creator: "Escáner PDF" });
    return new File([pdf.output("arraybuffer")], nombreArchivo(doc.nombre) + ".pdf", { type: "application/pdf" });
  }
  /* Si ya se leyo el texto de la pagina, se escribe debajo de la imagen: no se ve,
     pero el PDF permite buscar palabras y copiar. */
  function textoInvisible(pdf, lineas, x, y, w, h) {
    pdf.setFont("helvetica", "normal");
    for (const l of lineas) {
      const t = l.t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\xff]/g, " "); if (!t.trim()) continue;
      const mm = Math.max(0.8, l.h * h), pt = mm * 0.82 * 72 / 25.4; pdf.setFontSize(pt);
      const ancho = pdf.getTextWidth(t) || 1;
      pdf.text(t, x + l.x * w, y + (l.y + l.h * 0.8) * h, { renderingMode: "invisible", horizontalScale: Math.min(3, Math.max(0.3, l.w * w / ancho)) });
    }
  }

  async function imagenes(doc, paginas, avisar) {
    const salen = [], base = nombreArchivo(doc.nombre);
    for (let i = 0; i < paginas.length; i++) {
      avisar("Preparando la imagen " + (i + 1) + " de " + paginas.length + "…"); await respiro();
      const b = await Imagen.aBlob(await final(doc, paginas, i), Math.max(0.85, CALIDAD[doc.calidad][1]));
      salen.push(new File([b], base + (paginas.length > 1 ? " " + (i + 1) : "") + ".jpg", { type: "image/jpeg" }));
    }
    return salen;
  }

  /* ---------- Abrir un PDF: cada hoja pasa a ser una pagina ---------- */
  async function abrir(archivo, avisar) {
    avisar("Abriendo el PDF…");
    const base = new URL("lib/pesado/", document.baseURI).href, lector = await import(base + "pdf.min.mjs");
    lector.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    const tarea = lector.getDocument({ data: await archivo.arrayBuffer(), isEvalSupported: false, useSystemFonts: true });
    tarea.onPassword = (poner, motivo) => { const c = window.prompt(motivo === 2 ? "Esa contraseña no es. Probá de nuevo:" : "Este PDF tiene contraseña:"); if (c === null) tarea.destroy(); else poner(c); };
    const pdf = await tarea.promise, salen = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      avisar("Abriendo la hoja " + i + " de " + pdf.numPages + "…"); await respiro();
      const h = await pdf.getPage(i), uno = h.getViewport({ scale: 1 }), v = h.getViewport({ scale: Math.min(6, 2300 / Math.max(uno.width, uno.height)) });
      const c = Imagen.lienzo(v.width, v.height), x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      await h.render({ canvasContext: x, viewport: v }).promise;
      const p = { id: Imagen.nuevoId(), tipo: "foto", original: await Imagen.aBlob(c, 0.92), puntos: null, filtro: "original", rot: 0, mini: null };
      p.mini = await Imagen.miniatura(p, c); p.ocr = await textoDe(h, v); salen.push(p); h.cleanup();
    }
    tarea.destroy();
    return salen;
  }
  // Muchos PDF ya traen el texto adentro: se aprovecha y no hace falta leerlo de la imagen.
  async function textoDe(hoja, v) {
    const { items } = await hoja.getTextContent(), lineas = []; let actual = null;
    for (const it of items) {
      if (!it.str) { if (it.hasEOL) actual = null; continue; }
      const [a, b] = v.convertToViewportPoint(it.transform[4], it.transform[5]), alto = Math.hypot(it.transform[2], it.transform[3]) * v.scale, x = a / v.width, y = (b - alto * 0.8) / v.height, w = it.width * v.scale / v.width, h = alto / v.height;
      if (actual && Math.abs(actual.y - y) < h * 0.5) { actual.t += it.str; actual.w = Math.max(actual.w, x + w - actual.x); }
      else if (it.str.trim()) { actual = { t: it.str, x, y, w, h }; lineas.push(actual); }
      if (it.hasEOL) actual = null;
    }
    if (lineas.map((l) => l.t).join("").trim().length < 12) return null;
    const parrafos = []; let antes = null;
    for (const l of lineas) {
      if (antes && l.y - antes.y < antes.h * 1.75 && l.y >= antes.y && Math.abs(l.h - antes.h) < antes.h * 0.2 && antes.w > 0.55) parrafos[parrafos.length - 1] += " " + l.t.trim(); else parrafos.push(l.t.trim());
      antes = l;
    }
    return { lineas, parrafos };
  }

  const nombreArchivo = (n) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "documento";
  const puedeCompartir = (archivos) => !!(navigator.canShare && navigator.canShare({ files: archivos }));
  async function guardar(archivos) {
    for (const archivo of archivos) {
      const url = URL.createObjectURL(archivo), a = document.createElement("a");
      a.href = url; a.download = archivo.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (archivos.length > 1) await new Promise((r) => setTimeout(r, 450));
    }
  }
  const peso = (b) => b < 1e6 ? Math.max(1, Math.round(b / 1000)) + " KB" : (b / 1e6).toFixed(1).replace(".", ",") + " MB";

  return { crear, imagenes, abrir, guardar, puedeCompartir, peso, nombreArchivo };
})();
