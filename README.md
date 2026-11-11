# Escáner PDF

**Fotos y documentos a PDF, sin publicidad.** Una app web para escanear hojas con la cámara del celular, enderezarlas y juntarlas en un PDF, sin instalar nada y sin publicidad.

### 👉 Usala acá: **[nataliagonzaing-cloud.github.io/escaner](https://nataliagonzaing-cloud.github.io/escaner/)**

Funciona desde el navegador del celular o de la computadora. En el celular se puede **agregar a la pantalla de inicio** y queda como una app más.

<p align="center">
  <img src="capturas/1-inicio.jpg" width="23%" alt="Pantalla de inicio">
  <img src="capturas/3-recorte.jpg" width="23%" alt="Recorte de la hoja">
  <img src="capturas/4-resultado.jpg" width="23%" alt="Página enderezada y realzada">
  <img src="capturas/5-ajustes.jpg" width="23%" alt="Ajustes del PDF">
</p>

## Qué hace

- **Tomar foto o elegir fotos** del teléfono, una o varias a la vez.
- **Recortar y enderezar la hoja:** se arrastran las cuatro esquinas hasta los bordes del papel y la app corrige la perspectiva, aunque la foto esté sacada de costado.
- **Realzar:** aclara el papel y oscurece la letra para que se lea como un escaneo. También hay modo blanco y negro o color original.
- **Ordenar, rotar y borrar páginas** antes de armar el PDF.
- **Agregar documentos de Word** (.docx) al mismo PDF.
- **Elegir hoja** A4 o Carta, con o sin margen, y el nombre del archivo.

## Privacidad

**Tus archivos no salen del teléfono.** Todo se procesa dentro del navegador: no se sube nada a ningún servidor.

## Cómo se usa

1. Abrí la app y tocá **Tomar foto** o **Elegir fotos**.
2. En cada página, tocá ✂ para marcar los bordes de la hoja y después **Listo**.
3. Ordená las páginas con ← y →.
4. Elegí el aspecto y el tamaño de hoja.
5. Tocá **Crear PDF**.

## Cómo está hecha

Es una sola página web (HTML, CSS y JavaScript) con todas sus bibliotecas incluidas, así que funciona sin internet una vez abierta, gracias a un *service worker*. Usa [jsPDF](https://github.com/parallax/jsPDF) para armar el PDF, y [docx-preview](https://github.com/VolodymyrBaydalka/docxjs) con [JSZip](https://github.com/Stuk/jszip) para leer los documentos de Word.

La desarrollé **con ayuda de IA (Claude)**: definí qué tenía que hacer, la fui probando con documentos reales y ajustando cada versión hasta que funcionó como quería.

---

Hecha por **Natalia Gonza** · Más proyectos en mi portafolio: **[nataliagonzaing-cloud.github.io](https://nataliagonzaing-cloud.github.io)**
