/* Modelo 3D del robot. Origen en el frame base, x adelante, y izquierda, z arriba. */
VG.creaRobot = function (modelo) {
  const T = THREE, robot = new T.Group(), moviles = [];
  const malla = (g, color) => new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, side: T.DoubleSide, flatShading: true }));
  const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer;
  if (modelo) {
    const raiz = new T.Group(), grupos = []; raiz.applyMatrix4(new T.Matrix4().set(...modelo.raiz)); robot.add(raiz);
    for (const e of modelo.enlaces) {
      const g = new T.Group(); g.applyMatrix4(new T.Matrix4().set(...e.M)); (e.padre < 0 ? raiz : grupos[e.padre]).add(g); grupos.push(g);
      if (e.junta) moviles.push({ junta: e.junta, tipo: e.tipo, eje: new T.Vector3(...e.eje).normalize(), g, q: g.quaternion.clone(), p: g.position.clone() });
    }
    for (const p of modelo.piezas) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(bytes(p.v)), 3)); g.setIndex(new T.BufferAttribute(new Uint32Array(bytes(p.i)), 1));
      g.computeVertexNormals(); grupos[p.enlace].add(malla(g, new T.Color(...p.color).convertSRGBToLinear()));
    }
  }
  robot.updateMatrixWorld(true);
  let caja = new T.Box3().setFromObject(robot);
  if (caja.isEmpty()) {  // sin modelo: un bloque con una punta que marca el frente
    const c = malla(new T.BoxGeometry(0.6, 0.4, 0.25), 0xb9c2c6); robot.add(c);
    const p = malla(new T.ConeGeometry(0.12, 0.25, 4), 0xff8a3d); p.rotation.z = -Math.PI / 2; p.position.x = 0.4; robot.add(p); caja = new T.Box3().setFromObject(robot);
  }
  return {
    robot, caja,
    /* juntas: { nombre: [ángulo o avance cada dt] } */
    anima(juntas, f) {
      for (const m of moviles) {
        const v = juntas[m.junta]; if (!v) continue; const i = Math.min(v.length - 2, Math.floor(f)), x = v[i] + (v[i + 1] - v[i]) * (f - i);
        if (m.tipo === 'prismatic') m.g.position.copy(m.p).add(m.eje.clone().multiplyScalar(x).applyQuaternion(m.q)); else m.g.quaternion.copy(m.q).multiply(new T.Quaternion().setFromAxisAngle(m.eje, x));
      }
    },
  };
};
