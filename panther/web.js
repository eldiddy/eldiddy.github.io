/* Versión para internet (la arma arma_web.py): datos en binario, videos por su dirección en varias calidades y un reloj que espera cuando falta algo por bajar. */
(() => {
  const { S, $, nodo } = VG, BASE = window.DIRECCION, A_LA_VEZ = 3;
  const CALIDADES = {
    maxima: { titulo: 'Máxima', cupo: 9e6, metros: 45, juntas: 3, pixeles: 2 },
    alta: { titulo: 'Alta', cupo: 6e6, metros: 40, juntas: 3, pixeles: 2 },
    media: { titulo: 'Media', cupo: 2.5e6, metros: 25, juntas: 2, pixeles: 1 },
  };
  const usa = k => { S.calidad = k; Object.assign(VG.limites, CALIDADES[k]); };
  usa(innerWidth < 1000 || (navigator.connection || {}).saveData ? 'media' : 'alta');
  for (const m of window.RECORRIDO.mapas) Object.assign(m, m.opciones[S.calidad] || m.opciones.alta);

  /* Deshace aprieta() de arma_web.py y deja los números como los espera el visor. Cada columna trae la diferencia con el punto anterior, con los bytes bajos y los altos por separado */
  const suelta = (b, nombre) => {
    const nube = /^(mapa|fino)/.test(nombre), tinte = nombre.startsWith('tinte'), dos = tinte ? 0 : nombre.startsWith('barrido') ? 3 : 4, uno = nube || tinte ? 4 : 0, n = b.length / (dos * 2 + uno);
    const r = new ArrayBuffer(b.length), q = new Uint16Array(r, 0, n * dos), c = new Uint8Array(r, n * dos * 2); let o = 0;
    for (let e = 0; e < dos; e++, o += 2 * n) for (let i = 0, v = 0; i < n; i++) { const z = b[o + i] | b[o + n + i] << 8; v += z >> 1 ^ -(z & 1); q[i * dos + e] = v; }
    for (let e = 0; e < uno; e++, o += n) for (let i = 0, v = 0; i < n; i++) { const z = b[o + i]; v += z >> 1 ^ -(z & 1); c[i * 4 + e] = v; }
    if (nube) for (let i = 0; i < n * 4; i += 4) { q[i + 3] <<= 2; c[i] += c[i + 1]; c[i + 2] += c[i + 1]; }
    return new Uint8Array(r);
  };
  /* Los dos primeros segundos en que baja el mapa dicen si la conexión alcanza, sin esperar a que los videos se corten. Cuenta los megabits de la nube y los de los videos, que bajan a la vez.
     De los videos el navegador informa menos de lo que lleva bajado, por eso basta con 0,9 de lo que piden */
  const deVideo = () => VG.camaras.reduce((suma, c) => { for (let i = 0; i < c.v.buffered.length; i++) suma += (c.v.buffered.end(i) - c.v.buffered.start(i)) * c.mbps[S.calidad]; return suma; }, 0);
  let bajado = 0, desde = 0;
  const mide = n => {
    if (!desde) { desde = performance.now(); bajado = -deVideo(); } bajado += n * 8e-6; const s = (performance.now() - desde) / 1000; if (s < 2) return; desde = Infinity;
    if ((bajado + deVideo()) / s < 0.9 * VG.camaras.reduce((suma, c) => suma + c.mbps[S.calidad], 0)) baja();
  };
  /* Archivos de datos. Si uno falla se pide de nuevo, cada vez más espaciado y sin usar el error que haya guardado el navegador */
  const trae = async nombre => {
    for (let k = 0; ; k++) try {
      const r = await fetch(`${BASE}datos/${nombre}.bin`, { priority: 'low', cache: k ? 'reload' : 'default' }); if (!r.ok) throw new Error(r.status); const b = await new Response(r.body.pipeThrough(new TransformStream({ transform(x, c) { if (nombre.startsWith('mapa')) mide(x.length); c.enqueue(x); } })).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); $('carga').classList.remove('falla'); return suelta(new Uint8Array(b), nombre);
    } catch { $('carga').classList.toggle('falla', k > 1); await pausa(1000 * Math.min(30, 2 ** k)); }
  };
  /* Los videos van primero: la nube y los barridos esperan a que todos tengan imagen, o a lo más ocho segundos */
  const turno = async () => { const tope = Date.now() + 8000; do await pausa(50); while (Date.now() < tope && vivas().some(c => c.v.readyState < 3 && !quieto(c.v))); };
  const pausa = ms => new Promise(sigue => setTimeout(sigue, ms));
  const guarda = (grupo, i, b) => { (VG.llegados[grupo] = VG.llegados[grupo] || [])[i] = b; };
  /* Baja varios a la vez. Mientras se reproduce, de a uno, para no quitarles la conexión a los videos */
  VG.carga = async (lista, avance, listo) => {
    await turno(); let k = 0, hechos = 0; const uno = async n => { while (k < lista.length) { if (n && S.toca) { await pausa(200); continue; } const nombre = lista[k++], [, grupo, i] = nombre.match(/(.*_)(\d+)$/), b = await trae(nombre), corte = b.length / 3 * 2; if (grupo.startsWith('mapa')) for (const [que, x] of [['puntos', b.subarray(0, corte)], ['colores', b.subarray(corte)]]) guarda(grupo.replace(/mapa(\d+).*/, que + '$1_'), i, x); else guarda(grupo, i, b); avance(++hechos / lista.length); } };
    await Promise.all(Array.from({ length: A_LA_VEZ }, (_, n) => uno(n))); if (/^mapa/.test(lista[0])) desde = Infinity; avance(1); listo();
  };

  /* Videos */
  VG.ponVideo = c => {
    c.v.src = BASE + (c.video[S.calidad] || Object.values(c.video)[0]) + (c.fallas ? '?' + c.fallas : '') + '#t=' + Math.max(0.01, S.t).toFixed(2);
    c.v.onerror = () => { c.fallas = (c.fallas || 0) + 1; setTimeout(VG.ponVideo, 1000 * Math.min(60, 2 ** c.fallas), c); };  // si falla se pide de nuevo, cada vez más espaciado
  };
  const adelanto = v => { for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 0.1 && v.buffered.end(i) > v.currentTime) return v.buffered.end(i) - v.currentTime; return 0; };
  /* Eso es una estimación del navegador y puede errar en varios segundos. Cuando un video se corta se sabe que no le queda nada, así que lo que marque ahí es su cero */
  const real = c => { const a = adelanto(c.v); if (c.v.seeking) c.cero = 0; else if (c.v.readyState < 3) c.cero = Math.min(a, 8); return a - (c.cero || 0); };
  const quieto = v => v.networkState === 1;   // el navegador dejó de bajarlo
  const vivas = () => (VG.camaras || []).filter(c => c.ve && !c.v.error && !(S.t > c.v.duration - 0.3));
  /* Una vez parado, no vuelve a partir hasta tener dos segundos bajados: así no avanza a tirones. Safari en iPhone no baja un video hasta que se le pide reproducir, por eso se empuja */
  VG.espera = () => {
    if (!VG.visor) return false; const faltan = vivas().filter(c => (real(c) < 2 && S.espera && c.v.readyState < 4) || c.v.readyState < 3); for (const c of VG.camaras || []) { const falta = faltan.includes(c); c.empuja = falta && (c.empuja || quieto(c.v)); c.panel.classList.toggle('baja', falta && (S.toca || !quieto(c.v))); } alcanza(faltan.length > 0); return faltan.length > 0;
  };
  $('play').addEventListener('click', () => { for (const c of vivas()) if (c.v.paused) c.v.play().catch(() => {}); });  // con ahorro de batería, iPhone solo acepta que un video parta con el toque de la persona
  VG.holgada = () => !S.toca || vivas().every(c => real(c) > 4);

  /* Si la conexión no alcanza, pasa sola a la calidad que sigue: cuando lo esperado desde el último salto supera doce segundos, descontando un décimo de lo reproducido */
  let deuda = 0, antes = 0, donde = 0;
  const alcanza = falta => {
    const dt = Math.min(0.5, (performance.now() - antes) / 1000); antes = performance.now(); if (Math.abs(S.t - donde) > 1) deuda = 0; donde = S.t; if (!S.toca) return;
    deuda = Math.max(0, deuda + (falta ? dt : -dt / 10)); if (deuda > 12) baja();
  };
  const baja = () => { deuda = 0; const sigue = hay[hay.findIndex(([k]) => k === S.calidad) + 1]; if (sigue) { elige.value = sigue[0]; cambia(sigue[0]); } };
  const cambia = k => { usa(k); deuda = 0; VG.visor.nitidez(); for (const c of VG.camaras) VG.ponVideo(c); VG.pide(9); };
  const hay = Object.entries(CALIDADES).filter(([k]) => window.RECORRIDO.camaras.every(c => c.video[k]));
  const elige = nodo('select', { onchange: e => cambia(e.target.value) }, ...hay.map(([k, c]) => nodo('option', { value: k, textContent: c.titulo, selected: k === S.calidad })));
  $('vel').parentElement.after(nodo('label', { className: 'sel' }, 'Calidad ', elige));
})();
