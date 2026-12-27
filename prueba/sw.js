/* Service worker: guarda la app en el telefono para que abra sin internet.
   Cada vez que se cambia algun archivo hay que subir el numero de CACHE,
   si no el telefono sigue mostrando la version vieja. */
const CACHE = "prueba-escaner-4";
const PESADOS = "pesados-escaner-1";   // no cambia con cada version
const ARCHIVOS = [
  "./", "./index.html", "./manifest.webmanifest", "./css/app.css", "./fuentes/atkinson.woff2",
  "./js/motor.js", "./js/guardado.js", "./js/imagen.js", "./js/word.js", "./js/pdf.js", "./js/texto.js", "./js/copia.js", "./js/camara.js", "./js/recorte.js", "./js/retoque.js", "./js/app.js",
  "./lib/jspdf.umd.min.js", "./lib/jszip.min.js", "./lib/docx-preview.min.js", "./lib/html2canvas.min.js",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k.startsWith("prueba-escaner-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === "POST" && u.pathname.endsWith("/compartir")) { e.respondWith(recibir(e.request)); return; }
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((guardado) => guardado || fetch(e.request).then((r) => {
    // Los lectores de texto y de PDF pesan varios MB: se guardan recien la primera vez que se usan.
    if (r.ok && u.pathname.includes("/lib/pesado/")) { const copia = r.clone(); e.waitUntil(caches.open(PESADOS).then((c) => c.put(e.request, copia))); }
    return r;
  })));
});

// Otra app compartio fotos con esta: se dejan en un cache aparte y se abre la app.
async function recibir(pedido) {
  try {
    const datos = await pedido.formData(), c = await caches.open("compartidos");
    let i = 0;
    for (const a of datos.getAll("archivos")) {
      if (a && a.size) await c.put("./compartido-" + Date.now() + "-" + String(i++).padStart(3, "0"),
        new Response(a, { headers: { "content-type": a.type, "x-nombre": encodeURIComponent(a.name || "foto") } }));
    }
  } catch (err) { /* la app avisa si no encuentra nada */ }
  return Response.redirect("./?compartido=1", 303);
}
