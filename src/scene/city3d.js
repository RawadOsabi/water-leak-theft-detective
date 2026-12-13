// 3D blueprint of the Jeddah network: districts, mains, flowing water,
// leak spray and theft siphons. Pure presentation - no model logic here.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { DISTRICTS } from '../model/sim.js';

export const COLORS = {
  ground: 0x12324a, land: 0x173f5c, line: 0xcfe3ee, water: 0x9fe8ff,
  normal: 0x6fd3c1, leak: 0xf2a93b, theft: 0xe0457b, sea: 0x0d2639,
};

const PLANT = new THREE.Vector3(3.4, 0, 18.2);
// Looking north from the south, like a map: the Red Sea on the left, Obhur at the top.
const OVERVIEW = new THREE.Vector3(3, 23, 25);
const CENTER = new THREE.Vector3(-0.5, 0, 1.2);

export function createCity(container, { onSelect } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setClearColor(COLORS.ground);
  container.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.className = 'label-layer';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COLORS.ground, 34, 70);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.copy(OVERVIEW);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minDistance = 8; controls.maxDistance = 55;
  controls.target.copy(CENTER);
  controls.autoRotate = false; controls.autoRotateSpeed = 0.35;

  scene.add(new THREE.HemisphereLight(0xdff4ff, 0x0b2233, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(-10, 20, 8); scene.add(sun);

  // ---- Ground: blueprint grid, land outline, Red Sea hatching ----
  const grid = new THREE.GridHelper(90, 90, COLORS.line, COLORS.line);
  grid.material.transparent = true; grid.material.opacity = 0.07; grid.position.y = -0.02;
  scene.add(grid);

  // Coastline traced from Google Maps (lat/lon projected like the districts), with Obhur creek in the north.
  const coast = [[3.5, 60], [0.9, 24], [0.3, 17.4], [-0.3, 14.75], [-1.28, 12.11], [-2.27, 10.01], [-4.24, 8.43], [-5.6, 6.85],
    [-6.3, 3.69], [-6.75, -0.53], [-6.95, -4.74], [-6.95, -8.95], [-6.95, -12.7], [-6.6, -13.3], [-4.0, -13.95],
    [-3.3, -14.6], [-4.2, -15.3], [-6.5, -15.95], [-6.6, -19], [-6.3, -24], [-6.3, -60]];
  const shape = new THREE.Shape();
  shape.moveTo(coast[0][0], coast[0][1]);
  for (const [x, z] of coast) shape.lineTo(x, z);
  shape.lineTo(60, 60); shape.lineTo(60, -60); shape.closePath();
  const landGeo = new THREE.ShapeGeometry(shape); landGeo.rotateX(Math.PI / 2);
  const land = new THREE.Mesh(landGeo, new THREE.MeshBasicMaterial({ color: COLORS.land, side: THREE.DoubleSide }));
  land.position.y = -0.01; scene.add(land);
  const coastLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(coast.map(([x, z]) => new THREE.Vector3(x, 0.01, z))),
    new THREE.LineBasicMaterial({ color: COLORS.line, transparent: true, opacity: 0.8 }));
  scene.add(coastLine);

  const seaMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(COLORS.line) } },
    vertexShader: 'varying vec2 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vP;
      void main(){
        // swell lines parallel to the coast, rolling in towards the shore (+x)
        float bend = sin(vP.y*0.33 + uTime*0.45)*0.9 + sin(vP.y*0.9 - uTime*0.7)*0.25;
        float w = sin((vP.x + bend)*1.7 - uTime*1.9);
        float crest = smoothstep(0.94, 1.0, w);
        float glint = smoothstep(0.985, 1.0, sin(vP.x*3.1 + vP.y*2.3 - uTime*2.6)) * 0.5;
        float fade = smoothstep(-40., -12., vP.x);
        gl_FragColor = vec4(uColor, (crest*0.5 + glint*0.25)*fade); }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(70, 130), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(-31, -0.015, 0); scene.add(sea); // sits under the land, so it shows only offshore

  const mk = (text, cls) => { const el = document.createElement('div'); el.className = cls; el.textContent = text; return new CSS2DObject(el); };
  const seaLabel = mk('Red Sea', 'map-note'); seaLabel.position.set(-11, 0, 3); scene.add(seaLabel);

  // ---- Desalination plant (supply) ----
  const plant = new THREE.Group();
  const pm = new THREE.MeshStandardMaterial({ color: 0x2f6b8f, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 24), pm);
    tank.position.set(i * 1.6 - 1.6, 0.6, 0); plant.add(tank);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(tank.geometry, 30), new THREE.LineBasicMaterial({ color: COLORS.line }));
    e.position.copy(tank.position); plant.add(e);
  }
  plant.position.copy(PLANT); scene.add(plant);
  const plantLabel = mk('Shuaiba desalination supply', 'map-note'); plantLabel.position.set(PLANT.x, 2, PLANT.z); scene.add(plantLabel);

  // ---- Trunk main and branches ----
  const trunk = new THREE.CatmullRomCurve3([
    PLANT.clone(), new THREE.Vector3(4.6, 0.08, 12), new THREE.Vector3(4.7, 0.08, 8.4), new THREE.Vector3(4.3, 0.08, 1.4),
    new THREE.Vector3(1.0, 0.08, -2.6), new THREE.Vector3(-1.2, 0.08, -6.2), new THREE.Vector3(-2.4, 0.08, -12.3),
  ]);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x5fa8cf, transparent: true, opacity: 0.55, emissive: 0x0e3a55 });
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(trunk, 200, 0.16, 10), pipeMat));

  const trunkPts = trunk.getSpacedPoints(200);
  const branches = DISTRICTS.map((d) => {
    const target = new THREE.Vector3(d.x, 0.06, d.z);
    let best = trunkPts[0];
    for (const p of trunkPts) if (p.distanceTo(target) < best.distanceTo(target)) best = p;
    const mid = best.clone().lerp(target, 0.5); mid.x = best.x * 0.3 + target.x * 0.7;
    return new THREE.CatmullRomCurve3([best.clone(), mid, target]);
  });
  for (const c of branches) scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.06, 6), pipeMat));

  // Distribution mains between neighbouring districts. Water runs from the district nearer the
  // trunk to the one further away, so you can watch it pass from district to district.
  const feed = branches.map((c) => c.getLength());
  const links = [], seen = new Set();
  DISTRICTS.forEach((a, i) => {
    DISTRICTS.map((b, j) => [j, Math.hypot(a.x - b.x, a.z - b.z)]).filter(([j, d]) => j !== i && d < 5.2)
      .sort((p, q) => p[1] - q[1]).slice(0, 3).forEach(([j]) => {
        const key = Math.min(i, j) + '-' + Math.max(i, j); if (seen.has(key)) return; seen.add(key);
        const [from, to] = feed[i] <= feed[j] ? [i, j] : [j, i];
        const A = new THREE.Vector3(DISTRICTS[from].x, 0.05, DISTRICTS[from].z), B = new THREE.Vector3(DISTRICTS[to].x, 0.05, DISTRICTS[to].z);
        const mid = A.clone().lerp(B, 0.5); mid.y = 0.05;
        links.push({ from, to, curve: new THREE.CatmullRomCurve3([A, mid, B]) });
      });
  });
  const linkMat = new THREE.MeshStandardMaterial({ color: 0x5fa8cf, transparent: true, opacity: 0.45, emissive: 0x0e3a55 });
  for (const l of links) scene.add(new THREE.Mesh(new THREE.TubeGeometry(l.curve, 16, 0.04, 5), linkMat));

  // ---- District hex towers ----
  const towers = DISTRICTS.map((d) => {
    const g = new THREE.Group();
    const h = 0.4 + (d.base / 1240) * 2.4;
    const geo = new THREE.CylinderGeometry(0.86, 0.94, h, 6);
    const mat = new THREE.MeshStandardMaterial({ color: COLORS.normal, transparent: true, opacity: 0.42, emissive: COLORS.normal, emissiveIntensity: 0.12, roughness: 0.6 });
    const body = new THREE.Mesh(geo, mat); body.position.y = h / 2; body.userData.id = d.id;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: COLORS.line, transparent: true, opacity: 0.9 }));
    edges.position.y = h / 2;
    // Stacked floors to read as a built district
    for (let k = 1; k < Math.floor(h / 0.45); k++) {
      const ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.87, 0.87, 0.001, 6)), new THREE.LineBasicMaterial({ color: COLORS.line, transparent: true, opacity: 0.18 }));
      ring.position.y = k * 0.45; g.add(ring);
    }
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.2, 6), new THREE.MeshBasicMaterial({ color: COLORS.normal, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    halo.rotation.x = -Math.PI / 2; halo.rotation.z = Math.PI / 6; halo.position.y = 0.03;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.75, 40), new THREE.MeshBasicMaterial({ color: COLORS.water, transparent: true, opacity: 0.0 }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(1.05, 0.02, 0.8); g.add(pool);
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshStandardMaterial({ color: COLORS.theft, emissive: COLORS.theft, emissiveIntensity: 0.8 }));
    marker.position.y = h + 0.8; marker.visible = false;
    g.add(body, edges, halo, marker);
    g.position.set(d.x, 0, d.z);
    const el = document.createElement('div'); el.className = 'dlabel';
    el.innerHTML = `<b>${d.name}</b><span></span>`;
    el.addEventListener('click', () => onSelect && onSelect(d.id));
    const lab = new CSS2DObject(el); lab.position.set(0, h + 0.35, 0); g.add(lab);
    scene.add(g);
    return { g, body, mat, halo, marker, pool, h, el, span: el.querySelector('span'), pulse: 0, label: 'normal', risk: 0 };
  });

  // ---- Water particles ----
  const PER_BRANCH = 7, TRUNK_N = 80, PER_LINK = 8;
  const total = DISTRICTS.length * PER_BRANCH + TRUNK_N + links.length * PER_LINK;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: COLORS.water }), total);
  scene.add(drops);
  const dropState = [];
  for (let i = 0; i < TRUNK_N; i++) dropState.push({ curve: trunk, t: i / TRUNK_N, speed: 0.035, d: -1 });
  DISTRICTS.forEach((d, j) => { for (let i = 0; i < PER_BRANCH; i++) dropState.push({ curve: branches[j], t: i / PER_BRANCH, speed: 0.28, d: j }); });
  links.forEach((l) => { const sp = 1.5 / l.curve.getLength(); for (let i = 0; i < PER_LINK; i++) dropState.push({ curve: l.curve, t: i / PER_LINK, speed: sp, d: l.to, link: true }); });
  const flowScale = DISTRICTS.map(() => 1);

  // ---- Leak spray and theft siphon particles ----
  const SPRAY = 140;
  const sprayGeo = new THREE.BufferGeometry();
  const sprayPos = new Float32Array(DISTRICTS.length * SPRAY * 3);
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: COLORS.water, size: 0.17, transparent: true, opacity: 0.95 }));
  scene.add(spray);
  const sprayVel = DISTRICTS.map(() => Array.from({ length: SPRAY }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), life: Math.random() })));

  const theftGeo = new THREE.BufferGeometry();
  const theftPos = new Float32Array(DISTRICTS.length * 18 * 3);
  theftGeo.setAttribute('position', new THREE.BufferAttribute(theftPos, 3));
  const siphon = new THREE.Points(theftGeo, new THREE.PointsMaterial({ color: COLORS.theft, size: 0.13, transparent: true, opacity: 0.95 }));
  scene.add(siphon);

  let events = DISTRICTS.map(() => ({ cause: 'normal' }));
  let showTruth = true;
  let selected = -1;
  let focus = null;

  // ---- Interaction ----
  const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
  const bodies = towers.map((t) => t.body);
  renderer.domElement.addEventListener('pointerdown', (e) => { renderer.domElement._down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    const dn = renderer.domElement._down; if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(bodies)[0];
    if (hit && onSelect) onSelect(hit.object.userData.id);
  });

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); labels.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container); resize();

  const tmp = new THREE.Object3D(); const clock = new THREE.Clock();
  const col = new THREE.Color();

  let capT = 0;
  function frame(stepDt) {
    const capture = typeof stepDt === 'number';
    let dt, time;
    if (capture) { dt = stepDt; capT += stepDt; time = capT; } else { dt = Math.min(clock.getDelta(), 0.05); time = clock.elapsedTime; }
    seaMat.uniforms.uTime.value = time;

    if (focus) {
      controls.target.lerp(focus.target, 0.06);
      camera.position.lerp(focus.pos, 0.05);
      if (camera.position.distanceTo(focus.pos) < 0.05) focus = null;
    }
    controls.update();

    dropState.forEach((s, i) => {
      const k = s.d >= 0 ? flowScale[s.d] : 1;
      s.t = (s.t + dt * s.speed * k) % 1;
      tmp.position.copy(s.curve.getPointAt(s.t)); tmp.position.y += 0.05;
      tmp.scale.setScalar(s.link ? 1.05 : 1); tmp.updateMatrix(); drops.setMatrixAt(i, tmp.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;

    towers.forEach((t, i) => {
      const ev = events[i];
      // leak spray: ballistic droplets
      const leaking = showTruth && ev.cause === 'leak';
      sprayVel[i].forEach((p, j) => {
        const o = (i * SPRAY + j) * 3;
        if (leaking) {
          p.life -= dt * 0.9;
          if (p.life <= 0) {
            const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 0.9 * (0.5 + ev.size * 3);
            p.p.set(DISTRICTS[i].x + 1.05, 0.1, DISTRICTS[i].z + 0.8);
            p.v.set(Math.cos(a) * sp * 0.5, 3.4 + Math.random() * 2.2 * (0.6 + ev.size * 3), Math.sin(a) * sp * 0.5);
            p.life = 0.8 + Math.random() * 0.6;
          }
          p.v.y -= 9.8 * dt * 0.6; p.p.addScaledVector(p.v, dt);
          if (p.p.y < 0.02) { p.p.y = 0.02; p.v.multiplyScalar(0.3); }
          sprayPos[o] = p.p.x; sprayPos[o + 1] = p.p.y; sprayPos[o + 2] = p.p.z;
        } else { sprayPos[o + 1] = -99; }
      });
      // theft: water drawn off to an illegal tap / meter glitch
      const stealing = showTruth && ev.cause === 'theft';
      for (let j = 0; j < 18; j++) {
        const o = (i * 18 + j) * 3;
        if (stealing) {
          const u = ((time * 0.5 + j / 18) % 1);
          const d = DISTRICTS[i];
          if (ev.mode === 'tampered') {
            const a = j / 18 * Math.PI * 2 + time;
            theftPos[o] = d.x + Math.cos(a) * 0.5; theftPos[o + 1] = t.h + 0.8 + Math.sin(time * 3 + j) * 0.25; theftPos[o + 2] = d.z + Math.sin(a) * 0.5;
          } else {
            theftPos[o] = d.x + 0.9 + u * 1.9; theftPos[o + 1] = 0.12 + Math.sin(u * Math.PI) * 0.8; theftPos[o + 2] = d.z - 0.45 - u * 1.0;
          }
        } else theftPos[o + 1] = -99;
      }
      t.pool.material.opacity += ((leaking ? 0.35 : 0) - t.pool.material.opacity) * 0.05;
      t.pool.scale.setScalar(0.6 + t.pool.material.opacity * 3 + Math.sin(time * 3) * 0.05);
      t.marker.visible = stealing;
      if (stealing) { t.marker.rotation.y += dt * 2; t.marker.position.y = t.h + 0.8 + Math.sin(time * 2) * 0.12; }

      // agent belief -> colour, halo pulse
      col.set(COLORS[t.label]);
      t.mat.color.lerp(col, 0.08); t.mat.emissive.lerp(col, 0.08);
      t.mat.emissiveIntensity = 0.12 + t.risk * 0.5;
      t.halo.material.color.copy(t.mat.color);
      const pulse = t.risk > 0.5 ? (Math.sin(time * 4) * 0.5 + 0.5) : 0;
      t.halo.material.opacity = t.risk > 0.5 ? 0.35 + pulse * 0.5 : (i === selected ? 0.6 : 0.0);
      t.halo.scale.setScalar(1 + pulse * 0.15 + (i === selected ? 0.1 : 0));
    });
    sprayGeo.attributes.position.needsUpdate = true;
    theftGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
    labels.render(scene, camera);
    if (!capture && !window.__CAPTURE) requestAnimationFrame(() => frame());
  }
  if (!window.__CAPTURE) requestAnimationFrame(() => frame());

  return {
    setEvents(ev) { events = ev; },
    setShowTruth(v) { showTruth = v; },
    update(result, readings) {
      result.districts.forEach((d, i) => {
        const t = towers[i];
        t.label = d.risk > 0.5 ? d.label === 'normal' ? (d.posterior.leak >= d.posterior.theft ? 'leak' : 'theft') : d.label : 'normal';
        t.risk = d.risk;
        t.span.textContent = `${Math.round(d.risk * 100)}%`;
        t.el.dataset.state = t.label;
        flowScale[i] = readings ? readings[i].inflow / DISTRICTS[i].base : 1;
      });
    },
    select(id) {
      selected = id;
      towers.forEach((t, i) => t.el.classList.toggle('sel', i === id));
      if (id < 0) return;
      const d = DISTRICTS[id];
      controls.autoRotate = false;
      focus = { target: new THREE.Vector3(d.x, 0.8, d.z), pos: new THREE.Vector3(d.x + 3.5, 8.5, d.z + 11) };
    },
    overview() { selected = -1; towers.forEach((t) => t.el.classList.remove('sel')); focus = { target: CENTER.clone(), pos: OVERVIEW.clone() }; },
    setAutoRotate(v) { controls.autoRotate = v; },
    step(dt) { frame(dt); },
    camera, controls,
  };
}
