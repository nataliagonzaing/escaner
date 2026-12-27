# Escáner PDF

**Fotos y documentos a PDF, sin publicidad.** Una app web para escanear hojas con la cámara del celular, enderezarlas y juntarlas en un PDF, sin instalar nada y sin publicidad.

### 👉 Usala acá: **[nataliagonzaing.github.io/escaner](https://nataliagonzaing.github.io/escaner/)**

Funciona desde el navegador del celular o de la computadora. En el celular se puede **agregar a la pantalla de inicio** y queda como una app más.

<p align="center">
  <img src="capturas/1-inicio.jpg" width="23%" alt="Pantalla de inicio con los documentos guardados">
  <img src="capturas/2-camara.jpg" width="23%" alt="Cámara con la hoja detectada en vivo">
  <img src="capturas/3-efectos.jpg" width="23%" alt="Efectos con vista previa">
  <img src="capturas/4-dibujar.jpg" width="23%" alt="Resaltar, dibujar y tapar">
</p>

## Qué hace

**Escanear**
- Encuentra la hoja sola, la recorta y la endereza. Puede sacar la foto sola cuando la hoja queda quieta.
- Una hoja, varias seguidas, DNI (frente y dorso en una A4, en tamaño real) o texto.

**Mejorar**
- Diez efectos con vista previa: Original, Limpio (borra sombras), Vívido, Aclarar, Sin sombras, Foto, Grises, Blanco y negro, Ahorra tinta y Negativo.
- Brillo, contraste, color y nitidez. Recorte a mano con lupa.

**Editar**
- Borrador, resaltador, lápiz y tapado de datos. Escribir texto y firmar con el dedo.

**Documentos**
- Quedan guardados en el teléfono. Se pueden ordenar, juntar y buscar.
- Abre fotos, PDF y Word (.docx), también desde el botón Compartir de otras apps.
- Lee el texto de la página (OCR en español) sin mandar nada a internet.
- Exporta a PDF, PDF con texto buscable, JPG, Word o texto. Con contraseña, marca de agua y números de página opcionales.
- Copia de seguridad de todo en un solo archivo.

## Privacidad

**Tus archivos no salen del teléfono.** Todo se procesa dentro del navegador: no se sube nada a ningún servidor.

## Cómo se usa

1. Tocá **Escanear** y apuntá a la hoja hasta que aparezca el marco de color.
2. Sacá la foto. Para varias hojas seguidas, elegí **Varias**.
3. Elegí un efecto o editá la página, y tocá **Listo**.
4. Tocá **Crear PDF** (u **Otro formato**) y elegí **Compartir** o **Guardar en el teléfono**.

## Cómo está hecha

HTML, CSS y JavaScript, sin servidor. Funciona sin internet gracias a un *service worker*.

| Archivo | De qué se ocupa |
|---|---|
| `js/motor.js` | Los píxeles: detección de contornos (transformada de Hough), corrección de perspectiva (homografía) y borrado de sombras |
| `js/camara.js` | La cámara y el marco en vivo |
| `js/recorte.js` | Mover las esquinas con la lupa |
| `js/retoque.js` | Borrar, dibujar, escribir y firmar |
| `js/imagen.js` | Pasar de una foto a una página |
| `js/word.js` | Convertir archivos de Word |
| `js/pdf.js` | Abrir archivos PDF, y armar, compartir y guardar los nuevos |
| `js/texto.js` | Leer el texto (OCR) y pasarlo a Word |
| `js/copia.js` | La copia de seguridad |
| `js/guardado.js` | Guardar los documentos (IndexedDB) |
| `js/app.js` | Las pantallas y los botones |

**Al cambiar algún archivo hay que subir el número de `CACHE` en `sw.js` y el de `VERSION` en `js/app.js`**. Los teléfonos bajan la versión nueva solos, y el número se ve en Ajustes.

Lo que está en `lib/pesado/` (el lector de texto y el de PDF, unos 8 MB) se baja recién la primera vez que se usa, y después funciona sin internet.

Usa [Tesseract.js](https://github.com/naptha/tesseract.js), [PDF.js](https://github.com/mozilla/pdf.js), [jsPDF](https://github.com/parallax/jsPDF), [docx-preview](https://github.com/VolodymyrBaydalka/docxjs), [JSZip](https://github.com/Stuk/jszip), [html2canvas](https://github.com/niklasvh/html2canvas) y la tipografía [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), pensada para que se lea con facilidad.

---

Hecha por **Natalia Gonza** · Más proyectos en mi portafolio: **[nataliagonzaing.github.io](https://nataliagonzaing.github.io)**
