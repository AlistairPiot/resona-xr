import * as THREE from '../vendor/three.module.min.js';

const MINT = 0xd2ff3c;
const BLUE = 0x58a6ff;
const CORAL = 0xff6b57;
const DEEP = 0x0f1115;

// Terrain de pickleball, en mètres : 6,10 x 13,41, zone de non-volée à 2,13 m du filet.
const HALF_W = 3.05;
const HALF_L = 6.7;
const KITCHEN = 2.13;
const PLAYER_Z = 5.2;

const CAMERAS = {
  overview: { pos: [10, 7.4, 14], look: [0, 0.8, 0], orbit: true },
  player: { pos: [3.4, 2.3, 10.6], look: [0, 1.3, 3.8], orbit: false },
  top: { pos: [12.5, 12.5, 0.01], look: [0, 0, 0], orbit: false },
  system: { pos: [13, 7.5, 13.5], look: [0, 1, 0], orbit: true },
  audio: { pos: [3.8, 3.0, 12.5], look: [0.4, 0.9, 1.2], orbit: false },
  dark: { pos: [8.5, 4.8, 11], look: [0, 0.9, 0], orbit: true },
};

// Intensité de chaque couche visuelle selon le propos de la slide.
const MODES = {
  hero: { court: 1, ball: 1, audio: 0.4, beam: 0.3, haptic: 0.3, cams: 0, layer: 0, ghost: 1 },
  layers: { court: 1, ball: 1, audio: 0.9, beam: 0.8, haptic: 0.6, cams: 0, layer: 1, ghost: 1 },
  dark: { court: 0.16, ball: 0, audio: 0, beam: 0, haptic: 0, cams: 0, layer: 0, ghost: 0.2 },
  court: { court: 1, ball: 1, audio: 0, beam: 0, haptic: 0, cams: 0, layer: 0, ghost: 1 },
  system: { court: 0.9, ball: 1, audio: 0.5, beam: 0.6, haptic: 0.5, cams: 1, layer: 0, ghost: 1 },
  audio: { court: 0.8, ball: 1, audio: 1, beam: 1, haptic: 0.8, cams: 0, layer: 0, ghost: 1 },
};

// Abscisses successives des frappes : alternent centre et lignes de côté pour déclencher le retour haptique.
const HIT_X = [0.6, -2.6, 1.2, 2.7, -0.8, 2.5, -2.4, 0.2];
const LEG_FLIGHT = 0.95;
const LEG_RISE = 0.75;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function track(material, base) {
  material.transparent = true;
  material.userData.base = base;
  return material;
}

function applyFade(root, k) {
  root.traverse((o) => {
    const m = o.material;
    if (m && m.userData && m.userData.base !== undefined) m.opacity = m.userData.base * k;
  });
}

function lineMat(color, base) {
  return track(new THREE.LineBasicMaterial({ color }), base);
}

function segments(points, material) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.LineSegments(geometry, material);
}

function glowTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCourt() {
  const group = new THREE.Group();
  const lines = lineMat(MINT, 0.95);
  const pts = [
    [-HALF_W, 0.01, HALF_L], [HALF_W, 0.01, HALF_L],
    [-HALF_W, 0.01, -HALF_L], [HALF_W, 0.01, -HALF_L],
    [HALF_W, 0.01, -HALF_L], [HALF_W, 0.01, HALF_L],
    [-HALF_W, 0.01, -HALF_L], [-HALF_W, 0.01, HALF_L],
    [-HALF_W, 0.01, KITCHEN], [HALF_W, 0.01, KITCHEN],
    [-HALF_W, 0.01, -KITCHEN], [HALF_W, 0.01, -KITCHEN],
    [0, 0.01, KITCHEN], [0, 0.01, HALF_L],
    [0, 0.01, -KITCHEN], [0, 0.01, -HALF_L],
  ];
  group.add(segments(pts, lines));

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 2, HALF_L * 2).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: 0x1b2230, depthWrite: false }), 0.6),
  );
  group.add(floor);

  const kitchen = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 2, KITCHEN * 2).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: CORAL, depthWrite: false }), 0.1),
  );
  kitchen.position.y = 0.005;
  group.add(kitchen);

  const grid = new THREE.GridHelper(60, 60, 0x1f2430, 0x161a22);
  grid.position.y = -0.02;
  track(grid.material, 0.7);
  group.add(grid);

  // Filet : mailles et poteaux.
  const netMat = lineMat(0xbfe6ff, 0.65);
  const net = [];
  const x0 = -HALF_W - 0.2;
  const x1 = HALF_W + 0.2;
  [0, 0.3, 0.6, 0.9].forEach((y) => net.push([x0, y, 0], [x1, y, 0]));
  for (let x = x0; x <= x1 + 0.001; x += 0.35) net.push([x, 0, 0], [x, 0.9, 0]);
  net.push([x0, 0, 0], [x0, 0.98, 0], [x1, 0, 0], [x1, 0.98, 0]);
  group.add(segments(net, netMat));
  return group;
}

function makePerson(color) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.2, 1.3, 10, 4),
    track(new THREE.MeshBasicMaterial({ color, wireframe: true }), 0.25),
  );
  body.position.y = 0.75;
  const head = new THREE.Group();
  head.position.y = 1.62;
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), track(new THREE.MeshBasicMaterial({ color }), 0.95)));
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.165, 0.012, 6, 20, Math.PI),
    track(new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.8),
  );
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.07, 0.04),
    track(new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.85),
  );
  visor.position.set(0, 0, 0.14);
  head.add(band, visor);
  group.add(body, head);
  return { group, head };
}

function makeCameraRigs() {
  const group = new THREE.Group();
  const lines = lineMat(BLUE, 0.5);
  const bodyMat = track(new THREE.MeshBasicMaterial({ color: BLUE }), 0.95);
  const corners = [
    [-HALF_W, 0, -HALF_L], [HALF_W, 0, -HALF_L], [HALF_W, 0, HALF_L], [-HALF_W, 0, HALF_L],
  ];
  [[-5.2, 3.4, -8.4], [5.2, 3.4, -8.4], [5.2, 3.4, 8.4], [-5.2, 3.4, 8.4]].forEach((s) => {
    const pts = [];
    corners.forEach((c) => pts.push(s, c));
    pts.push([s[0], 0, s[2]], s);
    group.add(segments(pts, lines));
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.46), bodyMat);
    body.position.set(...s);
    body.lookAt(0, 0, 0);
    group.add(body);
  });
  return group;
}

export function createScene(canvas) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(DEEP);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(DEEP, 0.024);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

  const court = makeCourt();
  scene.add(court);

  // Calque « réalité étendue » au-dessus du terrain (slide XR).
  const layer = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_W * 2 + 3, HALF_L * 2 + 3, 8, 14).rotateX(-Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: MINT, wireframe: true, depthWrite: false }), 0.28),
  );
  layer.position.y = 2.7;
  scene.add(layer);

  const opponent = makePerson(CORAL);
  const player = makePerson(BLUE);
  opponent.group.position.z = -PLAYER_Z;
  player.group.position.z = PLAYER_Z;
  player.head.rotation.y = Math.PI;
  scene.add(opponent.group, player.group);

  const rigs = makeCameraRigs();
  scene.add(rigs);
  const detectBox = (color) => {
    const box = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.85, 1.95, 0.6)),
      lineMat(color, 0.95),
    );
    rigs.add(box);
    return box;
  };
  const playerBox = detectBox(BLUE);
  const opponentBox = detectBox(CORAL);
  const targetTex = glowTexture([[0, 'rgba(98,230,189,0)'], [0.62, 'rgba(98,230,189,0)'], [0.72, 'rgba(98,230,189,1)'], [0.82, 'rgba(98,230,189,0)']]);
  const ballTarget = new THREE.Sprite(new THREE.SpriteMaterial({ map: targetTex, depthWrite: false }));
  track(ballTarget.material, 0.95);
  ballTarget.scale.setScalar(0.7);
  rigs.add(ballTarget);

  // Balle, halo et traînée.
  const ball = new THREE.Group();
  const ballCore = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), track(new THREE.MeshBasicMaterial({ color: 0xeafff7 }), 1));
  const glowTex = glowTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(98,230,189,0.55)'], [1, 'rgba(98,230,189,0)']]);
  const ballGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false }));
  track(ballGlow.material, 0.9);
  ballGlow.scale.setScalar(0.9);
  ball.add(ballCore, ballGlow);
  scene.add(ball);

  const TRAIL = 42;
  const trailPositions = new Float32Array(TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trail = new THREE.Line(trailGeo, lineMat(MINT, 0.6));
  trail.frustumCulled = false;
  scene.add(trail);

  // Repère auditif : anneau d'azimut autour de la tête du joueur et point dirigé vers la balle.
  const bearing = new THREE.Group();
  bearing.add(new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.008, 6, 64).rotateX(Math.PI / 2),
    track(new THREE.MeshBasicMaterial({ color: MINT }), 0.5),
  ));
  const bearingDot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), track(new THREE.MeshBasicMaterial({ color: 0xffffff }), 1));
  bearing.add(bearingDot);
  scene.add(bearing);

  const beamGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
  const beam = new THREE.Line(beamGeo, track(new THREE.LineDashedMaterial({ color: MINT, dashSize: 0.22, gapSize: 0.16 }), 0.7));
  beam.frustumCulled = false;
  scene.add(beam);

  // Ondes sonores : anneaux émis à chaque frappe et rebond.
  const ringGeo = new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 10 }, () => {
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: MINT, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    mesh.visible = false;
    mesh.userData = { age: 0, life: 1, max: 2.5 };
    scene.add(mesh);
    return mesh;
  });
  function emitRing(pos, color, max = 2.8, life = 1.3) {
    const ring = rings.find((r) => !r.visible);
    if (!ring) return;
    ring.position.copy(pos);
    ring.material.color.setHex(color);
    ring.userData = { age: 0, life, max };
    ring.visible = true;
  }

  // Retour haptique : bandes lumineuses sur les lignes de côté quand le joueur s'en approche.
  const edgeMat = (base) => track(new THREE.MeshBasicMaterial({ color: CORAL, depthWrite: false, blending: THREE.AdditiveBlending }), base);
  const edgeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, HALF_L * 2), edgeMat(1));
  const edgeR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, HALF_L * 2), edgeMat(1));
  edgeL.position.x = -HALF_W;
  edgeR.position.x = HALF_W;
  scene.add(edgeL, edgeR);

  // Poussière lumineuse d'ambiance.
  const dustCount = 360;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 36;
    dustPos[i * 3 + 1] = Math.random() * 12;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 36;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: MINT,
    size: 0.09,
    map: glowTexture([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(dust);

  // Etat de la simulation de rallye.
  let hitIndex = 0;
  let stage = 0;
  let stageT = 0;
  let hitter = -1; // -1 : adversaire (z négatif), +1 : joueur
  const from = new THREE.Vector3(0, 1, -PLAYER_Z + 0.4);
  const to = new THREE.Vector3();
  const ballPos = from.clone();
  const headWorld = new THREE.Vector3();
  let hapticClock = 0;

  function startFlight() {
    const receiver = -hitter;
    const nextX = HIT_X[(hitIndex + 1) % HIT_X.length];
    to.set(nextX, 0, receiver * 3.6);
    from.copy(ballPos);
    if (hitter < 0) emitRing(ballPos, CORAL, 3.2, 1.5);
  }
  startFlight();

  const state = { cam: 'overview', mode: 'hero', side: 'center' };
  const cur = { ...MODES.hero };
  const camPos = new THREE.Vector3(...CAMERAS.overview.pos);
  const camLook = new THREE.Vector3(...CAMERAS.overview.look);
  const tmpPos = new THREE.Vector3();
  const tmpLook = new THREE.Vector3();
  let shift = 0;
  let orbitK = 1;
  let time = 0;
  const speed = reduceMotion ? 0.35 : 1;
  const snap = new URLSearchParams(window.location.search).has('snap');

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function stepRally(dt) {
    stageT += dt;
    const nextX = HIT_X[(hitIndex + 1) % HIT_X.length];
    const duration = stage === 0 ? LEG_FLIGHT : LEG_RISE;
    const u = clamp(stageT / duration, 0, 1);
    if (stage === 0) {
      ballPos.lerpVectors(from, to, u);
      ballPos.y = from.y * (1 - u) + 1.3 * 4 * u * (1 - u);
    } else {
      ballPos.lerpVectors(from, to, u);
      ballPos.y = u + 0.7 * 4 * u * (1 - u);
    }
    if (stageT >= duration) {
      stageT = 0;
      if (stage === 0) {
        stage = 1;
        emitRing(new THREE.Vector3(to.x, 0.02, to.z), MINT, 2.4, 1.2);
        from.copy(ballPos);
        to.set(nextX + 0.3, 1, -hitter * (PLAYER_Z - 0.4));
      } else {
        stage = 0;
        hitter = -hitter;
        hitIndex++;
        ballPos.copy(to);
        startFlight();
      }
    }
    // Les joueurs rejoignent la balle, le frappeur revient au centre.
    const receiver = -hitter;
    const k = 1 - Math.exp(-dt * 4);
    [[opponent, -1], [player, 1]].forEach(([p, sign]) => {
      const desired = sign === receiver ? nextX : 0;
      p.group.position.x += (desired - p.group.position.x) * k;
    });
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000) * speed;
    last = now;
    time += dt;

    stepRally(dt);

    // Interpolation des modes.
    const target = MODES[state.mode] || MODES.hero;
    const km = 1 - Math.exp(-dt * 3);
    Object.keys(cur).forEach((key) => { cur[key] += (target[key] - cur[key]) * km; });

    // Caméra.
    const preset = CAMERAS[state.cam] || CAMERAS.overview;
    orbitK += ((preset.orbit && !reduceMotion ? 1 : 0) - orbitK) * km;
    const angle = Math.sin(time * 0.12) * 0.45 * orbitK;
    tmpPos.set(...preset.pos).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    tmpLook.set(...preset.look);
    const kc = 1 - Math.exp(-dt * 2.2);
    camPos.lerp(tmpPos, kc);
    camLook.lerp(tmpLook, kc);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const shiftTarget = state.side === 'left' ? 0.22 : state.side === 'right' ? -0.22 : 0;
    shift += (shiftTarget - shift) * kc;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    camera.setViewOffset(w, h, -shift * w, 0, w, h);

    // Balle et traînée.
    ball.position.copy(ballPos);
    ball.visible = cur.ball > 0.02;
    for (let i = TRAIL - 1; i > 0; i--) {
      trailPositions[i * 3] = trailPositions[(i - 1) * 3];
      trailPositions[i * 3 + 1] = trailPositions[(i - 1) * 3 + 1];
      trailPositions[i * 3 + 2] = trailPositions[(i - 1) * 3 + 2];
    }
    trailPositions[0] = ballPos.x;
    trailPositions[1] = ballPos.y;
    trailPositions[2] = ballPos.z;
    trailGeo.attributes.position.needsUpdate = true;

    // Repère auditif : tête du joueur -> balle.
    player.head.getWorldPosition(headWorld);
    const dx = ballPos.x - headWorld.x;
    const dz = ballPos.z - headWorld.z;
    const bearingLen = Math.hypot(dx, dz) || 1;
    player.head.rotation.y += (Math.atan2(dx, dz) - player.head.rotation.y) * (1 - Math.exp(-dt * 6));
    bearing.position.copy(headWorld);
    bearingDot.position.set((dx / bearingLen) * 0.55, 0, (dz / bearingLen) * 0.55);

    const pulse = 0.55 + 0.45 * Math.sin(time * 9);
    const bp = beamGeo.attributes.position;
    bp.setXYZ(0, headWorld.x, headWorld.y, headWorld.z);
    bp.setXYZ(1, ballPos.x, ballPos.y, ballPos.z);
    bp.needsUpdate = true;
    beam.computeLineDistances();

    // Ondes sonores.
    rings.forEach((r) => {
      if (!r.visible) return;
      const u = r.userData;
      u.age += dt;
      const k = u.age / u.life;
      if (k >= 1) { r.visible = false; return; }
      r.scale.set(0.1 + k * u.max, 1, 0.1 + k * u.max);
      r.material.opacity = Math.pow(1 - k, 1.5) * 0.9 * cur.audio;
    });

    // Haptique : lignes de côté et onde sous les pieds.
    const px = player.group.position.x;
    const near = clamp((Math.abs(px) - 2.2) / 0.7, 0, 1);
    edgeL.material.opacity = (px < 0 ? near : 0) * pulse * cur.haptic * 0.9;
    edgeR.material.opacity = (px > 0 ? near : 0) * pulse * cur.haptic * 0.9;
    hapticClock += dt;
    if (near > 0.5 && cur.haptic > 0.3 && hapticClock > 0.55) {
      hapticClock = 0;
      emitRing(new THREE.Vector3(px, 0.03, PLAYER_Z), CORAL, 1.2, 0.7);
    }

    // Opacités par couche.
    applyFade(court, cur.court);
    applyFade(opponent.group, 0.3 + 0.7 * cur.ghost);
    applyFade(player.group, 0.45 + 0.55 * cur.court);
    applyFade(layer, cur.layer);
    layer.visible = cur.layer > 0.01;
    applyFade(rigs, cur.cams);
    rigs.visible = cur.cams > 0.01;
    ball.children.forEach((c) => { c.material.opacity = c.material.userData.base * cur.ball; });
    trail.material.opacity = 0.6 * cur.ball;
    beam.material.opacity = cur.beam * (0.35 + 0.4 * pulse);
    const bearingK = Math.max(cur.beam, cur.audio * 0.8);
    applyFade(bearing, bearingK);
    bearing.visible = bearingK > 0.02;
    dust.material.opacity = 0.2 + 0.3 * cur.court;
    dust.rotation.y += dt * 0.02;

    // Boîtes de détection (caméras fixes) qui suivent les joueurs et la balle.
    playerBox.position.set(px, 0.98, PLAYER_Z);
    opponentBox.position.set(opponent.group.position.x, 0.98, -PLAYER_Z);
    ballTarget.position.copy(ballPos);

    renderer.render(scene, camera);
    renderer.domElement.dataset.ready = '1';
  }

  renderer.setAnimationLoop(loop);

  return {
    setState(cam, mode, side) {
      state.cam = cam || 'overview';
      state.mode = mode || 'hero';
      state.side = side || 'center';
      if (snap) {
        // Mode ?snap : pas d'animation de caméra ni de couches (captures d'écran, tests).
        const preset = CAMERAS[state.cam] || CAMERAS.overview;
        Object.assign(cur, MODES[state.mode] || MODES.hero);
        camPos.set(...preset.pos);
        camLook.set(...preset.look);
        shift = state.side === 'left' ? 0.22 : state.side === 'right' ? -0.22 : 0;
        orbitK = preset.orbit ? 1 : 0;
      }
    },
  };
}
