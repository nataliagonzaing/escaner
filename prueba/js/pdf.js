/* =========================================================
   pdf.js — arma el PDF con jsPDF, lo comparte y lo guarda.
   ========================================================= */
const Pdf = (() => {
  "use strict";
  // pixeles del lado largo de cada pagina y compresion del JPEG (0 a 1)
  const CALIDAD = { liviano: [1300, 0.6], normal: [2000, 0.78], maxima: [2600, 0.9] };
  const HOJAS = { a4: [210, 297], letter: [215.9, 279.4] };

  async function crear(doc, paginas, avisar, clave) {
    await Word.cargar("lib/jspdf.umd.min.js");
    const { jsPDF } = window.jspdf, [lado, comp] = CALIDAD[doc.calidad];
    let pdf = null;
    // Con contrasena, el PDF sale cifrado: sin la clave no se abre.
    const cifrado = clave ? { encryption: { userPassword: clave, ownerPassword: clave, userPermissions: ["print", "modify", "copy", "annot-forms"] } } : {};
    for (let i = 0; i < paginas.length; i++) {
      avisar("Armando la página " + (i + 1) + " de " + paginas.length + "…");
      await new Promise((r) => setTimeout(r, 0));
      const dni = paginas[i].tipo === "dni";      // va siempre en A4 y sin margen, para respetar el tamano real
      const c = await Imagen.procesar(paginas[i], dni ? Math.max(3000, lado) : lado);
      const bytes = new Uint8Array(await (await Imagen.aBlob(c, comp)).arrayBuffer());
      const acostada = c.width > c.height, margen = dni ? 0 : +doc.margen, hoja = dni ? "a4" : doc.hoja;
      let W, H;
      if (hoja === "justa") {
        const largo = 297; W = acostada ? largo : largo * c.width / c.height; H = acostada ? largo * c.height / c.width : largo;
      } else { [W, H] = HOJAS[hoja]; if (acostada) [W, H] = [H, W]; }
      const dir = W > H ? "landscape" : "portrait";
      if (!pdf) pdf = new jsPDF({ unit: "mm", format: [W, H], orientation: dir, ...cifrado }); else pdf.addPage([W, H], dir);
      let e = Math.min((W - margen * 2) / c.width, (H - margen * 2) / c.height), w = c.width * e, h = c.height * e;
      pdf.addImage(bytes, "JPEG", (W - w) / 2, (H - h) / 2, w, h, undefined, "NONE");
    }
    pdf.setProperties({ title: doc.nombre, creator: "Escáner PDF" });
    return new File([pdf.output("arraybuffer")], nombreArchivo(doc.nombre), { type: "application/pdf" });
  }

  const nombreArchivo = (n) => (n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "documento") + ".pdf";
  const puedeCompartir = (archivo) => !!(navigator.canShare && navigator.canShare({ files: [archivo] }));

  async function guardar(archivo) {
    const url = URL.createObjectURL(archivo), a = document.createElement("a");
    a.href = url; a.download = archivo.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const peso = (b) => b < 1e6 ? Math.max(1, Math.round(b / 1000)) + " KB" : (b / 1e6).toFixed(1).replace(".", ",") + " MB";

  return { crear, guardar, puedeCompartir, peso };
})();
