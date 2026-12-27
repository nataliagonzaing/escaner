/* =========================================================
   motor.js — todo lo que se hace con los pixeles.
   No toca la pantalla: recibe pixeles y devuelve pixeles.

   1. detectar()   busca los cuatro bordes de la hoja en la foto
   2. enderezar()  corrige la perspectiva (homografia)
   3. filtrar()    borra sombras y mejora la letra

   Un "pixel" ocupa 4 lugares seguidos: rojo, verde, azul, alfa.
   Las esquinas van siempre en este orden: arriba-izquierda,
   arriba-derecha, abajo-derecha, abajo-izquierda; con x e y de 0 a 1.
   ========================================================= */
const Motor = (() => {
  "use strict";

  /* ---------- Filtros basicos sobre un solo canal ---------- */

  // Maximo (o minimo) de cada vecindario cuadrado de radio r.
  function extremo(src, w, h, r, esMax) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) {
      const f = y * w;
      for (let x = 0; x < w; x++) {
        let v = src[f + x];
        const a = Math.max(0, x - r), b = Math.min(w - 1, x + r);
        for (let k = a; k <= b; k++) { const q = src[f + k]; if (esMax ? q > v : q < v) v = q; }
        tmp[f + x] = v;
      }
    }
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - r), b = Math.min(h - 1, y + r);
      for (let x = 0; x < w; x++) {
        let v = tmp[y * w + x];
        for (let k = a; k <= b; k++) { const q = tmp[k * w + x]; if (esMax ? q > v : q < v) v = q; }
        out[y * w + x] = v;
      }
    }
    return out;
  }

  // Promedio de cada vecindario, con sumas acumuladas (rapido para radios grandes).
  function promedio(src, w, h, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) {
      const f = y * w; let suma = 0, n = 0;
      for (let k = 0; k <= Math.min(r, w - 1); k++) { suma += src[f + k]; n++; }
      for (let x = 0; x < w; x++) {
        tmp[f + x] = suma / n;
        if (x + r + 1 < w) { suma += src[f + x + r + 1]; n++; }
        if (x - r >= 0) { suma -= src[f + x - r]; n--; }
      }
    }
    for (let x = 0; x < w; x++) {
      let suma = 0, n = 0;
      for (let k = 0; k <= Math.min(r, h - 1); k++) { suma += tmp[k * w + x]; n++; }
      for (let y = 0; y < h; y++) {
        out[y * w + x] = suma / n;
        if (y + r + 1 < h) { suma += tmp[(y + r + 1) * w + x]; n++; }
        if (y - r >= 0) { suma -= tmp[(y - r) * w + x]; n--; }
      }
    }
    return out;
  }

  /* =========================================================
     1. Deteccion de contornos
     a) se borra la letra para que no confunda (cierre morfologico)
     b) se mide donde cambia el color de golpe (gradiente)
     c) esos puntos "votan" por rectas (transformada de Hough)
     d) se prueban combinaciones de 4 rectas y gana la que mejor
        parece una hoja
     ========================================================= */
  function detectar(rgba, w, h) {
    const n = w * h;
    const rLetra = Math.max(2, Math.round(Math.max(w, h) / 70));
    const mag = new Float32Array(n), dirX = new Float32Array(n), dirY = new Float32Array(n);

    for (let c = 0; c < 3; c++) {
      let canal = new Float32Array(n);
      for (let i = 0; i < n; i++) canal[i] = rgba[i * 4 + c];
      canal = extremo(extremo(canal, w, h, rLetra, true), w, h, rLetra, false);
      canal = promedio(canal, w, h, 1);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const gx = (canal[i - w + 1] + 2 * canal[i + 1] + canal[i + w + 1] - canal[i - w - 1] - 2 * canal[i - 1] - canal[i + w - 1]) / 4;
          const gy = (canal[i + w - 1] + 2 * canal[i + w] + canal[i + w + 1] - canal[i - w - 1] - 2 * canal[i - w] - canal[i - w + 1]) / 4;
          const m = Math.hypot(gx, gy);
          if (m > mag[i]) { mag[i] = m; dirX[i] = gx / m; dirY[i] = gy / m; }
        }
      }
    }

    // Umbral: solo cuentan los cambios fuertes para ESTA foto.
    const hist = new Uint32Array(512);
    for (let i = 0; i < n; i++) hist[Math.min(511, (mag[i] * 2) | 0)]++;
    let acum = 0, umbral = 0;
    for (let v = 0; v < 512; v++) { acum += hist[v]; if (acum >= n * 0.86) { umbral = v / 2; break; } }
    umbral = Math.min(Math.max(umbral, 5), 24);

    // Adelgazar: de cada borde queda solo la linea del medio.
    const borde = new Uint8Array(n);
    const diag = Math.ceil(Math.hypot(w, h));
    const NT = 180, NR = 2 * diag + 1;
    const votos = new Float32Array(NT * NR);
    const cos = new Float32Array(NT), sin = new Float32Array(NT);
    for (let t = 0; t < NT; t++) { cos[t] = Math.cos(t * Math.PI / NT); sin[t] = Math.sin(t * Math.PI / NT); }

    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const i = y * w + x, m = mag[i];
        if (m < umbral) continue;
        const dx = Math.round(dirX[i]), dy = Math.round(dirY[i]);
        if (mag[i + dy * w + dx] > m || mag[i - dy * w - dx] >= m) continue;
        borde[i] = 1;
        const ang = Math.round(Math.atan2(dirY[i], dirX[i]) * NT / Math.PI);
        const peso = Math.min(m, 30);
        for (let d = -3; d <= 3; d++) {
          const t = ((ang + d) % NT + NT) % NT;
          const rho = Math.round(x * cos[t] + y * sin[t]) + diag;
          votos[t * NR + rho] += peso;
        }
      }
    }

    // Las rectas mas votadas, sin repetir casi iguales.
    const rectas = [];
    const minimo = Math.min(w, h) * 0.16 * umbral;
    for (let k = 0; k < 26; k++) {
      let mejor = 0, pos = -1;
      for (let i = 0; i < votos.length; i++) if (votos[i] > mejor) { mejor = votos[i]; pos = i; }
      if (mejor < minimo) break;
      const t = (pos / NR) | 0, r = pos % NR;
      rectas.push(medirRecta(cos[t], sin[t], r - diag, t));
      for (let dt = -4; dt <= 4; dt++) {
        let tt = t + dt, rr = r;
        if (tt < 0) { tt += NT; rr = 2 * diag - r; } else if (tt >= NT) { tt -= NT; rr = 2 * diag - r; }
        for (let dr = -5; dr <= 5; dr++) {
          const q = rr + dr; if (q >= 0 && q < NR) votos[tt * NR + q] = 0;
        }
      }
    }
    // Los bordes de la foto tambien pueden ser un lado, si la hoja se sale un poco.
    [[1, 0, 1, 0], [1, 0, w - 2, 0], [0, 1, 1, 90], [0, 1, h - 2, 90]].forEach(([c, s, r, t]) =>
      rectas.push({ c, s, r, t, marco: true }));

    /* Para cada recta se anota, paso a paso, si hay borde debajo.
       Con sumas acumuladas, saber cuanto borde hay entre dos puntos
       es una sola resta. */
    function medirRecta(c, s, r, t) {
      const hay = new Float32Array(2 * diag + 2), claro = new Float32Array(2 * diag + 2);
      for (let p = -diag; p <= diag; p++) {
        const px = r * c - p * s, py = r * s + p * c;
        let hit = 0, sig = 0;
        for (let d = -2; d <= 2 && !hit; d++) {
          const x = Math.round(px + d * c), y = Math.round(py + d * s);
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const i = y * w + x;
          if (!borde[i]) continue;
          const al = dirX[i] * c + dirY[i] * s;
          if (Math.abs(al) > 0.93) { hit = 1; sig = al > 0 ? 1 : -1; }
        }
        hay[p + diag + 1] = hay[p + diag] + hit;
        claro[p + diag + 1] = claro[p + diag] + sig;
      }
      return { c, s, r, t, hay, claro };
    }

    const cruce = (a, b) => {
      const det = a.c * b.s - a.s * b.c;
      if (Math.abs(det) < 0.2) return null;
      return { x: (a.r * b.s - a.s * b.r) / det, y: (a.c * b.r - a.r * b.c) / det };
    };
    const lugar = (R, p) => Math.max(0, Math.min(2 * diag, Math.round(-p.x * R.s + p.y * R.c) + diag));
    const difAng = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };

    // Pares de lados opuestos posibles.
    const pares = [];
    for (let i = 0; i < rectas.length; i++) for (let j = i + 1; j < rectas.length; j++) {
      if (difAng(rectas[i].t, rectas[j].t) <= 32 && !(rectas[i].marco && rectas[j].marco)) pares.push([rectas[i], rectas[j]]);
    }

    let mejor = null, puntajeMejor = 0;
    const mx = w * 0.06, my = h * 0.06;
    for (let i = 0; i < pares.length; i++) for (let j = i + 1; j < pares.length; j++) {
      const [A, C] = pares[i], [B, D] = pares[j];
      if (A === B || A === D || C === B || C === D) continue;
      if (difAng(A.t, B.t) < 45 || difAng(C.t, D.t) < 45) continue;
      const marcos = (A.marco ? 1 : 0) + (B.marco ? 1 : 0) + (C.marco ? 1 : 0) + (D.marco ? 1 : 0);
      if (marcos > 1) continue;
      const q = [cruce(A, B), cruce(B, C), cruce(C, D), cruce(D, A)];
      if (q.some((p) => !p || p.x < -mx || p.y < -my || p.x > w + mx || p.y > h + my)) continue;
      const area = areaDe(q);
      if (area < n * 0.07 || !convexo(q)) continue;
      const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;

      const lados = [[B, q[0], q[1]], [C, q[1], q[2]], [D, q[2], q[3]], [A, q[3], q[0]]];
      const largos = lados.map(([, p, r]) => Math.hypot(p.x - r.x, p.y - r.y));
      if (Math.min(largos[0], largos[2]) < 0.38 * Math.max(largos[0], largos[2])) continue;
      if (Math.min(largos[1], largos[3]) < 0.38 * Math.max(largos[1], largos[3])) continue;
      if (Math.min(...largos) < 0.16 * Math.min(w, h)) continue;

      let suma = 0, peor = 1, claridad = 0, sigue = 0;
      for (let k = 0; k < 4; k++) {
        const [R, p, r] = lados[k];
        if (R.marco) { suma += 0.55; peor = Math.min(peor, 0.55); continue; }
        let a = lugar(R, p), b = lugar(R, r); if (a > b) { const z = a; a = b; b = z; }
        const largo = Math.max(1, b - a);
        const apoyo = (R.hay[b] - R.hay[a]) / largo;
        suma += apoyo; if (apoyo < peor) peor = apoyo;
        // Las hojas suelen ser mas claras que la mesa: el claro tiene que quedar adentro.
        const haciaAdentro = (cx * R.c + cy * R.s - R.r) > 0 ? 1 : -1;
        claridad += haciaAdentro * (R.claro[b] - R.claro[a]) / largo;
        // El borde de una hoja termina en la esquina; el de una mesa sigue de largo.
        const ext = Math.max(6, Math.round(largo * 0.14)), sep = 4;
        const a2 = Math.max(0, a - sep - ext), b2 = Math.min(2 * diag + 1, b + sep + ext);
        if (a - sep > a2) sigue += (R.hay[a - sep] - R.hay[a2]) / ext;
        if (b2 > b + sep) sigue += (R.hay[b2] - R.hay[b + sep]) / ext;
      }
      if (peor < 0.38) continue;
      const puntaje = 0.42 * (suma / 4) + 0.38 * peor + 0.30 * Math.sqrt(area / n) + 0.05 * claridad - 0.05 * sigue;
      if (puntaje > puntajeMejor) { puntajeMejor = puntaje; mejor = { q, apoyo: suma / 4, peor }; }
    }
    if (!mejor || mejor.apoyo < 0.58) return null;

    const puntos = ordenar(mejor.q).map((p) => ({
      x: Math.min(1, Math.max(0, p.x / w)), y: Math.min(1, Math.max(0, p.y / h))
    }));
    return { puntos, confianza: Math.min(1, 0.5 * mejor.apoyo + 0.5 * mejor.peor) };
  }

  function areaDe(q) {
    let s = 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; }
    return Math.abs(s) / 2;
  }
  function convexo(q) {
    let signo = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
      const v = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(v) < 1e-9) return false;
      if (signo && Math.sign(v) !== signo) return false;
      signo = Math.sign(v);
    }
    return true;
  }
  // Pone las esquinas en sentido horario empezando por arriba a la izquierda.
  function ordenar(q) {
    const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4;
    const o = q.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    let k = 0, min = Infinity;
    o.forEach((p, i) => { const s = p.x + p.y; if (s < min) { min = s; k = i; } });
    return [0, 1, 2, 3].map((i) => o[(k + i) % 4]);
  }

  /* Ajuste fino: con la foto mas grande, se busca el borde exacto
     cerca de cada lado y se vuelve a trazar la recta. */
  function afinar(rgba, w, h, puntos) {
    const P = puntos.map((p) => ({ x: p.x * w, y: p.y * h }));
    const radio = Math.max(5, Math.round(Math.max(w, h) * 0.012));
    const lum = (x, y) => {
      x = Math.min(w - 1, Math.max(0, Math.round(x))); y = Math.min(h - 1, Math.max(0, Math.round(y)));
      const i = (y * w + x) * 4; return [rgba[i], rgba[i + 1], rgba[i + 2]];
    };
    const rectas = [];
    for (let k = 0; k < 4; k++) {
      const a = P[k], b = P[(k + 1) % 4], largo = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / largo, uy = (b.y - a.y) / largo, nx = -uy, ny = ux;
      let pts = [];
      for (let s = 0; s < 60; s++) {
        const f = 0.05 + 0.9 * s / 59, bx = a.x + (b.x - a.x) * f, by = a.y + (b.y - a.y) * f;
        const perfil = [];
        for (let d = -radio - 2; d <= radio + 2; d++) {
          // promedio de 3 pixeles a lo largo del lado, para bajar el ruido
          const v = [0, 0, 0];
          for (let e = -2; e <= 2; e += 2) { const q = lum(bx + nx * d + ux * e, by + ny * d + uy * e); v[0] += q[0]; v[1] += q[1]; v[2] += q[2]; }
          perfil.push(v);
        }
        let mejor = 0, donde = null;
        for (let d = 2; d < perfil.length - 2; d++) {
          let g = 0;
          for (let c = 0; c < 3; c++) g = Math.max(g, Math.abs(perfil[d + 2][c] + perfil[d + 1][c] - perfil[d - 1][c] - perfil[d - 2][c]) / 6);
          const off = d - radio - 2;
          g *= 1 - 0.35 * Math.abs(off) / radio;
          if (g > mejor) { mejor = g; donde = off; }
        }
        if (donde !== null && mejor > 6) pts.push([bx + nx * donde, by + ny * donde]);
      }
      let recta = null;
      for (let vuelta = 0; vuelta < 5 && pts.length >= 12; vuelta++) {
        recta = ajustar(pts);
        const res = pts.map((p) => Math.abs(p[0] * recta.c + p[1] * recta.s - recta.r));
        const med = res.slice().sort((x, y) => x - y)[res.length >> 1];
        const tope = Math.max(1, med * 2.2);
        const quedan = pts.filter((_, i) => res[i] <= tope);
        if (quedan.length === pts.length) break;
        pts = quedan;
      }
      if (!recta || Math.abs(recta.c * nx + recta.s * ny) < 0.99) recta = { c: nx, s: ny, r: a.x * nx + a.y * ny };
      rectas.push(recta);
    }
    const res = [];
    for (let k = 0; k < 4; k++) {
      const A = rectas[(k + 3) % 4], B = rectas[k];
      const det = A.c * B.s - A.s * B.c;
      if (Math.abs(det) < 0.2) return puntos;
      const x = (A.r * B.s - A.s * B.r) / det, y = (A.c * B.r - A.r * B.c) / det;
      if (Math.hypot(x - P[k].x, y - P[k].y) > radio * 2.5) return puntos;
      res.push({ x: Math.min(1, Math.max(0, x / w)), y: Math.min(1, Math.max(0, y / h)) });
    }
    return res;
  }
  function ajustar(pts) {
    let mx = 0, my = 0; pts.forEach((p) => { mx += p[0]; my += p[1]; }); mx /= pts.length; my /= pts.length;
    let xx = 0, xy = 0, yy = 0;
    pts.forEach((p) => { const a = p[0] - mx, b = p[1] - my; xx += a * a; xy += a * b; yy += b * b; });
    const ang = 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2;
    const c = Math.cos(ang), s = Math.sin(ang);
    return { c, s, r: mx * c + my * s };
  }

  /* =========================================================
     2. Correccion de perspectiva
     ========================================================= */
  function resolverSistema(M, v) {
    const n = v.length;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[p][c])) p = f;
      [M[c], M[p]] = [M[p], M[c]]; [v[c], v[p]] = [v[p], v[c]];
      for (let f = c + 1; f < n; f++) {
        const k = M[f][c] / M[c][c];
        for (let j = c; j < n; j++) M[f][j] -= k * M[c][j];
        v[f] -= k * v[c];
      }
    }
    const x = new Array(n);
    for (let f = n - 1; f >= 0; f--) {
      let s = v[f];
      for (let j = f + 1; j < n; j++) s -= M[f][j] * x[j];
      x[f] = s / M[f][f];
    }
    return x;
  }
  // Los 8 numeros que llevan cada punto de la hoja derecha a la foto torcida.
  function homografia(desde, hacia) {
    const M = [], v = [];
    for (let i = 0; i < 4; i++) {
      const { x, y } = desde[i], u = hacia[i].x, t = hacia[i].y;
      M.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); v.push(u);
      M.push([0, 0, 0, x, y, 1, -t * x, -t * y]); v.push(t);
    }
    return resolverSistema(M, v);
  }

  /* Proporcion real de la hoja. De costado, el lado lejano se ve mas corto;
     con los cuatro vertices se puede deducir la forma verdadera (Zhang y He).
     Si da muy cerca de A4 se usa A4 exacta. */
  function proporcion(P, w, h) {
    const lar = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const ancho = (lar(P[0], P[1]) + lar(P[3], P[2])) / 2, alto = (lar(P[0], P[3]) + lar(P[1], P[2])) / 2;
    let prop = ancho / alto;
    const c = P.map((p) => [p.x - w / 2, p.y - h / 2, 1]);
    const [m1, m2, m4, m3] = [c[0], c[1], c[2], c[3]];
    const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k2 = pt(cruz(m1, m4), m3) / pt(cruz(m2, m4), m3), k3 = pt(cruz(m1, m4), m2) / pt(cruz(m3, m4), m2);
    const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
    if (Math.abs(n2[2]) > 0.03 && Math.abs(n3[2]) > 0.03) {
      const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
      const lado = Math.max(w, h);
      if (f2 > (0.45 * lado) ** 2 && f2 < (3 * lado) ** 2) {
        const mod = (n) => (n[0] * n[0] + n[1] * n[1]) / f2 + n[2] * n[2];
        const real = Math.sqrt(mod(n2) / mod(n3));
        if (real / prop > 0.7 && real / prop < 1.43) prop = real;
      }
    }
    const A4 = 210 / 297;
    if (Math.abs(prop / A4 - 1) < 0.06) prop = A4;
    if (Math.abs(prop * A4 - 1) < 0.06) prop = 1 / A4;
    return { prop, ancho, alto };
  }

  // propFija: para cosas de medida conocida (un DNI) no hace falta deducir la proporcion.
  function enderezar(rgba, fw, fh, puntos, ladoMaximo, propFija) {
    const P = puntos.map((p) => ({ x: p.x * (fw - 1), y: p.y * (fh - 1) }));
    const medido = proporcion(P, fw, fh), { ancho, alto } = medido;
    const prop = propFija ? (ancho >= alto ? propFija : 1 / propFija) : medido.prop;
    let W, H;
    if (prop >= 1) { W = Math.max(ancho, alto * prop); H = W / prop; } else { H = Math.max(alto, ancho / prop); W = H * prop; }
    const esc = Math.min(1, ladoMaximo / Math.max(W, H));
    W = Math.max(8, Math.round(W * esc)); H = Math.max(8, Math.round(H * esc));
    const m = homografia([{ x: 0, y: 0 }, { x: W - 1, y: 0 }, { x: W - 1, y: H - 1 }, { x: 0, y: H - 1 }], P);
    const out = new Uint8ClampedArray(W * H * 4);
    for (let y = 0, i = 0; y < H; y++) {
      for (let x = 0; x < W; x++, i += 4) {
        const den = m[6] * x + m[7] * y + 1;
        let u = (m[0] * x + m[1] * y + m[2]) / den, v = (m[3] * x + m[4] * y + m[5]) / den;
        u = u < 0 ? 0 : u > fw - 1.001 ? fw - 1.001 : u; v = v < 0 ? 0 : v > fh - 1.001 ? fh - 1.001 : v;
        // Interpolacion bilineal: mezcla los 4 pixeles vecinos.
        const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
        const a = (y0 * fw + x0) * 4, b = a + 4, c = a + fw * 4, d = c + 4;
        const pa = (1 - fx) * (1 - fy), pb = fx * (1 - fy), pc = (1 - fx) * fy, pd = fx * fy;
        out[i] = rgba[a] * pa + rgba[b] * pb + rgba[c] * pc + rgba[d] * pd;
        out[i + 1] = rgba[a + 1] * pa + rgba[b + 1] * pb + rgba[c + 1] * pc + rgba[d + 1] * pd;
        out[i + 2] = rgba[a + 2] * pa + rgba[b + 2] * pb + rgba[c + 2] * pc + rgba[d + 2] * pd;
        out[i + 3] = 255;
      }
    }
    return { datos: out, ancho: W, alto: H };
  }

  /* =========================================================
     3. Filtros
     Para borrar sombras se calcula "de que color seria el papel"
     en cada zona, y se divide la foto por eso: el papel queda
     blanco parejo y la letra se mantiene.
     ========================================================= */
  // tapado(x, y): zonas que no hay que mirar, porque ahi paso el borrador.
  function fondoDelPapel(d, w, h, tapado) {
    const paso = Math.max(1, Math.round(Math.max(w, h) / 240));
    const W = Math.ceil(w / paso), H = Math.ceil(h / paso), n = W * H;
    const canales = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const x1 = Math.min(w, (X + 1) * paso), y1 = Math.min(h, (Y + 1) * paso);
      let s = 0, c = 0;
      for (let y = Y * paso; y < y1; y++) for (let x = X * paso; x < x1; x++) { const i = (y * w + x) * 4; s += d[i] + d[i + 1] + d[i + 2]; c++; }
      const media = s / c; let r = 0, g = 0, b = 0, k = 0;
      // Promedio solo de lo mas claro del cuadradito: eso es papel, no letra.
      for (let y = Y * paso; y < y1; y++) for (let x = X * paso; x < x1; x++) {
        const i = (y * w + x) * 4;
        if (d[i] + d[i + 1] + d[i + 2] >= media - 0.01) { r += d[i]; g += d[i + 1]; b += d[i + 2]; k++; }
      }
      const j = Y * W + X; canales[0][j] = r / k; canales[1][j] = g / k; canales[2][j] = b / k;
    }
    // Tapar la letra que quedo.
    for (let c = 0; c < 3; c++) canales[c] = extremo(extremo(canales[c], W, H, 7, true), W, H, 7, false);

    // Zonas muy oscuras (una foto, un sello grande) no son papel: se rellenan con lo de alrededor.
    const L = new Float32Array(n);
    for (let j = 0; j < n; j++) L[j] = Math.max(canales[0][j], canales[1][j], canales[2][j]);
    const orden = Float32Array.from(L).sort(), blanco = orden[Math.floor(n * 0.85)] || 1;
    const peso = new Float32Array(n);
    for (let j = 0; j < n; j++) peso[j] = Math.min(1, Math.max(0.0005, (L[j] / blanco - 0.42) / 0.14));
    if (tapado) for (let j = 0; j < n; j++) if (tapado(((j % W) + 0.5) * paso, ((j / W | 0) + 0.5) * paso)) peso[j] = 1e-6;
    /* Relleno: se mira primero bien cerca y, donde no alcanza, cada vez mas lejos.
       Asi el color sigue la luz que habia en ese lugar de la hoja. */
    const radios = tapado ? [3, 7, 14, 40] : [14];
    const cerca = radios.map((R) => promedio(promedio(peso, W, H, R), W, H, R));
    const relleno = (j, lejos) => {
      let r = 0; while (r < radios.length - 1 && cerca[r][j] < 0.04) r++;
      return lejos[r][j] / cerca[r][j];
    };
    for (let c = 0; c < 3; c++) {
      const k = canales[c], pk = new Float32Array(n);
      for (let j = 0; j < n; j++) pk[j] = k[j] * peso[j];
      const lejos = radios.map((R) => promedio(promedio(pk, W, H, R), W, H, R));
      for (let j = 0; j < n; j++) k[j] = k[j] * peso[j] + relleno(j, lejos) * (1 - peso[j]);
      canales[c] = promedio(promedio(k, W, H, 3), W, H, 2);
    }
    return { canales, W, H, paso };
  }

  // Los efectos, en el orden en que se muestran.
  const EFECTOS = [["original", "Original"], ["limpio", "Limpio"], ["vivido", "Vívido"], ["claro", "Aclarar"], ["sombras", "Sin sombras"],
    ["foto", "Foto"], ["gris", "Grises"], ["bn", "Blanco y negro"], ["tinta", "Ahorra tinta"], ["negativo", "Negativo"]];
  const acotar = (v) => Math.min(1, Math.max(0, v));
  /* Cada efecto es una curva: recibe cuanto brilla el pixel comparado con el papel
     (0 = negro, 1 = papel) y devuelve cuanto tiene que brillar en el resultado. */
  const CURVAS = {
    limpio: (r) => Math.pow(acotar((r - 0.12) / 0.81), 1.6), vivido: (r) => Math.pow(acotar((r - 0.16) / 0.75), 1.9),
    claro: (r) => acotar(r), sombras: (r) => acotar((r - 0.03) / 0.95),
    gris: (r) => Math.pow(acotar((r - 0.12) / 0.81), 1.6), bn: (r) => acotar((r - 0.68) / 0.18),
    tinta: (r) => 0.28 + 0.72 * acotar((r - 0.5) / 0.36), negativo: (r) => 1 - Math.pow(acotar((r - 0.12) / 0.81), 1.6)
  };
  const COLOR = { limpio: 1.25, vivido: 2.1, claro: 1.08, sombras: 1.05 };    // los que no estan salen en grises

  function filtrar(d, w, h, modo) {
    if (modo === "original" || !(modo in CURVAS || modo === "foto")) return d;
    if (modo === "foto") return nivelar(d);
    const { canales, W, H, paso } = fondoDelPapel(d, w, h), [R, G, B] = canales, n = W * H;

    /* Cuidado con las zonas oscuras: dividir por un fondo casi negro inventa brillo
       y colores que no estaban. Ahi se divide menos, y por igual en los tres canales. */
    const L = new Float32Array(n);
    for (let j = 0; j < n; j++) L[j] = 0.299 * R[j] + 0.587 * G[j] + 0.114 * B[j];
    const blanco = Float32Array.from(L).sort()[Math.floor(n * 0.88)] || 1, piso = Math.max(62, blanco * 0.34);
    for (let j = 0; j < n; j++) {
      const l = Math.max(L[j], piso), t = acotar((L[j] - 70) / 60);
      for (const k of canales) {
        let v = l + (k[j] - l) * t;
        if (modo === "claro") v = 255 / Math.pow(244 / Math.max(40, v), 0.6);
        else if (modo === "sombras") v = 255 * l / Math.max(blanco, 120);     // conserva el color del papel
        k[j] = v;
      }
    }

    const curva = new Uint8ClampedArray(1024), f = CURVAS[modo], s = COLOR[modo];
    for (let v = 0; v < 1024; v++) curva[v] = Math.round(255 * f(v / 1000));
    const X0 = new Int32Array(w), FX = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const p = Math.min(W - 1.001, Math.max(0, (x + 0.5) / paso - 0.5)); X0[x] = p; FX[x] = p - (p | 0);
    }
    const unaCol = W < 2, unaFil = H < 2;
    for (let y = 0, i = 0; y < h; y++) {
      const q = Math.min(H - 1.001, Math.max(0, (y + 0.5) / paso - 0.5)), Y0 = Math.max(0, q | 0), fy = unaFil ? 0 : q - Y0;
      for (let x = 0; x < w; x++, i += 4) {
        const fx = unaCol ? 0 : FX[x], j = Y0 * W + X0[x], a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
        const j1 = unaCol ? j : j + 1, j2 = unaFil ? j : j + W, j3 = unaCol ? j2 : j2 + 1;
        const r = d[i] * 1000 / (R[j] * a + R[j1] * b + R[j2] * c + R[j3] * e + 1);
        const g = d[i + 1] * 1000 / (G[j] * a + G[j1] * b + G[j2] * c + G[j3] * e + 1);
        const z = d[i + 2] * 1000 / (B[j] * a + B[j1] * b + B[j2] * c + B[j3] * e + 1);
        const l = 0.299 * r + 0.587 * g + 0.114 * z;
        if (s) { d[i] = curva[tope(l + (r - l) * s)]; d[i + 1] = curva[tope(l + (g - l) * s)]; d[i + 2] = curva[tope(l + (z - l) * s)]; }
        else d[i] = d[i + 1] = d[i + 2] = curva[tope(l)];
      }
    }
    return d;
  }
  // "Foto": estira el contraste entre lo mas oscuro y lo mas claro, sin tocar el fondo.
  function nivelar(d) {
    const hist = new Uint32Array(256), n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) hist[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++;
    let a = 0, b = 255, s = 0;
    for (; a < 254 && (s += hist[a]) < n * 0.01; a++); s = 0;
    for (; b > a + 1 && (s += hist[b]) < n * 0.01; b--);
    const k = Math.min(2.4, 245 / Math.max(1, b - a));
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      for (let c = 0; c < 3; c++) d[i + c] = (l + (d[i + c] - l) * 1.18 - a) * k + 4;
    }
    return d;
  }
  // Ajustes a mano: brillo, contraste y color van de -100 a 100; nitidez, de 0 a 100.
  function afinarLuz(d, w, h, { brillo = 0, contraste = 0, color = 0, nitidez = 0 }) {
    const c = contraste >= 0 ? 1 + contraste / 55 : 1 + contraste / 140, s = color >= 0 ? 1 + color / 45 : 1 + color / 100;
    let detalle = null;
    if (nitidez > 0) {
      const l = new Float32Array(w * h);
      for (let i = 0, k = 0; k < l.length; i += 4, k++) l[k] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const b = promedio(l, w, h, Math.max(1, Math.round(Math.max(w, h) / 1000)));
      for (let k = 0; k < l.length; k++) l[k] = (l[k] - b[k]) * nitidez / 45;
      detalle = l;
    }
    for (let i = 0, k = 0; i < d.length; i += 4, k++) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], m = detalle ? detalle[k] : 0;
      for (let q = 0; q < 3; q++) d[i + q] = (l + (d[i + q] - l) * s + m - 128) * c + 128 + brillo * 0.9;
    }
    return d;
  }
  /* Una tarjeta (DNI) no es un papel: tiene fondo de color y una foto. Si se le borra
     el fondo se pierde la cara, asi que sus efectos solo mueven luz y color. */
  function filtrarTarjeta(d, w, h, modo) {
    if (modo === "original") return d;
    nivelar(d);
    const luz = { vivido: { color: 45, contraste: 12 }, claro: { brillo: 22, contraste: -12 }, sombras: { brillo: 8 }, gris: { color: -100 },
      bn: { color: -100, contraste: 85 }, tinta: { color: -100, brillo: 42, contraste: -30 }, negativo: { color: -100 } }[modo];
    if (luz) afinarLuz(d, w, h, luz);
    if (modo === "negativo") for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
    return d;
  }
  // Se parece a un papel? Mucha superficie clara y de poco color.
  function esPapel(d) {
    const hist = new Uint32Array(256); let n = 0;
    for (let i = 0; i < d.length; i += 16) { hist[Math.max(d[i], d[i + 1], d[i + 2])]++; n++; }
    let alto = 255, s = 0; for (; alto > 0 && (s += hist[alto]) < n * 0.05; alto--);
    if (alto < 105) return false;
    let si = 0;
    for (let i = 0; i < d.length; i += 16) { const M = Math.max(d[i], d[i + 1], d[i + 2]), m = Math.min(d[i], d[i + 1], d[i + 2]); if (M > alto * 0.5 && (M - m) / M < 0.36) si++; }
    return si / n > 0.52;
  }
  const tope = (v) => (v < 0 ? 0 : v > 1023 ? 1023 : v | 0);

  return { EFECTOS, detectar, afinar, enderezar, filtrar, filtrarTarjeta, afinarLuz, esPapel, fondoDelPapel, homografia, ordenar, convexo };
})();

if (typeof module !== "undefined") module.exports = Motor;
