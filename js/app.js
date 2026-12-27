/* =========================================================
   app.js — las pantallas y lo que hace cada boton.
   ========================================================= */
const App = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const VERSION = "3.3";    // se ve en Ajustes; subirla junto con CACHE en sw.js
  const VISTAS = ["inicio", "documento", "pagina", "camara", "recorte", "retoque"];
  let actual = null;        // { doc, paginas } del documento abierto
  let indice = 0;           // pagina que se esta mirando
  let vista = "inicio";
  let listos = [];           // archivos recien creados, para compartir o guardar
  let alVolver = null;       // que hacer cuando termine de volver una pantalla

  /* ---------- Navegacion: el boton Atras del telefono vuelve una pantalla ---------- */
  function mostrar(v) {
    if (vista === "camara" && v !== "camara") Camara.cerrar();
    if (vista === "recorte" && v !== "recorte") Recorte.cerrar();
    if (vista === "retoque" && v !== "retoque") Retoque.cerrar();
    if (!deshacer) vencerAviso();
    vista = v;
    if (v !== "inicio") $("#inicio").classList.add("visto");   // la animacion de la portada, una sola vez
    VISTAS.forEach((n) => { $("#" + n).hidden = n !== v; });
    window.scrollTo(0, 0);
  }
  function ir(v) { history.pushState({ v }, ""); mostrar(v); }
  function reemplazar(v) { history.replaceState({ v }, ""); mostrar(v); }
  const volver = () => history.back();
  window.addEventListener("popstate", async (e) => {
    $$("dialog[open]").forEach((d) => d.close());
    const v = (e.state && e.state.v) || "inicio";
    if (v !== "inicio" && !actual) { mostrar("inicio"); return; }
    if (v === "inicio") { await cerrarDocumento(); await dibujarInicio(); if (hayNueva) { mostrar(v); estrenar(); return; } }
    // Si se abrio la camara y no se saco nada, se vuelve directo al inicio.
    if (v === "documento" && vista === "camara" && !actual.paginas.length && !Camara.sacando() && !fallaCamara) { mostrar(v); history.back(); return; }
    if (v === "documento") dibujarDocumento();
    if (v === "camara" || v === "recorte" || v === "retoque") { history.back(); return; }   // no se vuelve a entrar con Adelante
    if (v === "pagina") { if (!actual.paginas[indice]) { history.back(); return; } dibujarPagina(); }
    mostrar(v);
    const f = alVolver; alVolver = null; if (f) f();
  });
  $$("[data-volver]").forEach((b) => b.addEventListener("click", volver));

  /* ---------- Avisos ---------- */
  let relojAviso = 0, deshacer = null, alVencer = null;
  function avisar(texto, volverAtras, siVence) {
    vencerAviso();
    $("#toastTexto").textContent = texto; $("#toastBoton").hidden = !volverAtras; $("#toast").hidden = false;
    deshacer = volverAtras || null; alVencer = siVence || null;
    relojAviso = setTimeout(vencerAviso, volverAtras ? 7000 : 4000);
  }
  function vencerAviso() {
    clearTimeout(relojAviso); $("#toast").hidden = true;
    const f = alVencer; alVencer = deshacer = null; if (f) f();
  }
  $("#toastBoton").addEventListener("click", () => { const f = deshacer; alVencer = deshacer = null; clearTimeout(relojAviso); $("#toast").hidden = true; if (f) f(); });
  function esperar(texto) { $("#espera").hidden = !texto; $("#esperaTexto").textContent = texto || ""; }
  const respiro = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const falloGuardado = () => avisar("No se pudo guardar. Puede que el teléfono esté sin espacio.");

  // Las miniaturas se muestran con direcciones temporales; se liberan al redibujar.
  const urls = new Map();
  const url = (grupo, blob) => { const u = URL.createObjectURL(blob); if (!urls.has(grupo)) urls.set(grupo, []); urls.get(grupo).push(u); return u; };
  const soltarUrls = (grupo) => { (urls.get(grupo) || []).forEach((u) => URL.revokeObjectURL(u)); urls.delete(grupo); };
  const icono = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
  $$("button svg:not([viewBox])").forEach((s) => { s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); });

  /* =========================================================
     Inicio
     ========================================================= */
  let lista = [];
  async function dibujarInicio() {
    lista = await Guardado.documentos().catch(() => []);
    $("#buscar").hidden = lista.length < 6;
    dibujarLista();
  }
  const sinTildes = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function dibujarLista() {
    const busca = $("#buscar").hidden ? "" : sinTildes($("#buscar").value.trim()), ul = $("#documentos");
    soltarUrls("inicio"); ul.textContent = "";
    $("#sinDocumentos").hidden = lista.length > 0; $("#eleccion").hidden = !eligiendo;
    if (eligiendo) {
      const n = eligiendo.length; $("#eleccionTexto").textContent = n ? (n === 1 ? "1 documento elegido" : n + " elegidos. Se juntan en ese orden.") : "Tocá los documentos en el orden en que los querés juntar.";
      $("#eleccionJuntar").disabled = n < 2; $("#eleccionEliminar").disabled = !n;
    }
    lista.filter((d) => sinTildes(d.nombre).includes(busca)).forEach((d) => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.className = "abrir"; b.type = "button";
      const im = document.createElement("img"); im.alt = ""; if (d.mini) im.src = url("inicio", d.mini);
      const t = document.createElement("span"), n = document.createElement("b"), s = document.createElement("small");
      n.textContent = d.nombre;
      s.textContent = cuantas(d.paginas.length) + ", " + cuando(d.modificado);
      t.append(n, s); b.append(im, t);
      if (eligiendo) {
        const n = eligiendo.indexOf(d.id); b.setAttribute("aria-pressed", n >= 0); b.classList.add("elegible");
        const m = document.createElement("i"); m.textContent = n >= 0 ? n + 1 : ""; b.prepend(m);
        b.addEventListener("click", () => { if (n >= 0) eligiendo.splice(n, 1); else eligiendo.push(d.id); dibujarLista(); });
        li.append(b); ul.append(li); return;
      }
      b.addEventListener("click", () => abrirDocumento(d.id));
      const c = document.createElement("button");
      c.className = "ico"; c.type = "button"; c.innerHTML = icono("compartir"); c.setAttribute("aria-label", "Compartir " + d.nombre);
      c.addEventListener("click", async () => { await cargarDocumento(d.id); await crearPdf(); });
      li.append(b, c); ul.append(li);
    });
  }
  $("#buscar").addEventListener("input", dibujarLista);
  // Elegir varios documentos, para juntarlos o eliminarlos.
  let eligiendo = null;
  function elegirVarios(si) { eligiendo = si ? [] : null; dibujarLista(); $("#flotante").hidden = true; if (si) $("#documentos").scrollIntoView({ block: "center" }); }
  $("#juntarDocs").addEventListener("click", () => { if (lista.length) elegirVarios(!eligiendo); else avisar("Todavía no hay documentos para juntar."); });
  $("#eleccionNo").addEventListener("click", () => elegirVarios(false));
  $("#eleccionJuntar").addEventListener("click", async () => {
    const ids = eligiendo; esperar("Juntando los documentos…"); await respiro();
    const docs = lista.filter((d) => ids.includes(d.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    documentoNuevo(docs[0].nombre + " y " + (docs.length === 2 ? docs[1].nombre : docs.length - 1 + " más"));
    for (const d of docs) for (const id of d.paginas) { const p = await Guardado.pagina(id); if (p) await sumarPaginas([{ ...p, id: Imagen.nuevoId() }]); }
    eligiendo = null; esperar(""); dibujarDocumento(); ir("documento"); avisar("Quedaron juntos en un documento nuevo. Los originales siguen en la lista.");
  });
  $("#eleccionEliminar").addEventListener("click", async () => {
    const docs = lista.filter((d) => eligiendo.includes(d.id));
    for (const d of docs) await Guardado.borrarDocumento({ id: d.id, paginas: [] });
    eligiendo = null; await dibujarInicio();
    avisar(docs.length === 1 ? "Se eliminó " + docs[0].nombre : "Se eliminaron " + docs.length + " documentos", async () => { for (const d of docs) await Guardado.guardarDocumento(d); await dibujarInicio(); },
      async () => { for (const d of docs) await Guardado.borrarDocumento(d).catch(() => {}); });
  });
  // Cuando el boton grande queda fuera de la vista, aparece uno flotante.
  new IntersectionObserver(([e]) => { $("#flotante").hidden = e.isIntersecting || vista !== "inicio" || !!eligiendo; }, { rootMargin: "-40px 0px 0px" }).observe($("#escanear .rotulo"));
  $("#flotante").addEventListener("click", () => abrirCamara());
  const cuantas = (n) => n === 1 ? "1 página" : n + " páginas";
  function cuando(ms) {
    const f = new Date(ms), hoy = new Date(), dia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const dias = Math.round((dia(hoy) - dia(f)) / 864e5);
    if (dias === 0) return "hoy a las " + f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
    if (dias === 1) return "ayer";
    return f.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: f.getFullYear() === hoy.getFullYear() ? undefined : "numeric" });
  }

  /* =========================================================
     Documento
     ========================================================= */
  function documentoNuevo(nombre) {
    $("#clave").value = "";
    const h = new Date(), dos = (n) => String(n).padStart(2, "0");
    actual = {
      paginas: [], doc: {
        id: Imagen.nuevoId(), creado: Date.now(), modificado: Date.now(), paginas: [], mini: null,
        nombre: nombre || "Escaneo " + dos(h.getDate()) + "-" + dos(h.getMonth() + 1) + "-" + h.getFullYear() + " " + dos(h.getHours()) + "." + dos(h.getMinutes()),
        ...ajustesPreferidos()
      }
    };
  }
  function ajustesPreferidos() {
    const base = { hoja: "a4", margen: "0", calidad: "normal", numerar: "0" };
    try { return { ...base, ...JSON.parse(localStorage.getItem("escaner.ajustes") || "{}") }; } catch (e) { return base; }
  }
  async function cargarDocumento(id) {
    vencerAviso();
    const doc = await Guardado.documento(id);
    const paginas = [];
    for (const p of doc.paginas) { const q = await Guardado.pagina(p); if (q) paginas.push(q); }
    actual = { doc, paginas };
    $("#clave").value = "";
  }
  async function abrirDocumento(id) { await cargarDocumento(id); dibujarDocumento(); ir("documento"); }

  async function guardarDocumento() {
    if (!actual) return;
    const { doc, paginas } = actual;
    doc.paginas = paginas.map((p) => p.id); doc.mini = paginas.length ? paginas[0].mini : null; doc.modificado = Date.now();
    try { await Guardado.guardarDocumento(doc); } catch (e) { falloGuardado(); }
  }
  // Un documento que quedo sin paginas no se guarda.
  async function cerrarDocumento() {
    if (!actual) return;
    vencerAviso();
    const { doc, paginas } = actual; actual = null;
    if (!paginas.length) await Guardado.borrarDocumento(doc).catch(() => {});
    soltarUrls("documento");
  }
  async function sumarPaginas(nuevas) {
    for (const p of nuevas) { actual.paginas.push(p); try { await Guardado.guardarPagina(p); } catch (e) { falloGuardado(); } }
    await guardarDocumento();
  }

  function dibujarDocumento() {
    if (!actual) return;
    const { doc, paginas } = actual, ul = $("#paginas");
    if (document.activeElement !== $("#nombre")) $("#nombre").value = doc.nombre;
    soltarUrls("documento"); ul.textContent = "";
    paginas.forEach((p, i) => {
      const li = document.createElement("li"), v = document.createElement("button"), im = document.createElement("img"), n = document.createElement("span");
      v.className = "ver"; v.type = "button"; v.setAttribute("aria-label", "Abrir la página " + (i + 1));
      im.alt = ""; im.src = url("documento", p.mini); n.className = "num"; n.textContent = i + 1;
      const ed = document.createElement("span"); ed.className = "editar"; ed.textContent = "Editar";
      v.append(im, n, ed); v.addEventListener("click", () => abrirPagina(i));
      li.append(v);
      if (paginas.length > 1) {
        const m = document.createElement("div"); m.className = "mover";
        [["izq", -1, "antes"], ["der", 1, "después"]].forEach(([ic, paso, dicho]) => {
          const b = document.createElement("button"); b.type = "button"; b.innerHTML = icono(ic);
          b.setAttribute("aria-label", "Poner la página " + (i + 1) + " más " + dicho);
          b.disabled = !paginas[i + paso];
          b.addEventListener("click", async () => { [paginas[i], paginas[i + paso]] = [paginas[i + paso], paginas[i]]; dibujarDocumento(); await guardarDocumento(); });
          m.append(b);
        });
        li.append(m);
      }
      ul.append(li);
    });
    const li = document.createElement("li"), s = document.createElement("button");
    s.className = "sumar"; s.type = "button"; s.innerHTML = icono("mas") + "Agregar páginas";
    s.addEventListener("click", () => abrirPanel("agregar"));
    li.append(s); ul.append(li);
    $("#crear").disabled = $("#otroFormato").disabled = !paginas.length;
    dibujarAjustes();
  }
  function dibujarAjustes() {
    const doc = actual.doc, dicho = [];
    $$("[data-ajuste]").forEach((g) => [...g.children].forEach((b) => {
      const si = String(doc[g.dataset.ajuste] || "0") === b.dataset.valor; b.setAttribute("aria-pressed", si);
      if (si && (g.dataset.ajuste === "hoja" || g.dataset.ajuste === "calidad")) dicho.push(b.textContent.toLowerCase().replace("a4", "A4"));
    }));
    if (document.activeElement !== $("#agua")) $("#agua").value = doc.agua || "";
    $("#resumenOpciones").textContent = dicho.join(", ");
  }
  $$("[data-ajuste] button").forEach((b) => b.addEventListener("click", async () => {
    actual.doc[b.parentNode.dataset.ajuste] = b.dataset.valor; dibujarAjustes();
    const { hoja, margen, calidad } = actual.doc;
    try { localStorage.setItem("escaner.ajustes", JSON.stringify({ hoja, margen, calidad })); } catch (e) {}
    await guardarDocumento();
  }));
  $("#agua").addEventListener("change", async (e) => { if (actual) { actual.doc.agua = e.target.value.trim(); await guardarDocumento(); } });
  $("#nombre").addEventListener("change", async (e) => {
    if (!actual) return;
    actual.doc.nombre = e.target.value.trim() || actual.doc.nombre; e.target.value = actual.doc.nombre; await guardarDocumento();
  });
  $("#nombre").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });

  $("#borrarDocumento").addEventListener("click", async () => {
    const doc = { ...actual.doc, paginas: actual.paginas.map((p) => p.id) }, paginas = actual.paginas;
    // Primero sale de la lista; las fotos se borran recien si no se toca Deshacer.
    actual = null;
    await Guardado.borrarDocumento({ id: doc.id, paginas: [] });
    history.back();
    setTimeout(() => avisar("Se eliminó " + doc.nombre, async () => {
      await Guardado.guardarDocumento(doc); await dibujarInicio();
    }, () => Guardado.borrarDocumento({ id: doc.id, paginas: paginas.map((p) => p.id) }).catch(() => {})), 80);
  });

  /* =========================================================
     Entradas: camara, fotos y Word
     ========================================================= */
  let fotosHechas = 0, modo = "hoja", dniAMedias = null, repetida = null;   // dniAMedias: pagina de DNI a la que le falta el dorso
  const CONSIGNAS = { hoja: ["Apuntá a la hoja", "Hoja encontrada"], varias: ["Apuntá a la hoja", "Hoja encontrada"], texto: ["Apuntá al texto", "Hoja encontrada"] };
  function ponerModo(m, pagina) {
    modo = m; dniAMedias = pagina || null;
    $$("#modos button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === m));
    if (m === "dni") Camara.indicar(dniAMedias ? "Ahora el dorso del DNI" : "Poné el frente del DNI", dniAMedias ? "Dorso encontrado" : "Frente encontrado");
    else { Camara.indicar(...CONSIGNAS[m]); if (m !== "texto") try { localStorage.setItem("escaner.modo", m); } catch (e) {} }
  }
  $$("#modos button").forEach((b) => b.addEventListener("click", () => ponerModo(b.dataset.valor)));
  const modoHabitual = () => { try { return localStorage.getItem("escaner.modo") === "varias" ? "varias" : "hoja"; } catch (e) { return "hoja"; } };
  async function abrirCamara(como, pagina, otraVez) {
    ponerModo(como || modoHabitual(), pagina); repetida = otraVez || null; $("#modos").hidden = !!repetida;
    vencerAviso();
    const desdeInicio = vista === "inicio"; if (desdeInicio) documentoNuevo();
    fotosHechas = 0; $("#ultima").textContent = ""; $("#camaraLista").disabled = true; $("#pista").textContent = "Abriendo la cámara…";
    if (desdeInicio) { dibujarDocumento(); ir("documento"); }
    ir("camara");
    fallaCamara = false;
    try { await Camara.abrir(fotoSacada); if (vista !== "camara") Camara.cerrar(); }
    catch (e) {
      if (vista !== "camara") return;
      fallaCamara = true;
      // Sin permiso o sin camara: se usa la camara comun del telefono.
      volver(); setTimeout(() => { avisar("No pude abrir la cámara de la app. Probá con la del teléfono o con una foto."); abrirPanel("agregar"); usarCamaraComun = true; }, 120);
    }
  }
  let usarCamaraComun = false, fallaCamara = false;
  async function caraSacada(blob) {
    const cara = await Imagen.nuevaCara(blob);
    if (!actual) return;
    let p = dniAMedias;
    if (p) {
      p.caras.push(cara); p.mini = await Imagen.miniatura(p);
      try { await Guardado.guardarPagina(p); } catch (e) { falloGuardado(); }
      await guardarDocumento();
    } else { p = await Imagen.paginaDni([cara]); await sumarPaginas([p]); }
    const completo = p.caras.length === 2;
    if (vista === "camara") {
      mostrarUltima(p); ponerModo("dni", completo ? null : p);
      if (completo) { volver(); setTimeout(() => avisar(p.caras.every((c) => c.puntos) ? "DNI listo, frente y dorso" : "Falta marcar los bordes: tocá la página y después Frente o Dorso"), 150); }
    }
  }
  async function fotoSacada(blob) {
    if (modo === "dni" && !repetida) return caraSacada(blob);
    const p = await Imagen.nuevaPagina(blob, actual && actual.doc.filtro);
    if (!actual) return;
    if (repetida) {       // la foto nueva ocupa el lugar de la vieja
      const { original, puntos, filtro, mini } = p; Object.assign(repetida, { original, puntos, filtro, mini, tipo: "foto", rot: 0, borrados: [], trazos: [], firmas: [], ocr: null });
      await Guardado.guardarPagina(repetida).catch(falloGuardado); await guardarDocumento(); if (vista === "camara") volver(); return;
    }
    await sumarPaginas([p]);
    if (vista !== "camara") return;
    if (modo === "varias") return mostrarUltima(p);
    // Una hoja o Texto: se pasa directo a verla, para elegir el efecto.
    const n = actual.paginas.length - 1, leer = modo === "texto";
    alVolver = () => { abrirPagina(n); if (leer) leerPagina(); }; volver();
  }
  function mostrarUltima(p) {
    fotosHechas++;
    const caja = $("#ultima"); soltarUrls("camara"); caja.textContent = "";
    const im = document.createElement("img"), n = document.createElement("b"); im.alt = ""; im.src = url("camara", p.mini); n.textContent = fotosHechas;
    caja.append(im, n); $("#camaraLista").disabled = false;
  }
  // Si se saco una sola, se abre para editarla; si son varias, se ve el documento.
  $("#camaraLista").addEventListener("click", () => { if (fotosHechas === 1 && modo === "varias") { const n = actual.paginas.length - 1; alVolver = () => abrirPagina(n); } volver(); });

  async function recibir(archivos) {
    archivos = [...archivos]; if (!archivos.length) return;
    vencerAviso();
    const esWord = (a) => /\.docx$/i.test(a.name) || /wordprocessingml/.test(a.type), esPdf = (a) => /\.pdf$/i.test(a.name) || a.type === "application/pdf";
    const papeles = archivos.filter((a) => esWord(a) || esPdf(a)), fotos = archivos.filter((a) => a.type.startsWith("image/"));
    const nuevo = !actual; let fallas = 0;
    if (nuevo) documentoNuevo(papeles.length ? papeles[0].name.replace(/\.(docx|pdf)$/i, "") : "");
    const habia = actual.paginas.length;
    try {
      for (let i = 0; i < fotos.length; i++) {
        esperar(fotos.length > 1 ? "Preparando la foto " + (i + 1) + " de " + fotos.length + "…" : "Buscando la hoja en la foto…"); await respiro();
        try { await sumarPaginas([await Imagen.nuevaPagina(fotos[i], actual.doc.filtro)]); } catch (e) { fallas++; }
      }
      for (const a of papeles) {
        esperar("Leyendo el archivo…"); await respiro();
        try { await sumarPaginas(await (esPdf(a) ? Pdf : Word)[esPdf(a) ? "abrir" : "paginas"](a, esperar)); } catch (e) { fallas++; }
      }
    } finally { esperar(""); }
    const raros = archivos.length - papeles.length - fotos.length, sumadas = actual.paginas.length - habia;
    if (!actual.paginas.length) { if (nuevo) actual = null; }
    else {
      dibujarDocumento(); if (vista === "inicio") ir("documento");
      if (sumadas === 1 && fotos.length === 1 && vista === "documento") abrirPagina(actual.paginas.length - 1);   // una sola foto: directo a los efectos
    }
    if (raros) avisar("Ese archivo no se puede abrir. Sirven fotos, PDF y Word terminados en .docx.");
    else if (fallas) avisar(papeles.length ? "No pude abrir ese archivo. Si es un Word, probá guardarlo de nuevo como .docx." : "Una de las fotos no se pudo leer. Probá con otra.");
    return sumadas;
  }
  // Fotos elegidas sin salir de la camara: siguen el mismo camino que las sacadas.
  $("#camaraGaleria").addEventListener("click", () => $("#entradaGaleria").click());
  $("#entradaGaleria").addEventListener("change", async (e) => {
    const fotos = [...e.target.files]; e.target.value = ""; let fallas = 0;
    for (const f of fotos) {
      if (vista !== "camara") break;
      esperar("Buscando la hoja en la foto…"); await respiro();
      try { await fotoSacada(f); } catch (err) { fallas++; }
    }
    esperar(""); if (fallas) avisar("Una de las fotos no se pudo leer. Probá con otra.");
  });
  // Sin camara propia: se eligen las dos fotos del DNI juntas.
  $("#entradaDni").addEventListener("change", async (e) => {
    const fotos = [...e.target.files].slice(0, 2); e.target.value = ""; if (!fotos.length) return;
    vencerAviso(); if (!actual) documentoNuevo();
    try {
      esperar("Preparando el DNI…"); await respiro();
      if (dniAMedias) await caraSacada(fotos[0]);
      else { const caras = []; for (const f of fotos) caras.push(await Imagen.nuevaCara(f)); await sumarPaginas([await Imagen.paginaDni(caras)]); }
      dibujarDocumento(); if (vista === "pagina") dibujarPagina(); else if (vista === "inicio") ir("documento");
    } catch (err) { avisar("Una de las fotos no se pudo leer. Probá con otra."); }
    dniAMedias = null; esperar("");
  });
  ["entradaCamara", "entradaFotos", "entradaArchivo"].forEach((id) => $("#" + id).addEventListener("change", (e) => { const a = [...e.target.files]; e.target.value = ""; recibir(a); }));

  $("#escanear").addEventListener("click", () => abrirCamara());
  $("#escanearDni").addEventListener("click", () => abrirCamara("dni"));
  $("#elegirFotos").addEventListener("click", () => $("#entradaFotos").click());
  $("#abrirArchivo").addEventListener("click", () => $("#entradaArchivo").click());
  $("#sacarTexto").addEventListener("click", () => abrirCamara("texto"));
  $("#firmarAlgo").addEventListener("click", () => $("#entradaFirmar").click());
  $("#entradaFirmar").addEventListener("change", async (e) => {
    const a = [...e.target.files]; e.target.value = ""; const n = await recibir(a); if (!n) return;
    // Lo comun es firmar al final: se abre la ultima hoja.
    if (vista === "documento") abrirPagina(actual.paginas.length - 1);
    retocar("firmar");
  });
  $$("[data-agregar]").forEach((b) => b.addEventListener("click", () => {
    $("#agregar").close();
    const q = b.dataset.agregar;
    if (q === "dni") { if (usarCamaraComun) { dniAMedias = null; $("#entradaDni").click(); avisar("Elegí las dos fotos: primero el frente y después el dorso."); } else abrirCamara("dni"); }
    else if (q === "camara") { if (usarCamaraComun) $("#entradaCamara").click(); else abrirCamara(); }
    else $(q === "fotos" ? "#entradaFotos" : "#entradaArchivo").click();
  }));
  function abrirPanel(id) { const d = $("#" + id); if (!d.open) d.showModal(); }
  $$("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));   // tocar afuera cierra

  /* =========================================================
     Una pagina
     ========================================================= */
  let turno = 0;
  function abrirPagina(i) { indice = i; $("#luces").hidden = true; $("#efectos").hidden = false; dibujarPagina(); ir("pagina"); }
  const laPagina = () => actual.paginas[indice];
  async function dibujarPagina(soloImagen) {
    const p = laPagina(), este = ++turno, varias = actual.paginas.length > 1, dni = p.tipo === "dni";
    $("#paginaTitulo").textContent = varias ? (indice + 1) + " de " + actual.paginas.length : "Una página";
    $("#paginaAnterior").hidden = $("#paginaSiguiente").hidden = !varias;
    $("#paginaAnterior").disabled = indice === 0; $("#paginaSiguiente").disabled = indice === actual.paginas.length - 1;
    ["recortar", "girar", "repetir"].forEach((id) => { $("#" + id).hidden = dni; });
    $("#dniFrente").hidden = $("#dniDorso").hidden = !dni;
    if (dni) $("#dniDorso span").textContent = p.caras[1] ? "Dorso" : "Falta dorso";
    $("#filtroTodas").disabled = !varias; $("#ajustarLuz").setAttribute("aria-pressed", !$("#luces").hidden);
    $$("[data-luz]").forEach((r) => { r.value = (p.ajustes || {})[r.dataset.luz] || 0; });
    $$("#efectos button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === p.filtro));
    await respiro();
    const c = await Imagen.procesar(p, 1500);
    if (este !== turno) return;         // ya se paso a otra pagina
    const v = $("#vistaPagina"); v.width = c.width; v.height = c.height; v.getContext("2d").drawImage(c, 0, 0);
    if (soloImagen !== true) dibujarEfectos(p, este);
  }
  // La tira de efectos: cada boton muestra ESTA pagina con ese efecto.
  async function dibujarEfectos(p, este) {
    const chica = await Imagen.limpia({ ...p, filtro: "original", ajustes: null }, 240); if (este !== turno) return;
    const o = Imagen.pixeles(chica), caja = $("#efectos"), corrida = caja.scrollLeft; caja.textContent = "";
    for (const [valor, nombre] of Motor.EFECTOS) {
      const b = document.createElement("button"), c = Imagen.lienzo(o.width, o.height), t = document.createElement("span");
      c.getContext("2d").putImageData(new ImageData((p.tipo === "dni" ? Motor.filtrarTarjeta : Motor.filtrar)(new Uint8ClampedArray(o.data), o.width, o.height, valor), o.width, o.height), 0, 0);
      b.type = "button"; b.dataset.valor = valor; b.setAttribute("aria-pressed", valor === p.filtro); t.textContent = nombre; b.append(c, t);
      b.addEventListener("click", () => { const q = laPagina(); q.filtro = valor; actual.doc.filtro = valor; $$("#efectos button").forEach((x) => x.setAttribute("aria-pressed", x === b)); cambio(q, true); });
      caja.append(b);
    }
    caja.scrollLeft = corrida;
    const el = caja.querySelector("[aria-pressed=true]"); if (el && !corrida) caja.scrollLeft = Math.max(0, el.offsetLeft - caja.clientWidth / 2 + 40);
  }
  /* Guarda la pagina despues de un cambio. Si solo cambio el aspecto, el texto leido
     sigue valiendo; si se movio, borro o tapo algo, hay que leerlo de nuevo. */
  async function cambio(p, soloAspecto) {
    if (!soloAspecto) p.ocr = null;
    dibujarPagina(soloAspecto);
    p.mini = await Imagen.miniatura(p);
    try { await Guardado.guardarPagina(p); } catch (e) { falloGuardado(); }
    await guardarDocumento();
  }
  // Brillo, contraste, color y nitidez: se ve mientras se mueve y se guarda al soltar.
  $("#ajustarLuz").addEventListener("click", () => { const l = $("#luces"); l.hidden = !l.hidden; $("#efectos").hidden = !l.hidden; $("#ajustarLuz").setAttribute("aria-pressed", !l.hidden); });
  let relojLuz = 0;
  $$("[data-luz]").forEach((r) => {
    r.addEventListener("input", () => { const p = laPagina(); p.ajustes = { ...p.ajustes, [r.dataset.luz]: +r.value }; clearTimeout(relojLuz); relojLuz = setTimeout(() => dibujarPagina(true), 90); });
    r.addEventListener("change", () => { clearTimeout(relojLuz); cambio(laPagina(), true); });
  });
  $("#lucesCero").addEventListener("click", () => { const p = laPagina(); p.ajustes = null; cambio(p, true); });
  $("#filtroTodas").addEventListener("click", async () => {
    const { filtro, ajustes, id } = laPagina();
    esperar("Cambiando las páginas…"); await respiro();
    for (const q of actual.paginas) if (q.id !== id) { q.filtro = filtro; q.ajustes = ajustes ? { ...ajustes } : null; q.mini = await Imagen.miniatura(q); await Guardado.guardarPagina(q).catch(falloGuardado); }
    actual.doc.filtro = filtro; await guardarDocumento(); esperar(""); avisar("Todas las páginas quedaron con este aspecto");
  });
  $("#repetir").addEventListener("click", () => abrirCamara("hoja", null, laPagina()));
  $("#unaImagen").addEventListener("click", async () => {
    esperar("Preparando la imagen…"); await respiro();
    try { const f = await Pdf.imagenes(actual.doc, [laPagina()], esperar); esperar(""); mostrarListos(f, "Imagen JPG"); } catch (e) { esperar(""); avisar("No se pudo preparar la imagen."); }
  });

  /* ---------- Leer el texto ---------- */
  async function leerPagina() {
    const p = laPagina();
    try {
      const o = await Texto.leer(p, esperar); esperar(""); await Guardado.guardarPagina(p).catch(() => {});
      if (!o.parrafos.length) { avisar("No encontré texto. Probá con más luz, más cerca y letra impresa."); return; }
      $("#leidoTexto").value = o.parrafos.join("\n\n"); abrirPanel("leido");
    } catch (e) { esperar(""); avisar("No pude leer el texto. La primera vez hace falta internet."); }
  }
  $("#leer").addEventListener("click", leerPagina);
  $("#leidoCopiar").addEventListener("click", async () => {
    const t = $("#leidoTexto");
    try { await navigator.clipboard.writeText(t.value); } catch (e) { t.select(); document.execCommand("copy"); }
    $("#leido").close(); avisar("Texto copiado");
  });
  $("#leidoWord").addEventListener("click", async () => {
    const f = await Texto.aWord(actual.doc.nombre, [$("#leidoTexto").value.split(/\n+/).filter((l) => l.trim())]); $("#leido").close(); mostrarListos([f], "Word");
  });
  $("#girar").addEventListener("click", () => { const p = actual.paginas[indice]; Imagen.girar(p); cambio(p); });
  $("#recortar").addEventListener("click", async () => {
    const p = actual.paginas[indice]; ir("recorte");
    $("#recorteAyuda").textContent = "Llevá las esquinas a los bordes de la hoja.";
    await Recorte.abrir(p, (puntos, vueltas) => {
      for (let i = 0; i < vueltas; i++) Imagen.girar(p);
      Imagen.recortar(p, puntos); volver(); cambio(p);
    });
  });
  async function recortarCara(i) {
    const p = actual.paginas[indice], cara = p.caras[i];
    if (!cara) { if (usarCamaraComun) { dniAMedias = p; $("#entradaDni").click(); } else abrirCamara("dni", p); return; }
    ir("recorte"); $("#recorteAyuda").textContent = "Llevá las esquinas a los bordes del DNI.";
    await Recorte.abrir(cara, (puntos, vueltas) => { for (let k = 0; k < vueltas; k++) Imagen.girar(cara); cara.puntos = puntos; volver(); cambio(p); });
  }
  $("#dniFrente").addEventListener("click", () => recortarCara(0));
  $("#dniDorso").addEventListener("click", () => recortarCara(1));
  async function retocar(cual) {
    const p = actual.paginas[indice]; ir("retoque");
    await Retoque.abrir(p, cual, (cosas) => { Object.assign(p, cosas); volver(); cambio(p); });
  }
  $("#dibujar").addEventListener("click", () => retocar("dibujar"));
  $("#escribir").addEventListener("click", () => retocar("escribir"));
  $("#borrador").addEventListener("click", () => retocar("borrar"));
  $("#firmar").addEventListener("click", () => retocar("firmar"));
  $("#eliminarPagina").addEventListener("click", async () => {
    const [p] = actual.paginas.splice(indice, 1), lugar = indice, suyo = actual;
    await guardarDocumento(); volver();
    setTimeout(() => avisar("Se eliminó la página " + (lugar + 1), async () => {
      if (actual !== suyo) return;
      suyo.paginas.splice(lugar, 0, p); await guardarDocumento(); dibujarDocumento();
    }, () => Guardado.borrarPagina(p.id).catch(() => {})), 80);
  });
  const pasar = (d) => { if (actual.paginas[indice + d]) { indice += d; dibujarPagina(); } };
  $("#paginaAnterior").addEventListener("click", () => pasar(-1));
  $("#paginaSiguiente").addEventListener("click", () => pasar(1));
  let dedo = null;
  $("#visor").addEventListener("pointerdown", (e) => { dedo = [e.clientX, e.clientY]; });
  $("#visor").addEventListener("pointerup", (e) => { if (dedo) { const dx = e.clientX - dedo[0]; if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - dedo[1])) pasar(dx < 0 ? 1 : -1); } dedo = null; });

  /* =========================================================
     Crear y compartir el PDF
     ========================================================= */
  function claveBien() {
    const clave = $("#clave").value.trim();
    if (!/[^\x21-\x7e]/.test(clave)) return true;
    $("#opciones").open = true; $("#clave").focus(); $("#clave").scrollIntoView({ block: "center" }); avisar("La contraseña va sin espacios, tildes ni eñes."); return false;
  }
  function mostrarListos(archivos, detalle) {
    listos = archivos;
    $("#listoTitulo").textContent = archivos.length === 1 ? archivos[0].name : archivos.length + " archivos";
    $("#listoDetalle").textContent = detalle + ", " + Pdf.peso(archivos.reduce((s, a) => s + a.size, 0));
    const puede = Pdf.puedeCompartir(archivos);
    $("#compartir").hidden = !puede; $("#guardar").classList.toggle("principal", !puede);
    abrirPanel("listo");
  }
  async function crearPdf() {
    if (!claveBien()) return;
    const clave = $("#clave").value.trim();
    try {
      if (document.activeElement === $("#nombre")) $("#nombre").blur();
      esperar("Armando el PDF…"); await respiro();
      const f = await Pdf.crear(actual.doc, actual.paginas, esperar, clave), n = actual.paginas.length;
      esperar(""); mostrarListos([f], cuantas(n) + (clave ? ", con contraseña" : ""));
    } catch (e) {
      esperar(""); avisar("No se pudo armar el PDF. Probá con el peso Liviano.");
    } finally { if (vista === "inicio") actual = null; }
  }
  $("#crear").addEventListener("click", crearPdf);
  $("#otroFormato").addEventListener("click", () => abrirPanel("formatos"));
  $$("[data-formato]").forEach((b) => b.addEventListener("click", async () => {
    $("#formatos").close(); const { doc, paginas } = actual, cual = b.dataset.formato;
    try {
      if (cual === "jpg") { esperar("Preparando las imágenes…"); await respiro(); const f = await Pdf.imagenes(doc, paginas, esperar); esperar(""); return mostrarListos(f, cuantas(f.length)); }
      const hojas = [];
      for (let i = 0; i < paginas.length; i++) { hojas.push((await Texto.leer(paginas[i], esperar, paginas.length > 1 ? ", página " + (i + 1) + " de " + paginas.length : "")).parrafos); await Guardado.guardarPagina(paginas[i]).catch(() => {}); }
      esperar("");
      if (!hojas.flat().length) return avisar("No encontré texto en este documento. Con letra a mano casi nunca funciona.");
      if (cual === "buscable") return crearPdf();
      mostrarListos([cual === "word" ? await Texto.aWord(doc.nombre, hojas) : Texto.aTxt(doc.nombre, hojas)], cuantas(paginas.length));
    } catch (e) { esperar(""); avisar(cual === "jpg" ? "No se pudieron preparar las imágenes." : "No pude leer el texto. La primera vez hace falta internet."); }
  }));
  $("#compartir").addEventListener("click", async () => {
    try { await navigator.share({ files: listos, title: listos[0].name }); $("#listo").close(); }
    catch (e) { if (e.name !== "AbortError") $("#listoDetalle").textContent = "No se pudo compartir. Guardalo en el teléfono y mandalo desde ahí."; }
  });
  $("#guardar").addEventListener("click", async () => {
    try { await Pdf.guardar(listos); $("#listo").close(); avisar("Guardado en Descargas"); }
    catch (e) { $("#listoDetalle").textContent = "No se guardó. Tocá Guardar para probar de nuevo."; }
  });

  /* ---------- Copia de seguridad ---------- */
  $("#copiaCrear").addEventListener("click", async () => {
    $("#ajustes").close(); if (!lista.length) return avisar("Todavía no hay documentos para copiar.");
    try { esperar("Armando la copia…"); await respiro(); const f = await Copia.crear(esperar); esperar(""); mostrarListos([f], lista.length === 1 ? "1 documento" : lista.length + " documentos"); }
    catch (e) { esperar(""); avisar("No se pudo armar la copia. Puede que falte espacio."); }
  });
  $("#copiaVolver").addEventListener("click", () => { $("#ajustes").close(); $("#entradaCopia").click(); });
  $("#entradaCopia").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { esperar("Leyendo la copia…"); await respiro(); const n = await Copia.recuperar(f, esperar); esperar(""); await dibujarInicio(); avisar(n === 1 ? "Se recuperó 1 documento" : "Se recuperaron " + n + " documentos"); }
    catch (err) { esperar(""); avisar("Ese archivo no es una copia de Escáner PDF, o está dañado."); }
  });

  /* =========================================================
     Ajustes: la paleta se guarda en el telefono
     ========================================================= */
  function ponerPaleta(nombre) {
    const raiz = document.documentElement;
    if (nombre === "frambuesa") delete raiz.dataset.paleta; else raiz.dataset.paleta = nombre;
    $$("#paletas button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === nombre));
    // Tambien se pinta la barra de arriba del telefono.
    $("meta[name=theme-color]").content = getComputedStyle(raiz).getPropertyValue("--principal").trim();
  }
  $$("#paletas button").forEach((b) => b.addEventListener("click", () => {
    ponerPaleta(b.dataset.valor);
    try { localStorage.setItem("escaner.paleta", b.dataset.valor); } catch (e) {}
  }));
  $("#abrirAjustes").addEventListener("click", () => abrirPanel("ajustes"));
  ponerPaleta(document.documentElement.dataset.paleta || "frambuesa");

  /* =========================================================
     Arranque
     ========================================================= */
  let instalador = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); instalador = e; $("#instalar").hidden = false; });
  $("#instalar").addEventListener("click", async () => { $("#instalar").hidden = true; if (instalador) { instalador.prompt(); instalador = null; } });

  async function arrancar() {
    history.replaceState({ v: "inicio" }, "");
    await Guardado.abrir();
    await dibujarInicio();
    const pide = new URLSearchParams(location.search);
    if (pide.has("compartido") || pide.has("escanear") || pide.has("dni")) history.replaceState({ v: "inicio" }, "", location.pathname);
    if (pide.has("compartido")) await recibirCompartido();
    else if (pide.has("escanear")) abrirCamara();
    else if (pide.has("dni")) abrirCamara("dni");
    contarVersion();
    if ("serviceWorker" in navigator && window.isSecureContext) vigilarVersion();
  }
  /* ---------- Versiones nuevas ----------
     El service worker baja la version nueva por su cuenta. Cuando la tiene lista, la app
     se recarga sola, pero solo desde el inicio: nunca en medio de un documento. */
  let hayNueva = false;
  function vigilarVersion() {
    const habia = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (habia) { hayNueva = true; estrenar(); } });
    navigator.serviceWorker.register("sw.js").then((r) => {
      // Al volver a la app tambien se busca, porque el telefono la deja abierta de fondo.
      document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); });
    }).catch(() => {});
  }
  function estrenar() {
    if (hayNueva && vista === "inicio" && !actual && !eligiendo && !document.querySelector("dialog[open]") && $("#espera").hidden) location.reload();
  }
  function contarVersion() {
    $("#version").textContent = "Versión " + VERSION;
    try {
      const antes = localStorage.getItem("escaner.version");
      if (antes !== VERSION && (antes || lista.length)) avisar("La app se actualizó a la versión " + VERSION);
      localStorage.setItem("escaner.version", VERSION);
    } catch (e) {}
  }

  // Fotos que llegan desde "Compartir" de otra app (WhatsApp, galeria): las deja aca el service worker.
  async function recibirCompartido() {
    try {
      const c = await caches.open("compartidos"), llaves = await c.keys(), archivos = [];
      for (const k of llaves) {
        const r = await c.match(k), b = await r.blob();
        archivos.push(new File([b], decodeURIComponent(r.headers.get("x-nombre") || "foto"), { type: b.type })); await c.delete(k);
      }
      await recibir(archivos);
    } catch (e) { avisar("No pude abrir lo que compartiste. Probá desde Elegir fotos."); }
  }
  arrancar();

  return { avisar };
})();
