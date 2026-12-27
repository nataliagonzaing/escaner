/* =========================================================
   copia.js — copia de seguridad de todos los documentos.
   Un zip con las imagenes sueltas y un datos.json que dice
   como se arma cada documento.
   ========================================================= */
const Copia = (() => {
  "use strict";
  async function crear(avisar) {
    await Word.cargar("lib/jszip.min.js");
    const z = new window.JSZip(), docs = await Guardado.documentos(), paginas = []; let n = 0;
    // Las imagenes no entran en un JSON: se guardan aparte y queda anotado el nombre.
    const separar = (v) => {
      if (v instanceof Blob) { const f = "imagenes/" + n++ + (v.type === "image/png" ? ".png" : ".jpg"); z.file(f, v, { compression: "STORE" }); return { imagen: f }; }
      if (Array.isArray(v)) return v.map(separar);
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, q]) => [k, separar(q)]));
      return v;
    };
    for (let i = 0; i < docs.length; i++) {
      avisar("Copiando el documento " + (i + 1) + " de " + docs.length + "…");
      for (const id of docs[i].paginas) { const p = await Guardado.pagina(id); if (p) paginas.push(separar(p)); }
    }
    z.file("datos.json", JSON.stringify({ app: "escaner-pdf", formato: 1, docs: docs.map((d) => separar({ ...d, mini: null })), paginas }));
    const b = await z.generateAsync({ type: "blob" }, (m) => avisar("Armando la copia: " + Math.round(m.percent) + " %"));
    const h = new Date();
    return new File([b], "Copia Escaner PDF " + h.getFullYear() + "-" + String(h.getMonth() + 1).padStart(2, "0") + "-" + String(h.getDate()).padStart(2, "0") + ".zip", { type: "application/zip" });
  }
  async function recuperar(archivo, avisar) {
    await Word.cargar("lib/jszip.min.js"); avisar("Leyendo la copia…");
    const z = await window.JSZip.loadAsync(archivo), datos = JSON.parse(await z.file("datos.json").async("string"));
    if (datos.app !== "escaner-pdf") throw new Error("otra cosa");
    const juntar = async (v) => {
      if (v && typeof v.imagen === "string") return new Blob([await z.file(v.imagen).async("arraybuffer")], { type: v.imagen.endsWith(".png") ? "image/png" : "image/jpeg" });
      if (Array.isArray(v)) return Promise.all(v.map(juntar));
      if (v && typeof v === "object") { const o = {}; for (const [k, q] of Object.entries(v)) o[k] = await juntar(q); return o; }
      return v;
    };
    const minis = {};
    for (let i = 0; i < datos.paginas.length; i++) {
      avisar("Recuperando la página " + (i + 1) + " de " + datos.paginas.length + "…");
      const p = await juntar(datos.paginas[i]); minis[p.id] = p.mini; await Guardado.guardarPagina(p);
    }
    for (const d of datos.docs) await Guardado.guardarDocumento({ ...d, mini: minis[d.paginas[0]] || null });
    return datos.docs.length;
  }
  return { crear, recuperar };
})();
