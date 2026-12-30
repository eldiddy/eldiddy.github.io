/* Vista 3D: nube que se construye, barridos de cada sensor, robot, trayectoria y cámara. */
VG.creaEscena = function (R) {
  const T = THREE, { S, lim, $ } = VG, G = Math.PI / 180, quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
  T.ColorManagement.legacyMode = false;
  const ren = new T.WebGLRenderer({ canvas: $('lienzo'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  ren.outputEncoding = T.sRGBEncoding; ren.autoClear = false; ren.setPixelRatio(Math.min(devicePixelRatio, VG.limites.pixeles));

  /* Trayectoria: posición y cuaternión cada dt */
  const N = R.poses.length / 7;
  /* Cada mapa trae la trayectoria con que se armó: al cambiar de mapa, el robot va por la suya */
  const mapas = (R.mapas.length ? R.mapas : [{}]).map(m => ({ zonas: [], ...m, poses: m.poses || R.poses })); let mapa = mapas[0];
  const pose = t => {
    const f = lim(t / R.dt, 0, N - 1), i = Math.min(N - 2, Math.floor(f)), k = f - i, a = i * 7, p = mapa.poses;
    return { p: new T.Vector3(p[a], p[a + 1], p[a + 2]).lerp(new T.Vector3(p[a + 7], p[a + 8], p[a + 9]), k), q: new T.Quaternion(p[a + 3], p[a + 4], p[a + 5], p[a + 6]).slerp(new T.Quaternion(p[a + 10], p[a + 11], p[a + 12], p[a + 13]), k) };
  };
  const rumboDe = q => { const v = new T.Vector3(1, 0, 0).applyQuaternion(q); return Math.atan2(v.y, v.x); };

  /* Robot */
  const cosas = new T.Scene(), nube = new T.Scene();
  cosas.add(new T.HemisphereLight(0xffffff, 0x6d7274, 0.75)); const sol = new T.DirectionalLight(0xffffff, 0.95); sol.position.set(1, -1.4, 2.2); cosas.add(sol);
  const P = VG.creaRobot(R.modelo); cosas.add(P.robot);
  const porte = P.caja.getSize(new T.Vector3()), radio = lim(porte.length() / 2, 0.2, 6), suelo = P.caja.min.z;

  /* Uniformes que comparten todas las nubes */
  const U = { lo: { value: new T.Vector3() }, s: { value: 1 }, dur: { value: R.duracion }, ahora: { value: 0 }, todo: { value: 0 }, color: { value: 0 }, alto: { value: 800 }, tam: { value: 0.085 }, maxp: { value: 24 }, minp: { value: 1.4 }, cerca: { value: 0 }, dpr: { value: 1 },
    barrido: { value: new T.Matrix4() }, tono: { value: new T.Color(1, 1, 1) }, grueso: { value: 0.05 }, aCam: { value: new T.Matrix4() }, K: { value: new T.Vector4() }, medida: { value: new T.Vector2() }, D: { value: new Float32Array(8) }, lente: { value: 0 }, hoja: { value: new T.Vector4(1, 1, 0, 0) } };
  /* Los dos lentes de la 360: giro, centro y foco, curva, cuánto demora en leerse, y cómo gira la cámara mientras tanto (calibra_360.py) */
  const varios = (n, Tipo) => ({ value: Array.from({ length: n }, () => new Tipo()) }), OJOS = { ojo: varios(2, T.Matrix3), centro: varios(2, T.Vector3), curva: varios(2, T.Vector4), lee: varios(2, T.Vector2), mueve: varios(4, T.Vector3) }; Object.assign(U, OJOS);
  const CAB = 'const vec4 NADA=vec4(2.,2.,2.,1.);varying vec4 c;', FRAG = 'varying vec4 c;void main(){vec2 q=gl_PointCoord-.5;if(dot(q,q)>.25)discard;gl_FragColor=c;}';
  const material = v => new T.ShaderMaterial({ uniforms: U, vertexShader: CAB + v, fragmentShader: FRAG });
  const mNube = material(`attribute float t;attribute vec4 dato;uniform vec3 lo;uniform float s,dur,ahora,todo,color,alto,tam,maxp,minp,cerca,dpr;
vec3 rampa(float h){vec3 a=vec3(.15,.31,.80),b=vec3(.10,.56,.86),d=vec3(.33,.83,.74),e=vec3(.93,.83,.36),f=vec3(.93,.46,.22);
 return h<.12?mix(a,b,h/.12):h<.32?mix(b,d,(h-.12)/.2):h<.55?mix(d,e,(h-.32)/.23):mix(e,f,min(1.,(h-.55)/.3));}
void main(){vec3 p=lo+position*s;float n=t/65535.*dur;vec4 m=viewMatrix*vec4(p,1.);
 if(todo<.5&&n>ahora){gl_Position=NADA;gl_PointSize=0.;return;}
 if(length(m.xyz)<cerca){gl_Position=NADA;gl_PointSize=0.;return;}
 vec3 k=mix(rampa(dato.a),dato.rgb*1.1,color);float d=-m.z;float viejo=(todo>.5&&n>ahora)?.45:1.;
 c=vec4(k*viejo*mix(1.,.82,smoothstep(40.,220.,d)),1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(tam*alto*projectionMatrix[1][1]*.5/d,minp*dpr,maxp*dpr);}`);
  /* Barrido del momento en la vista 3D. Los de profundidad traen el color de la cámara */
  const mBarrido = material(`attribute vec4 tinte;uniform mat4 barrido;uniform vec3 tono;uniform float alto,dpr,grueso;void main(){vec3 v=position*.005;vec4 m=viewMatrix*barrido*vec4(v,1.);
 c=vec4(tinte.a>.5?tinte.rgb:tono*(1.-.4*min(1.,length(v)/20.)),1.);gl_Position=projectionMatrix*m;gl_Position.z-=.0015*gl_Position.w;gl_PointSize=clamp(grueso*alto*projectionMatrix[1][1]*.5/-m.z,1.2*dpr,3.2*dpr);}`);
  const CALOR = 'vec3 calor(float r){float q=min(1.,r/20.);return mix(mix(vec3(1.,.25,.2),vec3(1.,.9,.25),min(1.,q*3.)),vec3(.15,.55,1.),smoothstep(.3,.9,q));}';
  /* Barrido proyectado sobre una cámara, con su calibración y distorsión */
  const mSobre = material(`uniform mat4 barrido,aCam;uniform vec4 K;uniform vec2 medida;uniform float D[8],alto,dpr;uniform float lente;${CALOR}
void main(){vec3 p=(aCam*barrido*vec4(position*.005,1.)).xyz;gl_Position=NADA;gl_PointSize=0.;if(p.z<.1)return;vec2 a=p.xy/p.z,u;float r2=dot(a,a);
 if(lente>.5){float r=sqrt(r2)+1e-9,e=atan(r),e2=e*e;u=a*e*(1.+e2*(D[0]+e2*(D[1]+e2*(D[2]+e2*D[3]))))/r;}
 else{vec2 b=max(K.zw,medida-K.zw)/K.xy;if(r2>2.2*dot(b,b))return;float f=(1.+r2*(D[0]+r2*(D[1]+r2*D[4])))/(1.+r2*(D[5]+r2*(D[6]+r2*D[7])));u=a*f+vec2(2.*D[2]*a.x*a.y+D[3]*(r2+2.*a.x*a.x),D[2]*(r2+2.*a.y*a.y)+2.*D[3]*a.x*a.y);}
 vec2 q=(u*K.xy+K.zw)/medida;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);gl_PointSize=max(2.2*dpr,alto*.0055);c=vec4(calor(length(p)),1.);}`);
  /* Barrido sobre la 360: girada con el mouse (cámara virtual) o en la imagen completa */
  const mGira = material(`uniform mat4 barrido;uniform float alto,dpr;${CALOR}void main(){vec4 m=viewMatrix*barrido*vec4(position*.005,1.);c=vec4(calor(length(m.xyz)),1.);gl_Position=projectionMatrix*m;gl_PointSize=max(2.2*dpr,alto*.0055);}`);
  /* Dirección a coordenadas de la imagen 360 (0 a 1, y hacia abajo). lente 0: equirectangular, 1: dos lentes lado a lado */
  const EN360 = `uniform float lente;uniform mat3 ojo[2];uniform vec3 centro[2],mueve[4];uniform vec4 curva[2];uniform vec2 lee[2];
vec2 cae(vec3 d,float lado,mat3 g,vec3 o,vec4 k){vec3 x=g*d;float e=acos(clamp(x.x*lado,-1.,1.)),a=e*e;return normalize(vec2(-x.y*lado,-x.z)+1e-6)*o.z*e*(1.+a*(k.x+a*(k.y+a*(k.z+a*k.w))))+o.xy;}
vec2 en360(vec3 d,float lado){if(lente<.5)return vec2(fract(.5-atan(d.y,d.x)/6.2831853),.5-asin(clamp(d.z,-1.,1.))/3.14159265);
 bool a=lado>0.;mat3 g=a?ojo[0]:ojo[1];vec3 o=a?centro[0]:centro[1];vec4 k=a?curva[0]:curva[1];vec2 q=cae(d,lado,g,o,k);
 float s=dot(q,a?lee[0]:lee[1]);q=cae(normalize(d+cross(s*(mueve[0]+s*(mueve[1]+s*(mueve[2]+s*mueve[3]))),d)),lado,g,o,k);return vec2((q.x+(a?.5:1.5))*.5,q.y+.5);}`;
  /* La imagen completa se muestra derecha, como si la cámara mirara igual que el robot: dos ojos de 190 grados con radio proporcional al ángulo */
  const OJO = (0.5 / (95 * G)).toFixed(6), mCompleta = material(`uniform mat4 barrido,aCam;uniform float alto,dpr;uniform vec4 hoja;${CALOR}${EN360}void main(){vec3 p=(aCam*barrido*vec4(position*.005,1.)).xyz;vec3 n=normalize(p);float l=n.x<0.?-1.:1.;vec2 q=en360(n,l);
 if(lente>.5){q=normalize(vec2(-n.y*l,-n.z)+1e-6)*acos(clamp(n.x*l,-1.,1.))*${OJO}+.5;q.x=(q.x+(l>0.?0.:1.))*.5;}
 if(hoja.z>.5)q=vec2(fract(q.x*2.),(q.x<.5?0.:.5)+q.y*.5);q=(q-.5)*hoja.xy;c=vec4(calor(length(p)),1.);gl_Position=vec4(q.x*2.,-q.y*2.,0.,1.);gl_PointSize=max(2.*dpr,alto*.0045);}`);
  const m360 = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { v: { value: null }, giro: { value: new T.Matrix3() }, tanv: { value: new T.Vector2() }, completa: { value: 0 }, ...OJOS, lente: U.lente, hoja: U.hoja }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D v;uniform mat3 giro;uniform vec2 tanv;uniform float completa;uniform vec4 hoja;${EN360}
vec3 saca(vec2 q){return texture2D(v,vec2(q.x,1.-q.y)).rgb;}
void main(){vec3 d=vec3((u*2.-1.)*tanv,-1.);const vec4 nada=vec4(.043,.063,.075,1.);
 if(completa>.5){vec2 q=vec2(u.x-.5,.5-u.y)/hoja.xy+.5;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.){gl_FragColor=nada;return;}
  if(hoja.z>.5)q=q.y<.5?vec2(q.x*.5,q.y*2.):vec2(q.x*.5+.5,q.y*2.-1.);
  if(lente<.5){vec2 a=(.5-q)*vec2(6.2831853,3.14159265);d=vec3(cos(a.y)*cos(a.x),cos(a.y)*sin(a.x),sin(a.y));}
  else{float l=q.x<.5?1.:-1.;vec2 w=vec2(fract(q.x*2.),q.y)-.5;float r=length(w),e=r/${OJO};if(r>.5){gl_FragColor=nada;return;}w*=sin(e)/(r+1e-6);d=vec3(cos(e),-w)*vec3(l,l,1.);}}
 d=normalize(giro*d);if(lente<.5){gl_FragColor=vec4(saca(en360(d,1.)),1.);return;}
 float k=smoothstep(-.03,.03,d.x);vec3 c=k<=0.?saca(en360(d,-1.)):k>=1.?saca(en360(d,1.)):mix(saca(en360(d,-1.)),saca(en360(d,1.)),k);gl_FragColor=vec4(c,1.);}` });
  const esc360 = new T.Scene(), plana = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); { const q = new T.Mesh(new T.PlaneGeometry(2, 2), m360); q.frustumCulled = false; esc360.add(q); }

  /* Qué partes del mapa están ocupadas, en cubos, y desde cuándo se ven. Con esto la cámara sabe si algo tapa al robot. Cada zona se cuenta cuando el robot se acerca */
  const LADO = lim(radio * 0.6, 0.15, 1.5), clave = (x, y, z) => ((Math.floor(x / LADO) + 32768) * 65536 + Math.floor(y / LADO) + 32768) * 4096 + Math.floor(z / LADO) + 2048;
  const cuenta = (m, a, { ini, cuantos }) => {
    const r = m.ocupa, [x, y, z] = m.lo;
    for (let i = ini * 4; i < (ini + cuantos) * 4; i += 4 * m.salta) { const k = clave(x + a[i] * m.paso, y + a[i + 1] * m.paso, z + a[i + 2] * m.paso), v = r.get(k); r.set(k, v === undefined ? 65536 + a[i + 3] : (Math.floor(v / 65536) + 1) * 65536 + Math.min(v % 65536, a[i + 3])); }  // cuenta y primera hora en un solo número
  };
  /* Cuánto se puede alejar la cámara del robot en una dirección sin que quede un muro entre medio */
  const despejado = (foco, a, p, d) => {
    const r = mapa.ocupa; if (!r) return d;
    for (const g of mapa.gruesas) { const e = g.geometry.boundingSphere; if (!g.contada && e.center.distanceTo(foco) < e.radius + d) { g.contada = true; cuenta(mapa, g.geometry.attributes.position.data.array, g.userData); } }
    const t = S.todo ? 65535 : S.t / R.duracion * 65535;
    for (const lado of [0, -1, 1]) for (let s = radio * 1.5; s < d; s += LADO / 2) {
      const l = lado * radio * 0.8 * s / d, x = foco.x - Math.cos(a) * Math.cos(p) * s - Math.sin(a) * l, y = foco.y - Math.sin(a) * Math.cos(p) * s + Math.cos(a) * l, v = r.get(clave(x, y, foco.z + Math.sin(p) * s));
      if (v !== undefined && v % 65536 <= t && v / 65536 >= r.minimo) { d = s - LADO; break; }
    }
    return Math.max(d, radio * 4);
  };

  /* Nubes por zonas */
  const ponZona = (m, ib, dato, d, centro, r) => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('t', new T.InterleavedBufferAttribute(ib, 1, 3)); g.setAttribute('dato', dato); g.boundingSphere = new T.Sphere(new T.Vector3(...centro), r);
    const p = new T.Points(g, mNube); p.matrixAutoUpdate = false; p.userData = d; p.onBeforeRender = () => { U.lo.value = d.lo; U.s.value = d.paso; U.tam.value = Math.max(0.02, d.vox * 1.4); mNube.uniformsNeedUpdate = true; }; m.grupo.add(p); return p;
  };
  mapas.forEach((m, k) => {
    m.grupo = new T.Group(); m.grupo.visible = !k; nube.add(m.grupo); if (!m.zonas.length) return;
    const arma = () => {
      const ib = new T.InterleavedBuffer(VG.une(`puntos${k}_`, Uint16Array), 4), dato = new T.BufferAttribute(VG.une(`colores${k}_`, Uint8Array), 4, true), lo = new T.Vector3(...m.lo);
      m.ocupa = new Map(); m.salta = Math.max(1, Math.floor(m.n / 2.5e6)); m.ocupa.minimo = Math.max(2, (LADO / m.vox) ** 2 / m.salta); VG.pide(9);
      m.gruesas = m.zonas.map(([ini, cuantos, x, y, z, r, vox]) => ponZona(m, ib, dato, { ini, cuantos, vox, lo, paso: m.paso }, [x, y, z], r));
    };
    if (m.despues) VG.carga(VG.nombres(m.despues), () => {}, arma); else arma();  // en internet la página abre sin esperar al mapa
  });
  /* Nube fina: se bajan las zonas que rodean lo que se mira, y cada una reemplaza a su zona gruesa. Las más lejanas se sueltan.
     En internet cada zona viene en capas que la cubren entera: primero llega una de cada zona cercana y después las que la llenan */
  let bajando = 0; for (const m of mapas) for (const z of m.fina ? m.fina.zonas : []) z.puntos = [];
  const detalla = () => {
    const m = mapa, f = m.fina, { cupo, metros, juntas } = VG.limites; if (!f || !m.gruesas || bajando >= juntas) return;
    const lejos = z => Math.hypot(z.centro[0] - act.x, z.centro[1] - act.y), capas = z => z.capas || 1, orden = [...f.zonas].sort((a, b) => lejos(a) - lejos(b)); let suma = 0, hay = 0;
    const quiero = new Set(orden.filter(z => act.d < 60 && lejos(z) < metros && (suma += z.n) < cupo)); for (const z of f.zonas) hay += z.n * z.puntos.length / capas(z);
    for (const z of orden.reverse()) if (z.puntos.length && !z.baja && hay > cupo * 1.3 && !quiero.has(z)) { for (const p of z.puntos) { m.grupo.remove(p); p.geometry.dispose(); } hay -= z.n * z.puntos.length / capas(z); z.puntos = []; if (z.base !== null) m.gruesas[z.base].visible = true; }
    const [z] = [...quiero].filter(z => !z.baja && z.puntos.length < capas(z)).sort((a, b) => lejos(a) - lejos(b) + 15 * (a.puntos.length - b.puntos.length)); if (!z || !VG.holgada()) return; z.baja = true; bajando++;
    const grupo = z.capas ? `${z.nombre}${z.puntos.length}_` : z.nombre;
    VG.carga(Array.from({ length: z.archivos }, (_, i) => grupo + i), () => {}, () => {
      const b = VG.une(grupo).buffer, n = b.byteLength / 12; z.baja = false; bajando--; VG.pide(4);
      z.puntos.push(ponZona(m, new T.InterleavedBuffer(new Uint16Array(b, 0, n * 4), 4), new T.BufferAttribute(new Uint8Array(b, n * 8), 4, true), { ini: 0, cuantos: n, capa: z.capas && z.puntos.length / z.capas, lo: new T.Vector3(...z.lo), paso: z.paso }, z.centro, z.radio));
      for (const p of z.puntos) p.userData.vox = f.vox * Math.sqrt(capas(z) / z.puntos.length);  // mientras falten capas, los puntos se dibujan más grandes
      if (z.base !== null) m.gruesas[z.base].visible = false;
    });
  };
  /* Lejos, donde varios puntos caen en el mismo píxel, basta con una parte: los primeros de cada zona, que van revueltos, o algunas de sus capas */
  const afina = cam => {
    const f = U.alto.value * cam.projectionMatrix.elements[5] / 2;
    for (const p of mapa.grupo.children) {
      const d = p.userData, e = p.geometry.boundingSphere, junto = d.vox * f / Math.max(0.05, e.center.distanceTo(cam.position) - e.radius) / U.dpr.value, parte = lim(2.5 * junto * junto, 0.03, 1);
      if (d.capa !== undefined) p.visible = d.capa < parte; else p.geometry.setDrawRange(d.ini, Math.ceil(d.cuantos * (mapa.despues ? 1 : parte)));
    }
  };
  /* Barridos: uno por sensor de distancia */
  const TONOS = { lidar: 0xffffff, laser: 0xff5a4d, profundidad: 0xb8c4c8 };
  const ponTanda = fin => {
    const g = new T.BufferGeometry(), pts = VG.une('barrido' + fin, Int16Array), puntos = new T.Points(g, mBarrido), esc = new T.Scene(); puntos.frustumCulled = false; esc.add(puntos); g.setAttribute('position', new T.BufferAttribute(pts, 3));
    g.setAttribute('tinte', new T.BufferAttribute(VG.llegados['tinte' + fin] ? VG.une('tinte' + fin, Uint8Array) : new Uint8Array(pts.length / 3 * 4), 4, true)); return { puntos, esc };
  };
  const barridos = R.barridos.map((b, i) => {
    const ini = [0]; for (const k of b.n) ini.push(ini[ini.length - 1] + k);
    return { ...b, id: i, tanda: b.tanda || b.n.length, tandas: b.tanda ? {} : { 0: ponTanda(i + '_') }, dura: Math.max(1.2, (b.t[b.t.length - 1] - b.t[0]) / b.t.length * 1.6), ini, ve: true, tono: new T.Color(TONOS[b.tipo]) };
  });
  /* En internet los barridos llegan por tandas de unos segundos: quedan en memoria la que se mira y la que sigue */
  const traeTandas = () => {
    for (const b of barridos) {
      const k = Math.floor(Math.max(0, VG.busca(b.t, S.t + 0.02)) / b.tanda), util = j => b.ve && (j === k || j === k + 1) && j * b.tanda < b.n.length;
      for (const j in b.tandas) if (b.tandas[j].puntos && !util(+j) && b.tanda < b.n.length) { b.tandas[j].puntos.geometry.dispose(); delete b.tandas[j]; }
      for (const j of [k, k + 1]) if (util(j) && !b.tandas[j]) { b.tandas[j] = {}; VG.carga(b.que.map(q => `${q}${b.id}_${j}_0`), () => {}, () => { b.tandas[j] = ponTanda(`${b.id}_${j}_`); VG.pide(4); }); }
    }
  };
  const listo = b => { const i = VG.busca(b.t, S.t + 0.02); if (!b.ve || i < 0 || S.t - b.t[i] > b.dura) return false; const j = Math.floor(i / b.tanda); Object.assign(b, { puntos: null }, b.tandas[j]); if (!b.puntos) return false; b.puntos.geometry.setDrawRange(b.ini[i] - b.ini[j * b.tanda], b.n[i]); const p = pose(b.t[i]); U.barrido.value.compose(p.p, p.q, new T.Vector3(1, 1, 1)); U.tono.value.copy(b.tono); U.grueso.value = b.tipo === 'laser' ? 0.09 : 0.05; return true; };

  /* Cinta con el recorrido */
  for (const m of mapas) m.puntosR = Array.from({ length: N }, (_, i) => new T.Vector3().fromArray(m.poses, i * 7));
  let largoTotal = 0; mapa.puntosR.forEach((p, i, l) => { if (i) largoTotal += p.distanceTo(l[i - 1]); });
  const caja = new T.Box3().setFromPoints(mapa.puntosR), centro = caja.getCenter(new T.Vector3());
  mapas.forEach(({ puntosR, poses }, n) => {
    const p = new Float32Array(N * 6), l = new Float32Array(N * 4), t = new Float32Array(N * 2), ix = [];
    for (let i = 0; i < N; i++) {
      const a = puntosR[Math.max(0, i - 3)], b = puntosR[Math.min(N - 1, i + 3)]; let dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy); if (m < 0.05) { const r = rumboDe(new T.Quaternion(...poses.slice(i * 7 + 3, i * 7 + 7))); dx = Math.cos(r); dy = Math.sin(r); m = 1; }
      for (const k of [0, 1]) { const j = i * 2 + k; p.set([puntosR[i].x, puntosR[i].y, puntosR[i].z + suelo + 0.03], j * 3); l.set([-dy / m * (k ? 1 : -1), dx / m * (k ? 1 : -1)], j * 2); t[j] = i * R.dt; }
      if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('lado', new T.BufferAttribute(l, 2)); g.setAttribute('t', new T.BufferAttribute(t, 1)); g.setIndex(ix);
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ahora: U.ahora, ancho: { value: 0.05 } }, transparent: true, depthWrite: false, side: T.DoubleSide,
      vertexShader: 'attribute vec2 lado;attribute float t;uniform float ancho;varying float v;void main(){v=t;gl_Position=projectionMatrix*viewMatrix*vec4(position+vec3(lado*ancho,0.),1.);}', fragmentShader: 'uniform float ahora;varying float v;void main(){gl_FragColor=vec4(1.,1.,1.,v<=ahora?.95:.2);}' }));
    m.frustumCulled = false; m.visible = !n && largoTotal > 0.1; cosas.add(m); mapas[n].cinta = m;
  });
  if (!R.mapas.length) {  // sin mapa: una grilla de 1 m da la escala
    const l = lim(Math.ceil(Math.max(caja.max.x - caja.min.x, caja.max.y - caja.min.y) + 20), 20, 400), g = new T.GridHelper(l, l, 0x3f4d54, 0x243036); g.rotation.x = Math.PI / 2; g.position.set(Math.round(centro.x), Math.round(centro.y), caja.min.z + suelo); cosas.add(g);
  }

  /* Pirámide que marca hacia dónde mira cada cámara */
  const OPT = new T.Matrix4().makeScale(1, -1, -1);
  const creaCono = (cam, color, medioH, medioV) => {
    const h = Math.tan(medioH), v = Math.tan(medioV), k = 1 / Math.hypot(1, h * 0.5), pos = new T.BufferAttribute(new Float32Array([0, 0, 0, -h, v, -1, h, v, -1, h, -v, -1, -h, -v, -1].map(x => x * k)), 3);
    const g = new T.BufferGeometry(); g.setAttribute('position', pos); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]); const gl = new T.BufferGeometry(); gl.setAttribute('position', pos); gl.setIndex([0, 1, 0, 2, 0, 3, 0, 4, 1, 2, 2, 3, 3, 4, 4, 1]);
    const caras = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.09, side: T.DoubleSide, depthWrite: false })), lineas = new T.LineSegments(gl, new T.LineBasicMaterial({ color })); caras.frustumCulled = lineas.frustumCulled = false;
    const M = new T.Matrix4().set(...cam.M), grupo = new T.Group(); grupo.add(caras, lineas); grupo.position.setFromMatrixPosition(M); grupo.quaternion.setFromRotationMatrix(new T.Matrix4().extractRotation(M).multiply(OPT)); P.robot.add(grupo); return grupo;
  };

  /* Cámara principal: foco, distancia, rumbo e inclinación */
  const mira = (c, a, b) => { const f = new T.Vector3(Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)), d = new T.Vector3(Math.sin(a), -Math.cos(a), 0); c.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(d, new T.Vector3().crossVectors(d, f), f.clone().negate())); };
  const libre = new T.PerspectiveCamera(50, 1, 0.05, 3000), INI = { seguir: { d: 3 + radio * 13, y: 0.45, p: 0.46 }, bordo: { d: 0.6 + radio * 1.6, y: 0, p: 0.3 }, cenital: { d: 0, y: Math.PI / 2, p: 1.553 } };
  const meta = { x: 0, y: 0, z: 0, d: 9, a: 0, p: 0.4 }, act = { ...meta }, aj = { ...INI.seguir }; let salto = true, rumbo = 0, tope = Infinity;
  const cambiaVista = v => {
    if (v === 'libre') { if (S.vista !== 'libre') Object.assign(meta, act); } else Object.assign(aj, INI[v]);
    if (v === 'cenital') {
      const r = $('vista').getBoundingClientRect(), z = VG.libreCentro ? VG.libreCentro() : r, w = caja.max.x - caja.min.x + 14 + radio * 6, h = caja.max.y - caja.min.y + 14 + radio * 6, porPx = Math.max(w / z.width, h / z.height); aj.d = porPx * r.height / 2 / Math.tan(25 * G);
      meta.x = centro.x + ((r.left + r.right) / 2 - (z.left + z.right) / 2) * porPx; meta.y = centro.y - ((r.top + r.bottom) / 2 - (z.top + z.bottom) / 2) * porPx; meta.z = centro.z;
    }
    S.vista = v; VG.pide(9);
  };
  const mueve = (dt, q) => {
    const d = Math.atan2(Math.sin(rumboDe(q.q) - rumbo), Math.cos(rumboDe(q.q) - rumbo)); rumbo += d * (salto ? 1 : 1 - Math.exp(-dt * 1.6));
    const medio = (P.caja.min.z + P.caja.max.z) / 2;
    if (S.vista === 'seguir' || S.vista === 'bordo') Object.assign(meta, { x: q.p.x, y: q.p.y, z: q.p.z + medio + (S.vista === 'bordo' ? radio * 0.6 : 0), d: aj.d, a: rumbo + aj.y, p: aj.p }); else if (S.vista === 'cenital') Object.assign(meta, { d: aj.d, a: aj.y, p: aj.p });
    if (S.vista === 'seguir') {  // se acerca rápido si algo tapa al robot y se aleja de a poco cuando queda libre
      const d = despejado(meta, meta.a, meta.p, aj.d), antes = Math.min(tope, aj.d); tope = salto ? d : antes + (d - antes) * (1 - Math.exp(-dt * (d < antes ? 4 : 0.8))); if (Math.abs(d - tope) > 0.02) VG.pide(2); meta.d = Math.min(aj.d, tope);
    }
    const k = salto || quieto ? 1 : 1 - Math.exp(-dt * 4.5); let queda = 0;
    for (const e of ['x', 'y', 'z', 'd', 'a', 'p']) { let v = meta[e] - act[e]; if (e === 'a') v = Math.atan2(Math.sin(v), Math.cos(v)); act[e] += v * k; queda += Math.abs(v); }
    salto = false; if (queda > 0.002) VG.pide(2);
    libre.position.set(act.x, act.y, act.z).addScaledVector(new T.Vector3(Math.cos(act.a) * Math.cos(act.p), Math.sin(act.a) * Math.cos(act.p), -Math.sin(act.p)), -act.d); mira(libre, act.a, -act.p);
  };

  /* Dibujo dentro de un recuadro de la página */
  const zona = b => { const y = innerHeight - b.bottom; ren.setViewport(b.left, y, b.width, b.height); ren.setScissor(b.left, y, b.width, b.height); U.alto.value = b.height * ren.getPixelRatio(); U.dpr.value = ren.getPixelRatio(); };
  const conBarridos = (tipos, mat, cam) => { for (const b of barridos) if (tipos.includes(b.tipo) && listo(b)) { b.puntos.material = mat; ren.render(b.esc, cam); } };
  const fondo = (b, alfa) => { zona(b); ren.setClearColor(0x0b1013, alfa); ren.clear(); };
  const dibuja3d = b => {
    fondo(b, 1); libre.aspect = b.width / b.height; libre.fov = 50; libre.updateProjectionMatrix(); libre.updateMatrixWorld(true);
    U.cerca.value = act.d * (S.vista === 'bordo' ? 0.6 : 0.12);  // pegados a la cámara se verían como manchas gigantes
    detalla(); afina(libre); ren.render(nube, libre); conBarridos(['lidar', 'laser', 'profundidad'], mBarrido, libre);
    const lejos = act.d > 40 + radio * 10, cinta = mapa.cinta; cinta.material.depthTest = !lejos; cinta.material.uniforms.ancho.value = Math.max(0.035, act.d * 0.0016);
    for (const c of VG.camaras) if (c.cono) { c.cono.scale.setScalar(act.d < radio * 6 ? radio * 0.5 : Math.max(radio * 1.4, act.d * 0.05)); for (const m of c.cono.children) m.material.depthTest = !lejos; }
    ren.render(cosas, libre);
  };
  const girada = new T.PerspectiveCamera(78, 1, 0.05, 300);
  /* Una cámara normal se ve en su propio video, debajo del lienzo: aquí se abre el hueco y se dibuja el LiDAR encima */
  const dibujaCam = (c, b) => {
    zona(b); ren.setClearColor(0, 0); ren.clear(); if (!S.lidar || !c.K || !c.M) return;
    U.K.value.set(...c.K); U.medida.value.set(c.w, c.h); U.D.value.fill(0); c.D.slice(0, 8).forEach((v, i) => U.D.value[i] = v); U.lente.value = /equidistant|fisheye|kannala/.test(c.modelo) ? 1 : 0; sobre(c); conBarridos(['lidar', 'laser'], mSobre, plana);
  };
  const sobre = c => { const q = pose(S.t); U.aCam.value.compose(q.p, q.q, new T.Vector3(1, 1, 1)).multiply(new T.Matrix4().set(...c.M)).invert(); };
  /* Giro que deshace el temblor de la imagen que se está viendo, en el marco del robot */
  const cual = c => c.porCuadro * lim(Math.round(((c.parte || 0) + (c.v.hora || 0)) * c.fps), 0, c.giros.length / c.porCuadro - 1);
  const temblor = (c, M) => {
    const k = cual(c), r = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(M));
    return r.clone().multiply(new T.Quaternion(c.giros[k], c.giros[k + 1], c.giros[k + 2], c.giros[k + 3]).normalize()).multiply(r.invert());
  };
  const ponLentes = c => {
    const g = c.giroscopio, k = cual(c);
    for (let l = 0; l < 2; l++) {
      const [x, y, z, cx, cy, foco, ...curva] = g ? g.cada[l] : [0, 0, 0, 0, 0, 1, ...(c.lente.k || [])], n = Math.hypot(x, y, z);
      U.ojo.value[l].setFromMatrix4(new T.Matrix4().makeRotationAxis(new T.Vector3(x, y, z).divideScalar(n || 1), n)); U.centro.value[l].set(cx, cy, foco * c.lente.f / c.h);
      U.curva.value[l].set(...[...curva, 0, 0, 0, 0].slice(0, 4)); U.lee.value[l].set(...(g ? g.lectura[l] : [0, 0]));
    }
    for (let i = 0; i < 4; i++) if (g && c.estable) U.mueve.value[i].fromArray(c.giros, k + 4 + 3 * i).multiplyScalar(g.escala); else U.mueve.value[i].set(0, 0, 0);
  };
  const dibuja360 = (c, b) => {
    fondo(b, 1); if (!c.textura || c.v.hora === undefined) return; const dos = c.lente.modelo !== 'equirectangular', a = b.width / b.height, t = Math.tan(39 * G), M = c.M ? new T.Matrix4().set(...c.M) : new T.Matrix4();
    m360.uniforms.v.value = c.textura; m360.uniforms.completa.value = c.completa ? 1 : 0; U.lente.value = dos ? 1 : 0; if (dos) ponLentes(c);
    const alta = dos && a < 1, prop = alta ? 0.5 : 2; U.hoja.value.set(Math.min(1, prop / a), Math.min(1, a / prop), alta ? 1 : 0, 0);
    if (c.completa) girada.quaternion.identity(); else mira(girada, c.yaw, c.pit); if (c.estable) girada.quaternion.premultiply(temblor(c, M)); m360.uniforms.tanv.value.set(t * a, t); m360.uniforms.giro.value.setFromMatrix4(new T.Matrix4().extractRotation(M).transpose().multiply(new T.Matrix4().makeRotationFromQuaternion(girada.quaternion))); c.foco = b.height / 2 / t;
    ren.render(esc360, plana); if (!S.lidar || !c.M) return;
    if (c.completa) { const q = pose(S.t); U.aCam.value.compose(new T.Vector3().setFromMatrixPosition(M).applyQuaternion(q.q).add(q.p), q.q.clone().multiply(girada.quaternion), new T.Vector3(1, 1, 1)).invert(); conBarridos(['lidar', 'laser'], mCompleta, plana); return; }
    const q = pose(S.t); girada.aspect = a; girada.updateProjectionMatrix(); girada.position.setFromMatrixPosition(M).applyQuaternion(q.q).add(q.p); girada.quaternion.premultiply(q.q); girada.updateMatrixWorld(true); conBarridos(['lidar', 'laser'], mGira, girada);
  };

  return {
    ren, pose, mapas, barridos, radio, largoTotal, creaCono, cambiaVista, meta, act, aj, libre, dibujaCam, dibuja360, dibuja3d, mira, fondo, quieto, salta() { salto = true; VG.pide(9); },
    ponMapa(i) {
      mapa = mapas[i]; for (const m of mapas) { m.grupo.visible = m === mapa; m.cinta.visible = m === mapa && largoTotal > 0.1; }
      VG.pide(9);
    },
    prepara(dt) {
      const q = pose(S.t); P.robot.position.copy(q.p); P.robot.quaternion.copy(q.q); P.anima(R.juntas, S.t / R.dt); P.robot.updateMatrixWorld(true);
      U.ahora.value = S.t; U.todo.value = S.todo ? 1 : 0; U.color.value = S.color; mueve(dt, q); traeTandas();
    },
    /* Punto del recorrido más cercano a donde se tocó la pantalla */
    cercano(x, y) {
      const r = $('vista').getBoundingClientRect(), v = new T.Vector3(); let mejor = 22, cual = -1;
      for (let i = 0; i < N; i += 2) { v.copy(mapa.puntosR[i]); v.z += suelo; v.project(libre); if (v.z > 1) continue; const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - x, (1 - v.y) / 2 * r.height + r.top - y); if (d < mejor) { mejor = d; cual = i; } }
      return cual < 0 ? null : cual * R.dt;
    },
  };
};
