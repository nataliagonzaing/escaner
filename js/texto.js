/* =========================================================
   texto.js — leer lo que dice una pagina (OCR) y pasarlo a Word.
   Usa Tesseract, que corre adentro del telefono. Pesa unos 6 MB:
   se baja la primera vez que se usa y despues anda sin internet.
   ========================================================= */
const Texto = (() => {
  "use strict";
  let lector = null, contar = () => {};

  async function preparar(avisar) {
    if (lector) return lector;
    avisar("Preparando el lector. La primera vez baja unos 6 MB…");
    await Word.cargar("lib/pesado/tesseract.min.js");
    const base = new URL("lib/pesado/", document.baseURI).href;
    lector = await window.Tesseract.createWorker("spa", 1, {
      workerPath: base + "worker.min.js", corePath: base + "tesseract-core-simd-lstm.wasm.js", langPath: base.slice(0, -1),
      workerBlobURL: false, gzip: true, cacheMethod: "none",
      logger: (m) => { if (m.status === "recognizing text") contar(m.progress); }
    });
    return lector;
  }

  // Devuelve { parrafos, lineas } y lo deja anotado en la pagina.
  async function leer(pagina, avisar, cual = "") {
    if (pagina.ocr) return pagina.ocr;
    const l = await preparar(avisar);
    // En grises y sin sombras se lee mejor que en color.
    const c = await Imagen.procesar({ ...pagina, filtro: "gris", ajustes: null }, 2400);
    contar = (q) => avisar("Leyendo el texto" + cual + ": " + Math.round(q * 100) + " %"); contar(0);
    const { data } = await l.recognize(c, {}, { text: true, blocks: true });
    const parrafos = [], lineas = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs) {
      const buenas = p.lines.filter((n) => n.confidence > 35 && n.text.trim()); if (!buenas.length) continue;
      // Si el renglon termina con guion, la palabra sigue abajo.
      parrafos.push(buenas.map((n) => n.text.trim()).join(" ").replace(/([a-záéíóúñ])- ([a-záéíóúñ])/g, "$1$2").replace(/^[*+«e¢] (?=[A-ZÁÉÍÓÚÑ])/, "• "));
      buenas.forEach((n) => lineas.push({ t: n.text.trim(), x: n.bbox.x0 / c.width, y: n.bbox.y0 / c.height, w: (n.bbox.x1 - n.bbox.x0) / c.width, h: (n.bbox.y1 - n.bbox.y0) / c.height }));
    }
    return (pagina.ocr = { parrafos, lineas });
  }

  /* Un .docx es un zip con archivos XML adentro. Este es el mas simple posible.
     hojas: una lista de parrafos por cada pagina. */
  async function aWord(nombre, hojas) {
    await Word.cargar("lib/jszip.min.js");
    const xml = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
    const parrafo = (t) => '<w:p><w:r><w:t xml:space="preserve">' + xml(t) + "</w:t></w:r></w:p>";
    const salto = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>', w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const z = new window.JSZip();
    z.file("[Content_Types].xml", cab + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
    z.file("_rels/.rels", cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file("word/_rels/document.xml.rels", cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file("word/styles.xml", cab + "<w:styles " + w + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="es-AR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>');
    z.file("word/document.xml", cab + "<w:document " + w + "><w:body>" + hojas.map((h) => h.map(parrafo).join("")).join(salto) + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>');
    const tipo = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    return new File([await z.generateAsync({ type: "blob", compression: "DEFLATE" })], Pdf.nombreArchivo(nombre) + ".docx", { type: tipo });
  }
  const aTxt = (nombre, hojas) => new File([hojas.map((h) => h.join("\n\n")).join("\n\n\n")], Pdf.nombreArchivo(nombre) + ".txt", { type: "text/plain" });

  return { leer, aWord, aTxt };
})();
