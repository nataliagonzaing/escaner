/* =========================================================
   app.js — las pantallas y lo que hace cada boton.
   ========================================================= */
const App = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const VERSION = "3.2";    // se ve en Ajustes; subirla junto con CACHE en sw.js
  const VISTAS = ["inicio", "documento", "pagina", "camara", "recorte", "retoque"];
  let actual = null;        // { doc, paginas } del documento abierto
  let indice = 0;           // pagina que se esta mirando
  let vista = "inicio";
  let pdfListo = null;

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
    if (v === "pagina") dibujarPagina();
    mostrar(v);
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
    $("#sinDocumentos").hidden = lista.length > 0;
    lista.filter((d) => sinTildes(d.nombre).includes(busca)).forEach((d) => {
      const li = document.createElement("li"), b = document.createElement("button");
      b.className = "abrir"; b.type = "button";
      const im = document.createElement("img"); im.alt = ""; if (d.mini) im.src = url("inicio", d.mini);
      const t = document.createElement("span"), n = document.createElement("b"), s = document.createElement("small");
      n.textContent = d.nombre;
      s.textContent = cuantas(d.paginas.length) + ", " + cuando(d.modificado);
      t.append(n, s); b.append(im, t);
      b.addEventListener("click", () => abrirDocumento(d.id));
      const c = document.createElement("button");
      c.className = "ico"; c.type = "button"; c.innerHTML = icono("compartir"); c.setAttribute("aria-label", "Compartir " + d.nombre);
      c.addEventListener("click", async () => { await cargarDocumento(d.id); await crearPdf(); });
      li.append(b, c); ul.append(li);
    });
  }
  $("#buscar").addEventListener("input", dibujarLista);
  // Cuando el boton grande queda fuera de la vista, aparece uno flotante.
  new IntersectionObserver(([e]) => { $("#flotante").hidden = e.isIntersecting || vista !== "inicio"; }, { rootMargin: "-40px 0px 0px" }).observe($("#escanear .rotulo"));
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
    const base = { hoja: "a4", margen: "0", calidad: "normal" };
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
      v.append(im, n, ed); v.addEventListener("click", () => { indice = i; dibujarPagina(); ir("pagina"); });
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
    $("#crear").disabled = !paginas.length;
    dibujarAjustes();
  }
  function dibujarAjustes() {
    const doc = actual.doc, dicho = [];
    $$("[data-ajuste]").forEach((g) => [...g.children].forEach((b) => {
      const si = String(doc[g.dataset.ajuste]) === b.dataset.valor; b.setAttribute("aria-pressed", si);
      if (si && g.dataset.ajuste !== "margen") dicho.push(b.textContent.toLowerCase().replace("a4", "A4"));
    }));
    $("#resumenOpciones").textContent = dicho.join(", ");
  }
  $$("[data-ajuste] button").forEach((b) => b.addEventListener("click", async () => {
    actual.doc[b.parentNode.dataset.ajuste] = b.dataset.valor; dibujarAjustes();
    const { hoja, margen, calidad } = actual.doc;
    try { localStorage.setItem("escaner.ajustes", JSON.stringify({ hoja, margen, calidad })); } catch (e) {}
    await guardarDocumento();
  }));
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
  let fotosHechas = 0, modo = "hojas", dniAMedias = null;   // dniAMedias: pagina de DNI a la que le falta el dorso
  function ponerModo(m, pagina) {
    modo = m; dniAMedias = pagina || null;
    $$("#modos button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === m));
    if (m === "dni") Camara.indicar(dniAMedias ? "Ahora el dorso del DNI" : "Poné el frente del DNI", dniAMedias ? "Dorso encontrado" : "Frente encontrado");
    else Camara.indicar("Apuntá a la hoja", "Hoja encontrada");
  }
  $$("#modos button").forEach((b) => b.addEventListener("click", () => ponerModo(b.dataset.valor)));
  async function abrirCamara(como = "hojas", pagina) {
    ponerModo(como, pagina);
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
    if (modo === "dni") return caraSacada(blob);
    const p = await Imagen.nuevaPagina(blob, filtroHabitual());
    if (!actual) return;
    await sumarPaginas([p]);
    mostrarUltima(p);
  }
  function mostrarUltima(p) {
    fotosHechas++;
    const caja = $("#ultima"); soltarUrls("camara"); caja.textContent = "";
    const im = document.createElement("img"), n = document.createElement("b"); im.alt = ""; im.src = url("camara", p.mini); n.textContent = fotosHechas;
    caja.append(im, n); $("#camaraLista").disabled = false;
  }
  $("#camaraLista").addEventListener("click", volver);
  const filtroHabitual = () => { const f = actual && actual.paginas.filter((p) => p.tipo === "foto"); return f && f.length ? f[f.length - 1].filtro : "limpio"; };

  async function recibir(archivos) {
    archivos = [...archivos]; if (!archivos.length) return;
    vencerAviso();
    const words = archivos.filter((a) => /\.docx$/i.test(a.name)), fotos = archivos.filter((a) => a.type.startsWith("image/"));
    const nuevo = !actual; let fallas = 0;
    if (nuevo) documentoNuevo(words.length ? words[0].name.replace(/\.docx$/i, "") : "");
    try {
      for (let i = 0; i < fotos.length; i++) {
        esperar(fotos.length > 1 ? "Preparando la foto " + (i + 1) + " de " + fotos.length + "…" : "Buscando la hoja en la foto…"); await respiro();
        try { await sumarPaginas([await Imagen.nuevaPagina(fotos[i], filtroHabitual())]); } catch (e) { fallas++; }
      }
      for (const w of words) {
        esperar("Leyendo el Word…"); await respiro();
        try { await sumarPaginas(await Word.paginas(w, esperar)); } catch (e) { fallas++; }
      }
    } finally { esperar(""); }
    const raros = archivos.length - words.length - fotos.length;
    if (!actual.paginas.length) { if (nuevo) actual = null; }
    else { dibujarDocumento(); if (vista === "inicio") ir("documento"); }
    if (raros) avisar("Ese archivo no se puede abrir. Sirven fotos y Word terminados en .docx.");
    else if (fallas) avisar(words.length ? "No pude leer ese Word. Probá guardarlo de nuevo como .docx." : "Una de las fotos no se pudo leer. Probá con otra.");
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
      dibujarDocumento(); if (vista === "pagina") dibujarPagina();
    } catch (err) { avisar("Una de las fotos no se pudo leer. Probá con otra."); }
    dniAMedias = null; esperar("");
  });
  ["entradaCamara", "entradaFotos", "entradaWord"].forEach((id) => $("#" + id).addEventListener("change", (e) => { const a = [...e.target.files]; e.target.value = ""; recibir(a); }));

  $("#escanear").addEventListener("click", () => abrirCamara());
  $("#escanearDni").addEventListener("click", () => abrirCamara("dni"));
  $("#elegirFotos").addEventListener("click", () => $("#entradaFotos").click());
  $("#abrirWord").addEventListener("click", () => $("#entradaWord").click());
  $$("[data-agregar]").forEach((b) => b.addEventListener("click", () => {
    $("#agregar").close();
    const q = b.dataset.agregar;
    if (q === "dni") { if (usarCamaraComun) { dniAMedias = null; $("#entradaDni").click(); avisar("Elegí las dos fotos: primero el frente y después el dorso."); } else abrirCamara("dni"); }
    else if (q === "camara") { if (usarCamaraComun) $("#entradaCamara").click(); else abrirCamara(); }
    else $(q === "fotos" ? "#entradaFotos" : "#entradaWord").click();
  }));
  function abrirPanel(id) { const d = $("#" + id); if (!d.open) d.showModal(); }
  $$("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));   // tocar afuera cierra

  /* =========================================================
     Una pagina
     ========================================================= */
  let turno = 0;
  async function dibujarPagina() {
    const p = actual.paginas[indice], este = ++turno;
    $("#paginaTitulo").textContent = "Página " + (indice + 1) + " de " + actual.paginas.length;
    $("#paginaAnterior").disabled = indice === 0; $("#paginaSiguiente").disabled = indice === actual.paginas.length - 1;
    const foto = p.tipo === "foto", dni = p.tipo === "dni";
    $("#filtros").hidden = !foto && !dni; $("#recortar").hidden = !foto; $("#girar").hidden = dni;
    $("#dniFrente").hidden = $("#dniDorso").hidden = !dni;
    if (dni) $("#dniDorso span").textContent = p.caras[1] ? "Dorso" : "Falta dorso";
    $("#filtroTodas").hidden = !foto || actual.paginas.filter((q) => q.tipo === "foto" && q.filtro !== p.filtro).length === 0;
    [...$("#filtros").children].forEach((b) => b.setAttribute("aria-pressed", b.dataset.valor === p.filtro));
    await respiro();
    const c = await Imagen.procesar(p, 1500);
    if (este !== turno) return;         // ya se paso a otra pagina
    const v = $("#vistaPagina"); v.width = c.width; v.height = c.height; v.getContext("2d").drawImage(c, 0, 0);
  }
  async function cambio(p) {
    dibujarPagina();
    p.mini = await Imagen.miniatura(p);
    try { await Guardado.guardarPagina(p); } catch (e) { falloGuardado(); }
    await guardarDocumento();
  }
  $$("#filtros button").forEach((b) => b.addEventListener("click", () => { const p = actual.paginas[indice]; p.filtro = b.dataset.valor; cambio(p); }));
  $("#filtroTodas").addEventListener("click", async () => {
    const f = actual.paginas[indice].filtro, otras = actual.paginas.filter((q) => q.tipo === "foto" && q.filtro !== f);
    esperar("Cambiando las páginas…"); await respiro();
    for (const q of otras) { q.filtro = f; q.mini = await Imagen.miniatura(q); await Guardado.guardarPagina(q).catch(falloGuardado); }
    await guardarDocumento(); esperar(""); dibujarPagina(); avisar("Todas las páginas quedaron igual");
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
    await Retoque.abrir(p, cual, (borrados, firmas) => { p.borrados = borrados; p.firmas = firmas; volver(); cambio(p); });
  }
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
  async function crearPdf() {
    const clave = $("#clave").value.trim();
    if (/[^\x21-\x7e]/.test(clave)) { $("#opciones").open = true; $("#clave").focus(); $("#clave").scrollIntoView({ block: "center" }); avisar("La contraseña va sin espacios, tildes ni eñes."); return; }
    try {
      if (document.activeElement === $("#nombre")) $("#nombre").blur();
      esperar("Armando el PDF…"); await respiro();
      pdfListo = await Pdf.crear(actual.doc, actual.paginas, esperar, clave);
      $("#listoTitulo").textContent = pdfListo.name;
      $("#listoDetalle").textContent = cuantas(actual.paginas.length) + ", " + Pdf.peso(pdfListo.size) + (clave ? ", con contraseña" : "");
      const puede = Pdf.puedeCompartir(pdfListo);
      $("#compartir").hidden = !puede; $("#guardar").classList.toggle("principal", !puede);
      esperar(""); abrirPanel("listo");
    } catch (e) {
      esperar(""); avisar("No se pudo armar el PDF. Probá con el peso Liviano.");
    } finally { if (vista === "inicio") actual = null; }
  }
  $("#crear").addEventListener("click", crearPdf);
  $("#compartir").addEventListener("click", async () => {
    try { await navigator.share({ files: [pdfListo], title: pdfListo.name }); $("#listo").close(); }
    catch (e) { if (e.name !== "AbortError") $("#listoDetalle").textContent = "No se pudo compartir. Guardalo en el teléfono y mandalo desde ahí."; }
  });
  $("#guardar").addEventListener("click", async () => {
    try { await Pdf.guardar(pdfListo); $("#listo").close(); avisar("Guardado en Descargas"); }
    catch (e) { $("#listoDetalle").textContent = "El PDF no se guardó. Tocá Guardar para probar de nuevo."; }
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
    if (hayNueva && vista === "inicio" && !actual && !document.querySelector("dialog[open]") && $("#espera").hidden) location.reload();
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
