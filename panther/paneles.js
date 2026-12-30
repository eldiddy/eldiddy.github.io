/* Paneles de cámaras y GPS, gráficos y menú de sensores. Se crean según lo que trae el recorrido. */
VG.creaPaneles = function (R, E) {
  const { S, $, nodo, lim } = VG, COLORES = ['#ff6b81', '#c596ff', '#7ff0c4', '#ffc46b', '#8fd0ff', '#f59bd0', '#c8e06a', '#ff9d76'], TINTAS = ['#3987e5', '#d95926', '#199e70'];
  const paneles = [];

  const avisa = v => { v.addEventListener('seeked', () => VG.pide(2)); v.addEventListener('loadeddata', () => VG.pide(4)); };

  const texturaDe = v => {
    const textura = new THREE.VideoTexture(v); textura.minFilter = textura.magFilter = THREE.LinearFilter;
    const cuadro = (_, m) => { v.hora = m.mediaTime; VG.pide(2); v.requestVideoFrameCallback(cuadro); }; v.requestVideoFrameCallback(cuadro); return textura;  // hora exacta de la imagen que se ve
  };
  /* La 360 pesa mucho y viene en tramos: en memoria quedan solo el que se mira y sus vecinos */
  const porTramos = c => {
    const inicios = c.tramos.map(x => x[0]), listos = {}, vacio = c.v; let bajando = false; const cerca = k => Math.abs(k - c.k) <= 1; c.k = -9;
    const crea = nombre => {
      const v = nodo('video', { muted: true, playsInline: true, preload: 'auto' }), textura = texturaDe(v); avisa(v);
      v.src = URL.createObjectURL(new Blob(VG.llegados[nombre], { type: 'video/mp4' })); delete VG.llegados[nombre]; return { v, textura };
    };
    c.elige = t => {
      const k = Math.max(0, VG.busca(inicios, t)), x = listos[k]; if (k !== c.k) { c.k = k; for (const j in listos) if (!cerca(+j)) { const { v, textura } = listos[j]; delete listos[j]; URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); textura.dispose(); } }
      if (c.v !== (x ? x.v : vacio)) { c.v.pause(); c.v = x ? x.v : vacio; c.textura = x && x.textura; c.parte = inicios[k]; VG.pide(4); }
      const falta = [k, k + 1].find(j => j < inicios.length && !listos[j]); if (bajando || falta === undefined) return;
      const nombre = `esfera${c.id}_${falta}_`; bajando = true;
      VG.carga(Array.from({ length: c.tramos[falta][1] }, (_, i) => nombre + i), () => { if (cerca(falta)) return; bajando = false; delete VG.llegados[nombre]; return false; }, () => { bajando = false; if (VG.llegados[nombre]) listos[falta] = crea(nombre); VG.pide(4); });
    };
  };

  /* En internet es un solo video: el servidor da permiso para usarlo como textura */
  const deCorrido = c => { c.v.crossOrigin = 'anonymous'; c.parte = 0; c.textura = texturaDe(c.v); VG.ponVideo(c); };

  /* Cámaras */
  R.camaras.forEach((c, i) => {
    const color = COLORES[i % COLORES.length], panel = nodo('figure', { className: 'cam' }, nodo('figcaption', { textContent: c.titulo })); panel.style.setProperty('--c', color);
    Object.assign(c, { clase: 'camara', id: c.id ?? i, color, panel, aspecto: lim(c.tipo === '360' ? 1.1 : c.w / c.h, 0.7, 2.2), yaw: 0, pit: 0, completa: false, foco: 0 });
    c.v = nodo('video', { muted: true, playsInline: true, preload: 'auto' });
    if (c.tipo === '360') {
      c.giros = VG.une(`giros${c.id}_`, Int16Array); c.porCuadro = 4; if (c.giroscopio) { c.giros = VG.une(`giroscopio${c.id}_`, Int16Array); c.porCuadro = 16; } c.estable = true; (c.tramos ? porTramos : deCorrido)(c); panel.classList.add('gira');
      const seg = nodo('div', { className: 'seg modo360' }); for (const [k, texto] of [[false, 'Mover'], [true, c.lente.modelo === 'equirectangular' ? 'Completa' : 'Dos lentes']]) seg.append(nodo('button', { textContent: texto, onclick: e => { c.completa = k; [...seg.children].slice(0, 2).forEach(b => b.setAttribute('aria-pressed', b === e.target)); VG.pide(9); } }));
      const estable = nodo('button', { textContent: 'Estable', title: 'Quita el temblor de la cámara', onclick: () => { c.estable = !c.estable; estable.setAttribute('aria-pressed', c.estable); VG.pide(9); } }); seg.append(estable); estable.setAttribute('aria-pressed', true);
      seg.children[0].setAttribute('aria-pressed', true); seg.children[1].setAttribute('aria-pressed', false); c.seg = seg; panel.append(seg);
    } else { VG.ponVideo(c); $('videos').append(c.v); }
    avisa(c.v);
    if (c.alcance) panel.append(nodo('div', { className: 'escala' }, '0', nodo('i'), c.alcance + ' m'));
    if (c.M) c.cono = c.tipo === '360' ? E.creaCono({ M: c.M }, color, 0.49, 0.42) : c.K ? E.creaCono(c, color, Math.atan(c.w / 2 / c.K[0]), Math.atan(c.h / 2 / c.K[1])) : null;
    paneles.push(c);
  });
  VG.camaras = R.camaras;

  /* GPS */
  if (R.gps) { const lienzo = nodo('canvas'), panel = nodo('figure', { className: 'cam gps' }, nodo('figcaption', { textContent: 'GPS' }), lienzo, nodo('output')); panel.style.setProperty('--c', '#dfe6e8'); paneles.push({ clase: 'gps', id: 'gps', titulo: 'Recorrido del GPS', topico: R.gps.topico, panel, lienzo, aspecto: 1.3 }); }
  /* De entrada se ven hasta seis; el resto y las de reserva se abren desde el menú */
  paneles.forEach((p, i) => p.ve = !p.reserva && i < (innerWidth > 1000 ? 6 : 4));
  for (const p of paneles) { p.boton = nodo('button', { className: 'agranda' }); p.boton.setAttribute('aria-label', 'Ver grande ' + p.titulo); if (p.clase === 'camara') p.panel.append(p.boton); $('paneles').append(p.panel); }

  const pintaGps = p => {
    const g = R.gps, r = p.lienzo.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); if (!r.width) return; if (p.lienzo.width !== Math.round(r.width * d)) { p.lienzo.width = r.width * d; p.lienzo.height = r.height * d; }
    const c = p.lienzo.getContext('2d'), x0 = Math.min(...g.x), x1 = Math.max(...g.x), y0 = Math.min(...g.y), y1 = Math.max(...g.y), k = Math.min((r.width - 40) / Math.max(x1 - x0, 2), (r.height - 88) / Math.max(y1 - y0, 2));
    const X = v => r.width / 2 + (v - (x0 + x1) / 2) * k, Y = v => (r.height - 8) / 2 + 6 - (v - (y0 + y1) / 2) * k, i = Math.max(0, VG.busca(g.t, S.t)); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, r.width, r.height); c.lineWidth = 2; c.lineJoin = 'round';
    for (const [n, color] of [[g.x.length, '#4d5b62'], [i + 1, '#fff']]) { c.strokeStyle = color; c.beginPath(); for (let j = 0; j < n; j++) c.lineTo(X(g.x[j]), Y(g.y[j])); c.stroke(); }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(X(g.x[i]), Y(g.y[i]), 5, 0, 7); c.fill();
    const paso = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000].find(v => v * k > 40) || 10000; c.fillStyle = '#a3b1b6'; c.fillRect(r.width - 14 - paso * k, 28, paso * k, 2); c.font = '12px system-ui'; c.textAlign = 'right'; c.fillText(paso >= 1000 ? paso / 1000 + ' km' : paso + ' m', r.width - 14, 20);
    p.panel.lastElementChild.textContent = g.lat[i].toFixed(6) + ', ' + g.lon[i].toFixed(6);
  };

  /* Gráficos: comparten el eje del tiempo con la pista */
  const graficos = R.series.map((s, i) => {
    const valores = nodo('span', { className: 'valores' }), lienzo = nodo('canvas'), fila = nodo('div', { className: 'graf' }, nodo('header', {}, nodo('b', { textContent: s.titulo, title: s.topico }), valores), lienzo, nodo('i', { className: 'aguja' }));
    const nums = s.etiquetas.map((e, k) => { const n = nodo('em'); const m = nodo('u'); m.style.background = TINTAS[k % 3]; valores.append(...(s.etiquetas.length > 1 ? [m, e + ' '] : []), n); return n; });
    let lo = Infinity, hi = -Infinity; for (const v of s.v) for (const x of v) { if (x < lo) lo = x; if (x > hi) hi = x; } const aire = (hi - lo) * 0.08 || 1; lo -= aire; hi += aire;
    return { ...s, id: i, fila, lienzo, nums, lo, hi, ve: false };
  });
  const hayVista = R.mapas.length || R.camaras.length || R.barridos.length, primera = Math.max(0, graficos.findIndex(g => g.titulo === 'Velocidad')); graficos.forEach((g, i) => { g.ve = hayVista ? i === primera && innerWidth > 1000 : i < 4; $('graficos').append(g.fila); });
  const formato = x => Math.abs(x) < 0.005 ? '0.00' : Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2);
  const pintaGrafico = g => {
    const r = g.lienzo.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); if (!r.width) return; g.lienzo.width = r.width * d; g.lienzo.height = r.height * d; const c = g.lienzo.getContext('2d'); c.scale(d, d);
    const X = t => t / R.duracion * r.width, Y = v => r.height - (v - g.lo) / (g.hi - g.lo) * r.height; c.strokeStyle = '#3a474d'; c.lineWidth = 1; if (g.lo < 0 && g.hi > 0) { c.beginPath(); c.moveTo(0, Y(0)); c.lineTo(r.width, Y(0)); c.stroke(); }
    c.lineWidth = 2; c.lineJoin = 'round'; g.v.forEach((v, k) => { c.strokeStyle = TINTAS[k % 3]; c.beginPath(); let antes = -9; for (let i = 0; i < v.length; i++) { const x = X(g.t[i]); g.t[i] - antes > Math.max(1, R.duracion / 100) ? c.moveTo(x, Y(v[i])) : c.lineTo(x, Y(v[i])); antes = g.t[i]; } c.stroke(); });
  };
  const valoresEn = (g, t) => { const i = Math.max(0, VG.busca(g.t, t)); g.nums.forEach((n, k) => n.textContent = formato(g.v[k][i]) + (k === g.nums.length - 1 && g.unidad ? ' ' + g.unidad : '')); };

  /* Menú de sensores */
  const menu = $('menu'), grupo = (titulo, lista, cambia) => { if (lista.length) menu.append(nodo('fieldset', {}, nodo('legend', { textContent: titulo }), ...lista.map(x => { const c = nodo('input', { type: 'checkbox', checked: x.ve, onchange: e => { x.ve = e.target.checked; cambia(x); } }); x.casilla = c; return nodo('label', { title: x.topico }, c, ' ' + x.titulo); }))); };
  grupo('Paneles', paneles, p => { if (S.grande === p) agranda(p); acomoda(); }); grupo('Distancia en la vista 3D', E.barridos, () => VG.pide(9)); grupo('Gráficos', graficos, () => acomoda());
  const datos = nodo('div', { className: 'datos' }, nodo('p', { textContent: 'Trayectoria: ' + R.origen + (E.largoTotal > 0.1 ? `, ${E.largoTotal.toFixed(E.largoTotal < 100 ? 1 : 0)} m` : '') })); for (const a of R.avisos) datos.append(nodo('p', { textContent: a })); menu.append(datos);
  $('b-sensores').onclick = () => { menu.hidden = !menu.hidden; $('b-sensores').setAttribute('aria-expanded', !menu.hidden); };
  addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && e.target !== $('b-sensores')) { menu.hidden = true; $('b-sensores').setAttribute('aria-expanded', false); } });

  /* Reparte los paneles en dos columnas a los lados, del tamaño que quepa sin tapar el centro */
  const acomoda = () => {
    for (const g of graficos) g.fila.hidden = !g.ve; const ancha = innerWidth > 1000, ven = paneles.filter(p => p.ve); for (const p of paneles) { p.panel.hidden = !p.ve; p.panel.style.cssText = `--c:${p.panel.style.getPropertyValue('--c')}`; }
    const n = ven.length <= 1 ? 1 : ven.length <= 4 ? 2 : 3; $('paneles').style.setProperty('--n', n); $('paneles').style.setProperty('--filas', Math.ceil(ven.length / n)); $('paneles').classList.toggle('tres', ven.length === 3); for (const p of ven) p.panel.style.aspectRatio = p.aspecto;
    if (ancha) {
      const techo = 16, H = $('barra').getBoundingClientRect().top - 14 - techo, max = lim(innerWidth * 0.23, 230, 420), der = ven.filter(p => p.tipo !== 'video'), izq = ven.filter(p => p.tipo === 'video'); while (izq.length > der.length + 1) der.unshift(izq.pop()); while (der.length > izq.length + 1) izq.push(der.pop());
      for (const [lista, lado] of [[izq, 'left'], [der, 'right']]) { const w = Math.min(max, (H - 12 * (lista.length - 1)) / lista.reduce((a, p) => a + 1 / p.aspecto, 0)); let y = techo; for (const p of lista) { Object.assign(p.panel.style, { width: w + 'px', height: w / p.aspecto + 'px', top: y + 'px', [lado]: '16px' }); y += w / p.aspecto + 12; } }
    }
    for (const g of graficos) if (g.ve) pintaGrafico(g); if (S.vista === 'cenital') E.cambiaVista('cenital'); VG.pide(9);
  };
  /* Espacio de la vista que no tapan los paneles ni la barra */
  VG.libreCentro = () => {
    const r = $('vista').getBoundingClientRect(); if (innerWidth <= 1000) return r; let a = r.left, b = r.right; for (const p of paneles) if (p.ve) { const q = p.panel.getBoundingClientRect(); if (q.left < innerWidth / 2) a = Math.max(a, q.right); else b = Math.min(b, q.left); }
    const y = $('barra').getBoundingClientRect().top - 12, c = { left: a + 12, right: b - 12, top: 12, bottom: y }; return { ...c, width: c.right - c.left, height: c.bottom - c.top };
  };
  const agranda = p => { const antes = S.grande; S.grande = antes === p ? null : p; for (const q of paneles) q.panel.firstElementChild.textContent = q === S.grande ? 'Vista 3D' : q.clase === 'gps' ? 'GPS' : q.titulo; for (const q of paneles) if (q.seg) (q === S.grande ? $('vista') : q.panel).append(q.seg); VG.pide(9); };
  for (const p of paneles) if (p.clase === 'camara') p.boton.onclick = () => agranda(p);

  /* Rectángulo con la proporción de la cámara, centrado dentro de b */
  const cabe = (b, a) => { const w = Math.min(b.width, b.height * a), h = w / a, left = b.left + (b.width - w) / 2, top = b.top + (b.height - h) / 2; return { left, top, width: w, height: h, right: left + w, bottom: top + h }; };
  const dibujaCamara = (c, b, grande) => {
    if (c.tipo === '360') return E.dibuja360(c, b); if (grande) E.fondo($('vista').getBoundingClientRect(), 1); else E.fondo(b, 1); const q = cabe(b, c.w / c.h); E.dibujaCam(c, q);
    Object.assign(c.v.style, { left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px', zIndex: grande ? -2 : -1 });
  };
  return {
    paneles, graficos, acomoda, agranda,
    dibuja() {
      const v = $('vista').getBoundingClientRect(); if (S.grande) dibujaCamara(S.grande, VG.libreCentro(), true); else E.dibuja3d(v);
      for (const p of paneles) { if (p.clase === 'camara' && p.tipo !== '360') p.v.style.visibility = p.ve ? 'visible' : 'hidden'; if (p.cono) p.cono.visible = p.ve && !(p.tipo === '360' && p.completa); }
      for (const p of paneles) if (p.ve) { if (p.clase === 'gps') pintaGps(p); else if (S.grande === p) E.dibuja3d(p.panel.getBoundingClientRect()); else dibujaCamara(p, p.panel.getBoundingClientRect(), false); }
      if (R.camaras.some(c => c.tipo === '360' && c.ve)) for (const c of R.camaras) if (c.cono && c.tipo === '360') E.mira(c.cono, c.yaw, c.pit);
    },
    marca(t, sobre) { for (const g of graficos) if (g.ve) { g.fila.lastElementChild.style.left = t / R.duracion * 100 + '%'; valoresEn(g, sobre === undefined ? t : sobre); } },
  };
};
