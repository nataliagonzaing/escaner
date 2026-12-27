/* =========================================================
   word.js — documentos de Word (.docx) a paginas.
   docx-preview arma el documento como una pagina web y
   html2canvas le saca una "foto" a cada hoja.
   Las bibliotecas se cargan recien cuando hacen falta.
   ========================================================= */
const Word = (() => {
  "use strict";
  const cargadas = {};
  function cargar(ruta) {
    return cargadas[ruta] || (cargadas[ruta] = new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = ruta; s.onload = ok;
      s.onerror = () => { delete cargadas[ruta]; mal(new Error("biblioteca")); };
      document.head.appendChild(s);
    }));
  }

  async function paginas(archivo, avisar) {
    const taller = document.querySelector("#tallerWord");
    try {
      await cargar("lib/jszip.min.js"); await cargar("lib/docx-preview.min.js"); await cargar("lib/html2canvas.min.js");
      taller.textContent = "";
      await window.docx.renderAsync(await archivo.arrayBuffer(), taller, null, {
        className: "docx", inWrapper: true, breakPages: true, experimental: true
      });
      const hojas = [...taller.querySelectorAll("section.docx")], salen = [];
      if (!hojas.length) throw new Error("vacio");
      for (const hoja of hojas) {
        avisar("Convirtiendo el Word, hoja " + (salen.length + 1) + "…");
        await new Promise((r) => setTimeout(r, 0));
        const est = getComputedStyle(hoja), escala = 2;
        const altoHoja = parseFloat(est.minHeight) || hoja.offsetWidth * 1.414;
        const c = await window.html2canvas(hoja, { scale: escala, backgroundColor: "#ffffff", logging: false });
        for (const parte of cortar(c, altoHoja * escala, parseFloat(est.paddingTop) * escala, parseFloat(est.paddingBottom) * escala)) {
          const p = { id: Imagen.nuevoId(), tipo: "foto", original: await Imagen.aBlob(parte, 0.92), puntos: null, filtro: "original", rot: 0, mini: null };
          p.mini = await Imagen.miniatura(p, parte);
          salen.push(p);
        }
      }
      return salen;
    } finally { taller.textContent = ""; }
  }

  /* Si el Word no trae marcados los saltos de pagina, todo sale en una sola
     hoja larguisima. Aca se corta en hojas del tamano correcto, buscando un
     renglon en blanco para no partir la letra al medio. */
  function cortar(c, alto, arriba, abajo) {
    if (c.height <= alto * 1.08) return [c];
    const ctx = c.getContext("2d"), util = Math.floor(alto - arriba - abajo), partes = [];
    const enBlanco = (y) => {
      const d = ctx.getImageData(0, y, c.width, 1).data;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) return false;
      return true;
    };
    let y = Math.floor(arriba); const fin = c.height - Math.floor(abajo);
    while (y < fin - 4) {
      let corte = Math.min(fin, y + util);
      if (corte < fin) {
        let k = corte; const limite = y + util * 0.6;
        while (k > limite && !(enBlanco(k) && enBlanco(k - 1) && enBlanco(k + 1))) k--;
        if (k > limite) corte = k;
      }
      const p = Imagen.lienzo(c.width, alto), x = p.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, p.width, p.height);
      x.drawImage(c, 0, y, c.width, corte - y, 0, Math.floor(arriba), c.width, corte - y);
      partes.push(p);
      y = corte;
      while (y < fin && enBlanco(y)) y++;   // el blanco del corte no pasa a la hoja siguiente
    }
    return partes;
  }

  return { paginas, cargar };
})();
