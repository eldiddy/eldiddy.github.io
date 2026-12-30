/* Arranque, tiempo, controles y gestos. */
(() => {
  const R = window.RECORRIDO, { S, $, lim, mmss } = VG, DURA = R.duracion; document.title = R.nombre; document.body.classList.toggle('sin-mapa', !R.mapas.length);
  const archivos = [...R.mapas, ...R.barridos, ...R.camaras].flatMap(x => VG.nombres(x.archivos));

  const arranca = () => {
    VG.camaras = []; const E = VG.creaEscena(R), P = VG.creaPaneles(R, E), pista = $('pista');
    /* Controles que no aplican a este recorrido no se muestran */
    const pintada = R.mapas.some(m => m.con_color > 0.02); $('colores').hidden = !pintada; $('c-todo').hidden = !R.mapas.length; S.color = pintada ? 1 : 0;
    $('mapas').hidden = R.mapas.length < 2; R.mapas.forEach((m, i) => { const b = document.createElement('button'); b.dataset.m = i; b.textContent = m.titulo; $('mapas').append(b); }); if (R.mapas.length) E.ponMapa(0);
    $('c-lidar').hidden = !(R.barridos.some(b => b.tipo !== 'profundidad') && R.camaras.some(c => c.M && (c.K || c.lente)));

    /* Videos: siguen a la línea de tiempo acelerando o frenando un poco, sin saltos */
    const sincroniza = () => {
      S.espera = VG.espera(); const corre = S.toca && !S.espera && !pista.classList.contains('mueve');
      for (const c of R.camaras) {
        if (c.elige && c.ve) c.elige(S.t); const v = c.v; if (v.readyState < 1) continue; if (!c.ve) { if (!v.paused) v.pause(); continue; } const t = lim(S.t - (c.parte || 0) + 0.002, 0, v.duration - 0.01), dif = v.currentTime - t;
        if (!corre) { if (S.toca && c.empuja) { v.playbackRate = 0.1; if (v.paused) v.play().catch(() => {}); } else if (!v.paused) v.pause(); if (Math.abs(dif) > (S.toca && S.espera ? 0.3 : 0.01) && !v.seeking) v.currentTime = t; continue; } if (v.paused) v.play().catch(() => {});
        if (Math.abs(dif) > Math.max(0.3, S.vel * 0.25)) { if (!v.seeking) v.currentTime = t; } else v.playbackRate = lim(S.vel * (1 - lim(dif / S.vel * 1.5, -0.5, 0.5)), 0.1, 16);
      }
    };
    const cuadro = dt => { E.prepara(dt); E.ren.setScissorTest(true); P.dibuja(); };

    /* Tiempo */
    const ponTiempo = t => { S.t = lim(t, 0, DURA); VG.pide(4); };
    const rotulos = () => { const f = S.t / DURA * 100 + '%'; $('hecho').style.width = f; $('perilla').style.left = f; $('hora').firstChild.textContent = mmss(S.t); pista.setAttribute('aria-valuenow', Math.round(S.t)); pista.setAttribute('aria-valuetext', mmss(S.t)); P.marca(S.t, sobre); };
    const botones = () => {
      for (const b of $('modos').children) b.setAttribute('aria-pressed', b.dataset.v === S.vista); for (const b of $('mapas').children) b.setAttribute('aria-pressed', +b.dataset.m === S.mapa); for (const b of $('colores').children) b.setAttribute('aria-pressed', +b.dataset.c === S.color);
      $('play').setAttribute('aria-label', S.toca ? 'Pausar' : 'Reproducir'); $('play').innerHTML = `<svg viewBox="0 0 24 24"><path d="${S.toca ? 'M6 4.5h4v15H6zM14 4.5h4v15h-4z' : 'M7 4.5v15l13-7.5z'}"/></svg>`;
    };
    const alterna = () => { if (!S.toca && S.t >= DURA) S.t = 0; S.toca = !S.toca; VG.pide(9); botones(); };
    $('hora').lastChild.textContent = ' / ' + mmss(DURA); pista.setAttribute('aria-valuemax', Math.round(DURA));
    const cada = [1, 2, 5, 10, 30, 60, 120, 300, 600, 1800, 3600].find(c => DURA / c <= 12) || 7200;
    $('marcas').innerHTML = Array.from({ length: Math.floor(DURA / cada) + 1 }, (_, i) => `<span style="left:${i * cada / DURA * 100}%">${mmss(i * cada)}</span>`).join('');
    $('play').onclick = alterna; $('vel').onchange = e => S.vel = +e.target.value; $('todo').onchange = e => { S.todo = e.target.checked; VG.pide(9); }; $('lidar').onchange = e => { S.lidar = e.target.checked; VG.pide(9); };
    $('modos').onclick = e => { const v = e.target.dataset.v; if (v) { E.cambiaVista(v); botones(); } }; $('mapas').onclick = e => { if (e.target.dataset.m) { S.mapa = +e.target.dataset.m; E.ponMapa(S.mapa); botones(); } }; $('colores').onclick = e => { if (e.target.dataset.c) { S.color = +e.target.dataset.c; VG.pide(9); botones(); } };

    /* La pista y los gráficos comparten el eje: se puede arrastrar en cualquiera */
    let sobre; const enX = e => { const r = pista.getBoundingClientRect(), k = lim((e.clientX - r.left) / r.width, 0, 1); $('globo').textContent = mmss(k * DURA) + (DURA < 120 ? '.' + Math.floor(k * DURA * 10 % 10) : ''); $('globo').style.left = k * 100 + '%'; return k * DURA; };
    for (const el of [pista, $('graficos')]) {
      el.onpointerdown = e => { el.setPointerCapture(e.pointerId); pista.classList.add('mueve'); ponTiempo(enX(e)); }; el.onpointerup = el.onpointercancel = () => pista.classList.remove('mueve');
      el.onpointermove = e => { sobre = enX(e); pista.classList.add('sobre'); if (pista.classList.contains('mueve')) ponTiempo(sobre); else P.marca(S.t, sobre); }; el.onpointerleave = () => { sobre = undefined; pista.classList.remove('sobre'); P.marca(S.t); };
    }
    addEventListener('keydown', e => {
      if (/SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return; const paso = e.shiftKey ? 30 : DURA < 60 ? 1 : 5;
      if (e.key === ' ' && !/BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); alterna(); } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); ponTiempo(S.t + (e.key === 'ArrowRight' ? paso : -paso)); }
    });

    /* Sin esto el navegador toma el segundo arrastre como texto seleccionado y lo corta */
    addEventListener('dragstart', e => e.preventDefault());
    const { aj, meta, act } = E, G = Math.PI / 180, acerca = f => { const o = S.vista === 'libre' ? meta : aj; o.d = lim(o.d * f, E.radio * 1.5, 1500); VG.pide(4); };
    const arrastra = (el, que) => {
      const dedos = new Map(); let recorrido = 0, sep = 0; el.addEventListener('contextmenu', e => e.preventDefault());
      el.addEventListener('pointerdown', e => { if (e.target.tagName === 'BUTTON') return; el.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) recorrido = 0; sep = 0; });
      el.addEventListener('pointermove', e => {
        const a = dedos.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]); recorrido += Math.abs(dx) + Math.abs(dy); VG.pide(4); const c = que(), h = el.clientHeight;
        if (c) { if (c.tipo === '360' && !c.completa) { const f = c.foco || h; c.yaw += dx / f / Math.max(0.3, Math.cos(c.pit)); c.pit = lim(c.pit + dy / f, -1.5, 1.5); } return; } if (recorrido < 5) return;
        if (dedos.size === 2) { const [p, q] = [...dedos.values()], n = Math.hypot(p[0] - q[0], p[1] - q[1]); if (sep) acerca(sep / n); sep = n; } const fijo = S.vista === 'seguir' || S.vista === 'bordo';
        if ((e.buttons & 2) || e.shiftKey || dedos.size === 2 || S.vista === 'cenital') { if (fijo) { E.cambiaVista('libre'); botones(); } const k = act.d * 2 * Math.tan(25 * G) / h / dedos.size, s = Math.sin(act.a), co = Math.cos(act.a), kv = k / Math.max(0.35, Math.sin(act.p)); meta.x += -dx * k * s + dy * kv * co; meta.y += dx * k * co + dy * kv * s; return; }
        const o = fijo ? aj : meta; o[fijo ? 'y' : 'a'] -= dx * 0.006; o.p = lim(o.p + dy * 0.005, 0.03, 1.55);
      });
      const suelta = e => { if (dedos.delete(e.pointerId) && e.type === 'pointerup' && recorrido < 5 && !que() && el.id === 'vista') { const t = E.cercano(e.clientX, e.clientY); if (t !== null) ponTiempo(t); } }; el.addEventListener('pointerup', suelta); el.addEventListener('pointercancel', suelta);
      el.addEventListener('wheel', e => { if (!que()) { e.preventDefault(); acerca(Math.exp(e.deltaY * 0.0012)); } }, { passive: false });
    };
    arrastra($('vista'), () => S.grande); for (const p of P.paneles) if (p.clase === 'camara') arrastra(p.panel, () => S.grande === p ? null : p);

    /* Lazo: solo dibuja cuando algo cambió */
    let previo = 0; const lazo = ms => {
      requestAnimationFrame(lazo); const dt = Math.min(0.5, (ms - previo) / 1000 || 0); previo = ms;
      if (S.toca && !S.espera) { S.t += dt * S.vel; if (S.t >= DURA) { S.t = DURA; S.toca = false; botones(); } VG.pide(3); } sincroniza(); if (VG.sucio > 0) { VG.sucio--; cuadro(dt); rotulos(); }
    };
    const cabe = () => { E.ren.setSize(innerWidth, innerHeight, false); P.acomoda(); }, nitidez = () => E.ren.setPixelRatio(Math.min(devicePixelRatio, VG.limites.pixeles));
    addEventListener('resize', cabe); botones(); cabe(); $('carga').classList.add('lista'); VG.visor = { E, P, ponTiempo, sincroniza, nitidez, fija() { E.salta(); cuadro(0); rotulos(); } }; requestAnimationFrame(lazo);
  };
  VG.carga(archivos, k => $('carga').firstElementChild.textContent = Math.round(k * 100), () => setTimeout(() => {
    try { arranca(); } catch (e) { $('carga').textContent = /WebGL/i.test(e.message) ? 'El navegador no pudo usar la tarjeta gráfica. Reiniciar el computador si se acaba de actualizar su driver.' : 'No se pudo abrir: ' + e.message; throw e; }
  }, 30));
})();
