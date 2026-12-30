/* Estado común del visor y carga de los datos. Todo cuelga de VG para que la página abra sin servidor. */
window.VG = {
  S: { t: 0, toca: false, vel: 1, vista: 'seguir', color: 0, mapa: 0, todo: false, lidar: false, grande: null },
  sucio: 9,              // cuadros que faltan por dibujar: en pausa no se gasta tarjeta gráfica
  llegados: {},
  limites: { cupo: 9e6, metros: 45, juntas: 1, pixeles: 2 },  // nube fina: puntos en memoria, metros alrededor de lo que se mira y zonas que se bajan a la vez. Píxeles dibujados por píxel de la página
  bytes(b64) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64); const s = atob(b64), r = new Uint8Array(s.length); for (let i = 0; i < r.length; i++) r[i] = s.charCodeAt(i); return r; },
  llega(nombre, i, b64) { (VG.llegados[nombre] = VG.llegados[nombre] || [])[i] = VG.bytes(b64); },
  une(nombre, Tipo) {
    const l = VG.llegados[nombre] || []; delete VG.llegados[nombre];
    const r = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of l) { r.set(x, o); o += x.length; }
    return Tipo ? new Tipo(r.buffer) : r;
  },
  pide(n) { VG.sucio = Math.max(VG.sucio, n || 4); },
  /* Índice del último valor de t que no supera a x */
  busca(t, x) { let a = 0, b = t.length - 1; if (!(t[0] <= x)) return -1; while (a < b) { const m = (a + b + 1) >> 1; if (t[m] <= x) a = m; else b = m - 1; } return a; },
  lim: (v, a, b) => Math.min(b, Math.max(a, v)),
  mmss: t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0'),
  $: i => document.getElementById(i),
  nodo(tag, props, ...hijos) { const e = Object.assign(document.createElement(tag), props || {}); e.append(...hijos); return e; },
  /* web.js cambia estas tres cuando los datos llegan por internet */
  ponVideo(c) { c.v.src = c.video; },
  espera: () => false,   // ¿falta por bajar algo de lo que se está viendo?
  holgada: () => true,   // ¿sobra conexión para bajar la nube fina?
  nombres: o => Object.entries(o || {}).flatMap(([n, k]) => Array.from({ length: k }, (_, i) => n + i)),
  /* Baja los archivos de datos uno tras otro y avisa del avance, que puede devolver false para no seguir */
  carga(lista, avance, listo) {
    let k = 0;
    const sigue = () => {
      if (k === lista.length) { avance(1); return listo(); }
      const s = document.createElement('script'); s.src = 'datos/' + lista[k] + '.js';
      s.onload = () => { s.remove(); if (avance(++k / lista.length) !== false) sigue(); };
      s.onerror = () => { VG.$('carga').textContent = 'Falta el archivo datos/' + lista[k] + '.js'; };
      document.body.append(s);
    };
    sigue();
  },
};
