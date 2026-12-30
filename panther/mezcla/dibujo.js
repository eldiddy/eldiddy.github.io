/* Dibuja juntos un mesh de malla.py y un splat (.ply de Brush). Todo va en los ejes del splat: el mapa del visor menos su origen, z hacia arriba. */
const Dibujo = canvas => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('sin WebGL2');
  const programa = (v, f) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp usampler2D;\n' + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return new Proxy({ p }, { get: (o, k) => k in o ? o[k] : (o[k] = gl.getUniformLocation(p, k)) });
  };
  const textura = (formato, w, h, f, tipo, datos) => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, formato, w, h, 0, f, tipo, datos); return t; };
  const LADO = 4096, filas = n => Math.max(1, Math.ceil(n / LADO)), celda = (x, y) => Math.floor(x * 4) * 100003 + Math.floor(y * 4);   // suelo cada 25 cm

  /* Mesh. clase: por cuadrado, 1 si se queda en el mesh. solo: 0 todo, 1 lo que se queda, 2 lo que pasa al splat */
  const pMalla = programa(`layout(location=0) in vec3 p;layout(location=1) in vec2 uv;uniform mat4 V,P;uniform vec3 centro;uniform int base,solo;uniform usampler2D clase;out vec2 t;flat out int id;
    void main(){id=base+gl_VertexID/4;t=uv;int c=int(texelFetch(clase,ivec2(id%${LADO},id/${LADO}),0).r);gl_Position=(solo==1&&c==0)||(solo==2&&c==1)?vec4(2,2,2,1):P*V*vec4(vec3(p.x,-p.z,p.y)-centro,1);}`,
    `in vec2 t;flat in int id;uniform sampler2D foto;uniform bool numera;out vec4 o;void main(){int n=id+1;o=numera?vec4(n&255,(n>>8)&255,(n>>16)&255,255)/255.:vec4(texture(foto,t).rgb,1);}`);
  const mallas = []; let clase = null, centro = [0, 0, 0], cuadrados = 0;
  const ponMalla = async (b, origen) => {
    const d = new DataView(b), n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), ini = 28 + n, vista = k => { const v = j.bufferViews[k]; return new Uint8Array(b, ini + v.byteOffset, v.byteLength); }; centro = origen; for (const m of mallas.splice(0)) gl.deleteTexture(m.foto); cuadrados = 0;
    const suelo = new Map();
    for (const x of j.meshes[0].primitives) {
      const vao = gl.createVertexArray(), pos = vista(j.accessors[x.attributes.POSITION].bufferView); gl.bindVertexArray(vao);
      for (const [k, datos, c] of [[0, pos, 3], [1, vista(j.accessors[x.attributes.TEXCOORD_0].bufferView), 2]]) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, c, gl.FLOAT, false, 0, 0); }
      const i = vista(j.accessors[x.indices].bufferView); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null);
      const foto = gl.createTexture(), img = await createImageBitmap(new Blob([vista(j.images[x.material].bufferView)], { type: 'image/jpeg' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      gl.bindTexture(gl.TEXTURE_2D, foto); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 2); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); img.close();
      const a = pos.byteOffset % 4 ? new Float32Array(pos.slice().buffer) : new Float32Array(pos.buffer, pos.byteOffset, pos.byteLength / 4); for (let k = 0; k < a.length; k += 12) { const x = a[k] - origen[0], y = -a[k + 2] - origen[1], z = a[k + 1] - origen[2], c = celda(x, y); if (!(suelo.get(c) <= z)) suelo.set(c, z); }
      mallas.push({ vao, foto, base: cuadrados, n: i.byteLength / 4 }); cuadrados += i.byteLength / 24;
    }
    ponClase(new Uint8Array(cuadrados).fill(1)); return { suelo, extras: j.extras || {} };
  };
  const ponClase = c => { const r = new Uint8Array(LADO * filas(cuadrados)); r.set(c); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); clase = textura(gl.R8UI, LADO, filas(cuadrados), gl.RED_INTEGER, gl.UNSIGNED_BYTE, r); };

  /* Splat. Cada gaussiana es un rectángulo del tamaño de su elipse en la imagen, dibujado de atrás hacia adelante. El mesh tapa lo que queda detrás */
  const pSplat = programa(`layout(location=0) in uint i;uniform mat4 V;uniform vec2 lado;uniform float foco,cerca,lejos,acerca;uniform sampler2D a,b;uniform usampler2D c;out vec2 q;flat out vec4 color;
    void main(){
      ivec2 k=ivec2(i%${LADO}u,i/${LADO}u);vec4 A=texelFetch(a,k,0),B=texelFetch(b,k,0);uvec2 C=texelFetch(c,k,0).rg;vec3 m=(V*vec4(A.xyz,1)).xyz;float z=-m.z;gl_Position=vec4(2,2,2,1);if(z<cerca)return;
      mat3 R=mat3(V),S=R*mat3(A.w,B.x,B.y,B.x,B.z,B.w,B.y,B.w,uintBitsToFloat(C.r))*transpose(R);
      vec3 jx=vec3(1,0,m.x/z)*foco/z,jy=vec3(0,1,m.y/z)*foco/z,sx=S*jx,sy=S*jy;float xx=dot(jx,sx),yy=dot(jy,sy),xy=dot(jx,sy);
      float me=.5*(xx+yy),r=length(vec2(.5*(xx-yy),xy)),l1=me+r,l2=max(me-r,0.);vec2 e=abs(xy)<1e-6*me?(xx>=yy?vec2(1,0):vec2(0,1)):normalize(vec2(xy,l1-xx));
      vec2 u=foco*m.xy/z,s=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=s*3.;l1=min(sqrt(l1),1024.);l2=min(sqrt(l2),1024.);if(any(greaterThan(abs(u)-3.*l1,.5*lado)))return;
      u+=q.x*l1*e+q.y*l2*vec2(-e.y,e.x);color=vec4(C.g&255u,(C.g>>8)&255u,(C.g>>16)&255u,C.g>>24)/255.;float d=max(z-acerca,cerca);gl_Position=vec4(u*2./lado,(lejos+cerca-2.*lejos*cerca/d)/(lejos-cerca),1);}`,
    `in vec2 q;flat in vec4 color;out vec4 o;void main(){float r=dot(q,q);if(r>9.)discard;float a=color.a*exp(-.5*r);o=vec4(color.rgb*a,a);}`);
  let splat = null;
  const ponSplat = b => {
    const t = new TextDecoder().decode(new Uint8Array(b, 0, Math.min(b.byteLength, 20000))), fin = t.indexOf('end_header\n') + 11, campos = [...t.slice(0, fin).matchAll(/property float (\S+)/g)].map(m => m[1]), n = +t.match(/element vertex (\d+)/)[1], w = campos.length, x = new Float32Array(b.slice(fin, fin + n * w * 4)), en = k => campos.indexOf(k);
    const [ix, iy, iz, r0, g0, b0, op, s0, q0] = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'rot_0'].map(en), h = filas(n), A = new Float32Array(LADO * h * 4), B = new Float32Array(LADO * h * 4), C = new Uint32Array(LADO * h * 2), F = new Float32Array(C.buffer), pos = new Float32Array(n * 3), u8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let i = 0; i < n; i++) {
      const o = i * w, s = [0, 1, 2].map(k => Math.exp(2 * x[o + s0 + k])); let [a, c, d, e] = [x[o + q0], x[o + q0 + 1], x[o + q0 + 2], x[o + q0 + 3]]; const l = Math.hypot(a, c, d, e) || 1; a /= l; c /= l; d /= l; e /= l;
      const R = [1 - 2 * (d * d + e * e), 2 * (c * d - a * e), 2 * (c * e + a * d), 2 * (c * d + a * e), 1 - 2 * (c * c + e * e), 2 * (d * e - a * c), 2 * (c * e - a * d), 2 * (d * e + a * c), 1 - 2 * (c * c + d * d)], S = (p, q) => R[p * 3] * R[q * 3] * s[0] + R[p * 3 + 1] * R[q * 3 + 1] * s[1] + R[p * 3 + 2] * R[q * 3 + 2] * s[2];
      pos[i * 3] = A[i * 4] = x[o + ix]; pos[i * 3 + 1] = A[i * 4 + 1] = x[o + iy]; pos[i * 3 + 2] = A[i * 4 + 2] = x[o + iz]; A[i * 4 + 3] = S(0, 0); B[i * 4] = S(0, 1); B[i * 4 + 1] = S(0, 2); B[i * 4 + 2] = S(1, 1); B[i * 4 + 3] = S(1, 2); F[i * 2] = S(2, 2);
      const y = v => u8(0.5 + 0.28209479 * v); C[i * 2 + 1] = (y(x[o + r0]) | y(x[o + g0]) << 8 | y(x[o + b0]) << 16 | u8(1 / (1 + Math.exp(-x[o + op]))) << 24) >>> 0;
    }
    if (splat) for (const k of ['a', 'b', 'c']) gl.deleteTexture(splat[k]);
    const vao = gl.createVertexArray(), orden = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, orden); gl.bufferData(gl.ARRAY_BUFFER, n * 4, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null);
    splat = { n, pos, vao, orden, a: textura(gl.RGBA32F, LADO, h, gl.RGBA, gl.FLOAT, A), b: textura(gl.RGBA32F, LADO, h, gl.RGBA, gl.FLOAT, B), c: textura(gl.RG32UI, LADO, h, gl.RG_INTEGER, gl.UNSIGNED_INT, C) }; return splat;
  };
  const usaOrden = o => { gl.bindBuffer(gl.ARRAY_BUFFER, splat.orden); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o); };

  /* Cielo de malla.py: una imagen de 360 x 180 grados, detrás de todo */
  const pCielo = programa(`out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0,1);}`,
    `in vec2 q;uniform mat4 V;uniform vec2 lado;uniform float foco;uniform sampler2D foto;out vec4 o;void main(){vec3 d=normalize(transpose(mat3(V))*vec3(q*lado*.5/foco,-1));o=vec4(texture(foto,vec2(fract(atan(-d.y,-d.x)/6.2831853),acos(d.z)/3.14159265)).rgb,1);}`);
  let cielo = null; const ponCielo = async b => { const i = await createImageBitmap(new Blob([b], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }); cielo = textura(gl.RGB8, i.width, i.height, gl.RGB, gl.UNSIGNED_BYTE, i); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); };

  /* V: del mundo a la cámara, por columnas, con la cámara mirando hacia -z */
  const dibuja = (V, foco, w, h, { malla = true, puntos = true, solo = 0, numera = false, conCielo = false } = {}) => {
    const cerca = 0.05, lejos = 600; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, numera ? 0 : 1); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const pon = (k, t, u) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, k); };
    if (conCielo && cielo) { const p = pCielo; gl.useProgram(p.p); gl.disable(gl.DEPTH_TEST); gl.uniformMatrix4fv(p.V, false, V); gl.uniform2f(p.lado, w, h); gl.uniform1f(p.foco, foco); pon(0, cielo, p.foto); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
    if (malla) {
      const p = pMalla; gl.useProgram(p.p); gl.uniformMatrix4fv(p.V, false, V); gl.uniformMatrix4fv(p.P, false, [2 * foco / w, 0, 0, 0, 0, 2 * foco / h, 0, 0, 0, 0, (lejos + cerca) / (cerca - lejos), -1, 0, 0, 2 * lejos * cerca / (cerca - lejos), 0]); gl.uniform3fv(p.centro, centro); gl.uniform1i(p.solo, solo); gl.uniform1i(p.numera, numera); pon(1, clase, p.clase);
      for (const m of mallas) { pon(0, m.foto, p.foto); gl.uniform1i(p.base, m.base); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    }
    if (puntos && splat) {
      const p = pSplat; gl.useProgram(p.p); gl.uniformMatrix4fv(p.V, false, V); gl.uniform2f(p.lado, w, h); gl.uniform1f(p.foco, foco); gl.uniform1f(p.cerca, cerca); gl.uniform1f(p.lejos, lejos); gl.uniform1f(p.acerca, 0.03); pon(0, splat.a, p.a); pon(1, splat.b, p.b); pon(2, splat.c, p.c);
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(splat.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, splat.n);
    }
    gl.bindVertexArray(null);
  };
  return { gl, ponCielo, ponMalla, ponClase, ponSplat, usaOrden, dibuja, celda };
};

/* Orden de las gaussianas de atrás hacia adelante, por cuentas en 65536 pasos de distancia */
const ordena = (pos, V) => {
  const n = pos.length / 3, d = new Float32Array(n), r = new Uint32Array(n), c = new Uint32Array(65537); let a = 1e9, b = -1e9;
  for (let i = 0; i < n; i++) { const z = V[2] * pos[i * 3] + V[6] * pos[i * 3 + 1] + V[10] * pos[i * 3 + 2]; d[i] = z; if (z < a) a = z; if (z > b) b = z; }
  /* z crece hacia la cámara. Paso fino cerca y grueso lejos */
  const g = -V[14], k = z => { const x = g - z; return 65535 - (x <= 0.1 ? 0 : Math.min(65535, Math.log(x * 10) * 7700 | 0)); };
  for (let i = 0; i < n; i++) c[k(d[i]) + 1]++; for (let i = 0; i < 65536; i++) c[i + 1] += c[i]; for (let i = 0; i < n; i++) r[c[k(d[i])]++] = i; return r;
};
