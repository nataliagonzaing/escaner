# Escáner PDF

**Fotos y documentos a PDF, sin publicidad.** Una app web para escanear hojas con la cámara del celular, enderezarlas y juntarlas en un PDF, sin instalar nada y sin publicidad.

### 👉 Usala acá: **[nataliagonzaing.github.io/escaner](https://nataliagonzaing.github.io/escaner/)**

Funciona desde el navegador del celular o de la computadora. En el celular se puede **agregar a la pantalla de inicio** y queda como una app más.

<p align="center">
  <img src="capturas/1-inicio.jpg" width="23%" alt="Pantalla de inicio con los documentos guardados">
  <img src="capturas/2-camara.jpg" width="23%" alt="Cámara con la hoja detectada en vivo">
  <img src="capturas/3-recorte.jpg" width="23%" alt="Recorte de la hoja">
  <img src="capturas/4-pagina.jpg" width="23%" alt="Página enderezada y sin sombras">
</p>

## Qué hace

- **Encuentra la hoja sola.** La cámara marca los bordes en vivo y, al sacar la foto, la recorta y la endereza. También puede sacar la foto sola cuando la hoja queda quieta.
- **Borra las sombras** y deja el papel blanco, sin perder el color de la letra. Además tiene blanco y negro, grises y original.
- **Escanea el DNI:** frente y dorso en una sola hoja A4, en tamaño real.
- **Firma** con el dedo. Queda guardada en el teléfono y se ubica donde haga falta.
- **Borrador** para tapar manchas o anotaciones con el color del papel.
- **Corrección a mano** con una lupa, para cuando hace falta ajustar una esquina.
- **Guarda los documentos** en el teléfono, para volver a abrirlos, cambiarlos o compartirlos.
- **Comparte el PDF** directo a WhatsApp, al mail o a cualquier app.
- **Recibe fotos y archivos de Word** desde el botón Compartir de otras apps, si está instalada.
- **Junta fotos y Word** (.docx) en un mismo PDF, y permite ordenar las páginas.
- **Cuatro paletas de colores** para elegir en Ajustes.
- **Elige la hoja y el peso** del archivo: A4, Carta o sin bordes; liviano, normal o mejor calidad. Se le puede poner contraseña.

## Privacidad

**Tus archivos no salen del teléfono.** Todo se procesa dentro del navegador: no se sube nada a ningún servidor.

## Cómo se usa

1. Tocá **Escanear** y apuntá a la hoja hasta que aparezca el marco de color.
2. Sacá una foto por hoja y tocá **Listo**.
3. Si querés cambiar algo, tocá la página.
4. Tocá **Crear PDF** y elegí **Compartir** o **Guardar en el teléfono**.

## Cómo está hecha

HTML, CSS y JavaScript, sin servidor. Funciona sin internet gracias a un *service worker*.

| Archivo | De qué se ocupa |
|---|---|
| `js/motor.js` | Los píxeles: detección de contornos (transformada de Hough), corrección de perspectiva (homografía) y borrado de sombras |
| `js/camara.js` | La cámara y el marco en vivo |
| `js/recorte.js` | Mover las esquinas con la lupa |
| `js/retoque.js` | El borrador y la firma |
| `js/imagen.js` | Pasar de una foto a una página |
| `js/word.js` | Convertir archivos de Word |
| `js/pdf.js` | Armar, compartir y guardar el PDF |
| `js/guardado.js` | Guardar los documentos (IndexedDB) |
| `js/app.js` | Las pantallas y los botones |

**Al cambiar algún archivo hay que subir el número de `CACHE` en `sw.js` y el de `VERSION` en `js/app.js`**. Los teléfonos bajan la versión nueva solos, y el número se ve en Ajustes.

Usa [jsPDF](https://github.com/parallax/jsPDF), [docx-preview](https://github.com/VolodymyrBaydalka/docxjs), [JSZip](https://github.com/Stuk/jszip), [html2canvas](https://github.com/niklasvh/html2canvas) y la tipografía [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), pensada para que se lea con facilidad.

---

Hecha por **Natalia Gonza** · Más proyectos en mi portafolio: **[nataliagonzaing.github.io](https://nataliagonzaing.github.io)**
