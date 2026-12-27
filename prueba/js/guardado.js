/* =========================================================
   guardado.js — la memoria de la app (IndexedDB).
   IndexedDB es una base de datos que vive dentro del navegador:
   los documentos quedan en el telefono y no salen a internet.

   docs:    { id, nombre, creado, modificado, hoja, margen, calidad, paginas:[ids], mini }
   paginas: { id, tipo:'foto'|'word', original, puntos, filtro, rot, mini }
            original y mini son imagenes JPEG (Blob).
   ========================================================= */
const Guardado = (() => {
  "use strict";
  let base = null;
  const memoria = { docs: new Map(), paginas: new Map() };   // plan B si no hay IndexedDB

  async function abrir() {
    try {
      base = await new Promise((ok, mal) => {
        const p = indexedDB.open("escaner-pdf", 1);
        p.onupgradeneeded = () => {
          p.result.createObjectStore("docs", { keyPath: "id" });
          p.result.createObjectStore("paginas", { keyPath: "id" });
        };
        p.onsuccess = () => ok(p.result);
        p.onerror = () => mal(p.error);
        p.onblocked = () => mal(new Error("bloqueada"));
      });
      // Pide que el telefono no borre los documentos si le falta espacio.
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) { base = null; }
    return !!base;
  }
  function pedir(almacen, modo, tarea) {
    return new Promise((ok, mal) => {
      const t = base.transaction(almacen, modo);
      const p = tarea(t.objectStore(almacen));
      t.oncomplete = () => ok(p && p.result);
      t.onerror = t.onabort = () => mal(t.error || new Error("guardado"));
    });
  }
  const leer = (a, id) => base ? pedir(a, "readonly", (s) => s.get(id)) : Promise.resolve(memoria[a].get(id));
  const todos = (a) => base ? pedir(a, "readonly", (s) => s.getAll()) : Promise.resolve([...memoria[a].values()]);
  const poner = (a, v) => base ? pedir(a, "readwrite", (s) => s.put(v)) : Promise.resolve(memoria[a].set(v.id, v));
  const sacar = (a, id) => base ? pedir(a, "readwrite", (s) => s.delete(id)) : Promise.resolve(memoria[a].delete(id));

  return {
    abrir,
    documentos: async () => (await todos("docs")).sort((a, b) => b.modificado - a.modificado),
    documento: (id) => leer("docs", id),
    guardarDocumento: (d) => poner("docs", d),
    pagina: (id) => leer("paginas", id),
    guardarPagina: (p) => poner("paginas", p),
    borrarPagina: (id) => sacar("paginas", id),
    async borrarDocumento(d) {
      for (const id of d.paginas) await sacar("paginas", id);
      await sacar("docs", d.id);
    }
  };
})();
