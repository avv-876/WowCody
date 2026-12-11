const canvas = document.querySelector('#webgl');
const fluidCanvas = document.getElementById('fluid-stage-canvas');
const fluidCtx = fluidCanvas ? fluidCanvas.getContext('2d') : null;
const fxCanvas = document.getElementById('cursor-fx-canvas');
const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;

let THREE = null;
let scene, camera, renderer;
let modelPivot;
let bronzeCoreMat;
let outerRing1, outerRing2;
let clock = null;
let currentScroll = 0;

let mouseX = 0;
let mouseY = 0;
let targetMouseX = 0;
let targetMouseY = 0;

// Drag-to-orbit sculpture physics
let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let dragYaw = 0;
let dragPitch = 0;
let dragVelX = 0;
let dragVelY = 0;

// Double-ring cursor + velocity + stardust embers
let cursorX = window.innerWidth / 2;
let cursorY = window.innerHeight / 2;
let outerCursorX = window.innerWidth / 2;
let outerCursorY = window.innerHeight / 2;
let prevCursorX = cursorX;
let prevCursorY = cursorY;

const cursorEmbers = [];
const clickRipples = [];
const pondRipples = [];
const shaderRipplesData = Array.from({ length: 12 }, () => ({ x: -10, y: -10, t: -999, s: 0 }));
let shaderRippleHead = 0;
let lastRippleCursorX = window.innerWidth / 2;
let lastRippleCursorY = window.innerHeight / 2;
let lastRippleSpawnMs = 0;
let lastShaderTime = 0;

// Pour Scroll liquid physics + micro-bubbles
let pourLevel = 0.08;
let pourSlosh = 0;
let prevTargetScroll = 0;
const pourBubbles = Array.from({ length: 38 }, () => ({
  xFrac: Math.random(),
  yOffset: Math.random(),
  r: 1.0 + Math.random() * 2.2,
  speed: 0.045 + Math.random() * 0.095,
  driftPhase: Math.random() * Math.PI * 2,
  alpha: 0.14 + Math.random() * 0.24
}));

let bgMaterial;
let shaderUniforms = null;
let sparkParticles;
const sparkCount = 450;
const sparkData = [];
let isProcessing = false;
let elapsedFallback = 0;
let lastFrameTime = performance.now();

const sizes = { width: window.innerWidth, height: window.innerHeight };

const prefersReduced =
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isFinePointer =
  window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function resizeFxCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (fxCanvas && fxCtx) {
    fxCanvas.width = Math.floor(window.innerWidth * dpr);
    fxCanvas.height = Math.floor(window.innerHeight * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  if (fluidCanvas && fluidCtx) {
    fluidCanvas.width = Math.floor(window.innerWidth * dpr);
    fluidCanvas.height = Math.floor(window.innerHeight * dpr);
    fluidCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function spawnPondRipple(x, y, strength = 0.65) {
  if (prefersReduced) return;
  const maxR = strength > 1.0 ? 155 : 92;
  pondRipples.push({
    x,
    y,
    radius: 4,
    maxRadius: maxR,
    speed: strength > 1.0 ? 175 : 132,
    strength,
    life: 1
  });
  if (pondRipples.length > 26) pondRipples.shift();

  // Mirror into Three.js GLSL uRipples ring buffer
  const aspect = sizes.width / Math.max(1, sizes.height);
  const uvX = ((x / Math.max(1, sizes.width)) - 0.5) * aspect;
  const uvY = 0.5 - y / Math.max(1, sizes.height);
  const nowSec = lastShaderTime;
  shaderRipplesData[shaderRippleHead] = { x: uvX, y: uvY, t: nowSec, s: strength };
  shaderRippleHead = (shaderRippleHead + 1) % shaderRipplesData.length;
  if (shaderUniforms && shaderUniforms.uRipples) {
    const slot = shaderUniforms.uRipples.value[shaderRippleHead === 0 ? 11 : shaderRippleHead - 1];
    if (slot) slot.set(uvX, uvY, nowSec, strength);
  }
}

function renderFluidStage(elapsed, deltaTime, rawScroll, inWorkspace) {
  if (!fluidCtx) return;
  const w = sizes.width;
  const h = sizes.height;
  fluidCtx.clearRect(0, 0, w, h);
  if (prefersReduced) return;

  // Target glass pour height: hero rises 7% -> 92%, workspace rises 4% -> 86%
  const targetPour = inWorkspace
    ? 0.04 + rawScroll * 0.82
    : 0.07 + rawScroll * 0.85;

  const scrollDelta = rawScroll - prevTargetScroll;
  prevTargetScroll = rawScroll;
  pourSlosh += scrollDelta * 26.0;
  pourSlosh *= Math.pow(0.88, deltaTime * 60);
  pourSlosh = Math.max(-1.0, Math.min(1.0, pourSlosh));

  pourLevel += (targetPour - pourLevel) * Math.min(1, deltaTime * 4.2);

  const liquidHeight = h * Math.max(0.02, Math.min(0.96, pourLevel));
  const surfaceY = h - liquidHeight;
  const tiltPx = pourSlosh * 34;
  const waveAmp = 5.5 + Math.abs(pourSlosh) * 14.0;
  const pointerNearMeniscus = Math.max(0, 1 - Math.abs(cursorY - surfaceY) / 110);

  // 1. Liquid coffee/espresso fill path
  fluidCtx.save();
  fluidCtx.beginPath();
  const step = 18;
  for (let x = 0; x <= w + step; x += step) {
    const normX = x / Math.max(1, w) - 0.5;
    const tilt = normX * tiltPx;
    const primaryWave = Math.sin(x * 0.009 + elapsed * 2.1) * waveAmp;
    const secondaryWave = Math.cos(x * 0.019 - elapsed * 1.45) * (waveAmp * 0.42);
    const dx = x - cursorX;
    const cursorBump =
      pointerNearMeniscus > 0 && Math.abs(dx) < 150
        ? Math.sin((dx / 150) * Math.PI * 3.0 - elapsed * 6.0) *
          Math.exp(-(dx * dx) / 4200) *
          10.0 *
          pointerNearMeniscus
        : 0;
    const y = surfaceY + tilt + primaryWave + secondaryWave + cursorBump;
    if (x === 0) fluidCtx.moveTo(0, y);
    else fluidCtx.lineTo(x, y);
  }
  fluidCtx.lineTo(w, h);
  fluidCtx.lineTo(0, h);
  fluidCtx.closePath();

  const bodyGrad = fluidCtx.createLinearGradient(0, surfaceY - 12, 0, h);
  if (inWorkspace) {
    bodyGrad.addColorStop(0, 'rgba(130, 82, 44, 0.14)');
    bodyGrad.addColorStop(0.18, 'rgba(66, 40, 22, 0.22)');
    bodyGrad.addColorStop(1, 'rgba(18, 11, 7, 0.34)');
  } else {
    bodyGrad.addColorStop(0, 'rgba(166, 108, 58, 0.24)');
    bodyGrad.addColorStop(0.14, 'rgba(84, 48, 25, 0.36)');
    bodyGrad.addColorStop(0.6, 'rgba(38, 22, 12, 0.52)');
    bodyGrad.addColorStop(1, 'rgba(16, 10, 6, 0.68)');
  }
  fluidCtx.fillStyle = bodyGrad;
  fluidCtx.fill();

  // Clip bubbles cleanly inside rising glass fluid
  fluidCtx.clip();
  for (let i = 0; i < pourBubbles.length; i++) {
    const b = pourBubbles[i];
    b.yOffset -= b.speed * deltaTime * (1 + Math.abs(pourSlosh) * 1.8);
    if (b.yOffset < 0) b.yOffset = 1;
    const bx = b.xFrac * w + Math.sin(elapsed * 1.4 + b.driftPhase) * 9;
    const by = surfaceY + 8 + b.yOffset * Math.max(20, liquidHeight - 10);
    if (by > surfaceY + 4 && by < h) {
      fluidCtx.fillStyle = `rgba(239, 227, 211, ${(b.alpha * (inWorkspace ? 0.5 : 0.9)).toFixed(3)})`;
      fluidCtx.beginPath();
      fluidCtx.arc(bx, by, b.r, 0, Math.PI * 2);
      fluidCtx.fill();
    }
  }
  fluidCtx.restore();

  // 2. Luminous caramel crema meniscus line on top edge of pour
  fluidCtx.save();
  fluidCtx.beginPath();
  for (let x = 0; x <= w + step; x += step) {
    const normX = x / Math.max(1, w) - 0.5;
    const tilt = normX * tiltPx;
    const primaryWave = Math.sin(x * 0.009 + elapsed * 2.1) * waveAmp;
    const secondaryWave = Math.cos(x * 0.019 - elapsed * 1.45) * (waveAmp * 0.42);
    const dx = x - cursorX;
    const cursorBump =
      pointerNearMeniscus > 0 && Math.abs(dx) < 150
        ? Math.sin((dx / 150) * Math.PI * 3.0 - elapsed * 6.0) *
          Math.exp(-(dx * dx) / 4200) *
          10.0 *
          pointerNearMeniscus
        : 0;
    const y = surfaceY + tilt + primaryWave + secondaryWave + cursorBump;
    if (x === 0) fluidCtx.moveTo(0, y);
    else fluidCtx.lineTo(x, y);
  }
  fluidCtx.strokeStyle = inWorkspace ? 'rgba(212, 154, 89, 0.34)' : 'rgba(232, 182, 124, 0.56)';
  fluidCtx.lineWidth = inWorkspace ? 1.5 : 2.2;
  fluidCtx.stroke();

  fluidCtx.strokeStyle = inWorkspace ? 'rgba(243, 234, 223, 0.14)' : 'rgba(255, 240, 220, 0.3)';
  fluidCtx.lineWidth = 1;
  fluidCtx.stroke();
  fluidCtx.restore();
}

function spawnCursorEmber(x, y, vx, vy) {
  if (prefersReduced || !isFinePointer) return;
  const inStudio = document.body.classList.contains('in-workspace');
  cursorEmbers.push({
    x: x + (Math.random() - 0.5) * 6,
    y: y + (Math.random() - 0.5) * 6,
    vx: vx * 0.14 + (Math.random() - 0.5) * 0.6,
    vy: vy * 0.14 - 0.35 - Math.random() * 0.55,
    life: inStudio ? 0.5 : 0.95,
    size: inStudio ? 1.0 + Math.random() * 1.0 : 1.3 + Math.random() * 1.8,
    color: inStudio ? '235, 216, 192' : Math.random() < 0.5 ? '212, 154, 89' : '239, 227, 211'
  });
  if (cursorEmbers.length > 70) cursorEmbers.shift();
}

function spawnClickRipple(x, y) {
  if (prefersReduced || !isFinePointer) return;
  const inStudio = document.body.classList.contains('in-workspace');
  clickRipples.push({
    x,
    y,
    r: 6,
    life: inStudio ? 0.55 : 0.95,
    color: inStudio ? '235, 216, 192' : '212, 154, 89'
  });
}

function renderCursorFx(deltaTime) {
  if (!fxCtx) return;
  fxCtx.clearRect(0, 0, sizes.width, sizes.height);

  for (let i = cursorEmbers.length - 1; i >= 0; i--) {
    const p = cursorEmbers[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= deltaTime * 2.1;
    if (p.life <= 0) {
      cursorEmbers.splice(i, 1);
      continue;
    }
    fxCtx.fillStyle = `rgba(${p.color}, ${(p.life * 0.72).toFixed(3)})`;
    fxCtx.beginPath();
    fxCtx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    fxCtx.fill();
  }

  for (let i = pondRipples.length - 1; i >= 0; i--) {
    const r = pondRipples[i];
    r.radius += r.speed * deltaTime;
    const progress = (r.radius - 4) / Math.max(1, r.maxRadius);
    r.life = 1 - progress;
    if (r.life <= 0) {
      pondRipples.splice(i, 1);
      continue;
    }

    const fade = Math.pow(r.life, 1.35) * (r.strength > 1.0 ? 0.42 : 0.24);
    // Outer primary water wave crest
    fxCtx.strokeStyle = `rgba(239, 227, 211, ${fade.toFixed(3)})`;
    fxCtx.lineWidth = r.strength > 1.0 ? 1.45 : 1.05;
    fxCtx.beginPath();
    fxCtx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    fxCtx.stroke();

    // Secondary inner harmonic wave ring
    if (r.radius > 14) {
      fxCtx.strokeStyle = `rgba(212, 154, 89, ${(fade * 0.78).toFixed(3)})`;
      fxCtx.lineWidth = 0.9;
      fxCtx.beginPath();
      fxCtx.arc(r.x, r.y, r.radius - 11, 0, Math.PI * 2);
      fxCtx.stroke();
    }

    // Subtle third ripple echo on deeper stone drops
    if (r.strength > 1.0 && r.radius > 28) {
      fxCtx.strokeStyle = `rgba(239, 227, 211, ${(fade * 0.46).toFixed(3)})`;
      fxCtx.lineWidth = 0.75;
      fxCtx.beginPath();
      fxCtx.arc(r.x, r.y, r.radius - 24, 0, Math.PI * 2);
      fxCtx.stroke();
    }
  }

  for (let i = clickRipples.length - 1; i >= 0; i--) {
    const r = clickRipples[i];
    r.r += deltaTime * 150;
    r.life -= deltaTime * 2.2;
    if (r.life <= 0) {
      clickRipples.splice(i, 1);
      continue;
    }
    fxCtx.strokeStyle = `rgba(${r.color}, ${(r.life * 0.65).toFixed(3)})`;
    fxCtx.lineWidth = 1.25;
    fxCtx.beginPath();
    fxCtx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    fxCtx.stroke();
  }
}

function updateSpotlights(clientX, clientY) {
  const surfaces = document.querySelectorAll('.spotlight-surface');
  for (let i = 0; i < surfaces.length; i++) {
    const el = surfaces[i];
    if (el.offsetParent === null) continue;
    const rect = el.getBoundingClientRect();
    if (
      clientX >= rect.left - 140 &&
      clientX <= rect.right + 140 &&
      clientY >= rect.top - 140 &&
      clientY <= rect.bottom + 140
    ) {
      el.style.setProperty('--mx', `${(clientX - rect.left).toFixed(1)}px`);
      el.style.setProperty('--my', `${(clientY - rect.top).toFixed(1)}px`);
      el.style.setProperty('--spot-opacity', '1');
    } else {
      el.style.setProperty('--spot-opacity', '0');
    }
  }
}

function bindMagneticElements() {
  if (prefersReduced || !isFinePointer) return;
  document.querySelectorAll('.magnetic').forEach((el) => {
    if (el.dataset.magneticBound) return;
    el.dataset.magneticBound = '1';
    const strength = Number(el.dataset.magnetic) || 0.16;

    el.addEventListener('mousemove', (e) => {
      if (el.disabled) return;
      const rect = el.getBoundingClientRect();
      const relX = e.clientX - (rect.left + rect.width / 2);
      const relY = e.clientY - (rect.top + rect.height / 2);
      el.style.transform = `translate3d(${(relX * strength).toFixed(2)}px, ${(relY * strength).toFixed(2)}px, 0)`;
    });

    el.addEventListener('mouseleave', () => {
      el.style.transform = 'translate3d(0px, 0px, 0)';
    });
  });
}

function createSparkTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.25, 'rgba(255, 255, 255, 0.85)');
  gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.3)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 16, 16);
  return new THREE.CanvasTexture(c);
}

function createSparks() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(sparkCount * 3);
  const colors = new Float32Array(sparkCount * 3);

  for (let i = 0; i < sparkCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 6.5;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 5.0 - 0.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 6.5;

    if (Math.random() < 0.6) {
      colors[i * 3] = 0.92;
      colors[i * 3 + 1] = 0.58 + Math.random() * 0.16;
      colors[i * 3 + 2] = 0.24 + Math.random() * 0.12;
    } else {
      colors[i * 3] = 0.94;
      colors[i * 3 + 1] = 0.86 + Math.random() * 0.08;
      colors[i * 3 + 2] = 0.74 + Math.random() * 0.1;
    }

    sparkData.push({
      speedX: (Math.random() - 0.5) * 0.4,
      speedY: 0.15 + Math.random() * 0.3,
      speedZ: (Math.random() - 0.5) * 0.4,
      swaySpeed: 0.5 + Math.random() * 1.5,
      swayRadius: 0.05 + Math.random() * 0.15,
      phase: Math.random() * Math.PI * 2
    });
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 0.026,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    map: createSparkTexture()
  });

  sparkParticles = new THREE.Points(geometry, material);
  scene.add(sparkParticles);
}

function createBronzeSculpture() {
  modelPivot = new THREE.Group();
  modelPivot.position.y = -0.12;
  scene.add(modelPivot);

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c88b58'),
    roughness: 0.34,
    metalness: 0.93,
    flatShading: false
  });

  const champagneBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ebb884'),
    emissive: new THREE.Color('#7c4a1e'),
    emissiveIntensity: 0.22,
    roughness: 0.24,
    metalness: 0.95
  });
  bronzeCoreMat = champagneBronzeMat;

  const steelRingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a6b88'),
    roughness: 0.3,
    metalness: 0.92
  });

  const makeExtrudedShape = (pts, depth = 0.18) => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], pts[i][1]);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.032,
      bevelSegments: 7,
      curveSegments: 12
    });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    return geo;
  };

  // Sculpted "<" Chevron
  const leftChevronGeo = makeExtrudedShape([
    [-1.24, 0.0],
    [-0.56, 0.58],
    [-0.44, 0.45],
    [-0.96, 0.0],
    [-0.44, -0.45],
    [-0.56, -0.58]
  ], 0.18);
  const leftChevron = new THREE.Mesh(leftChevronGeo, bronzeMat);
  leftChevron.castShadow = true;
  leftChevron.receiveShadow = true;
  modelPivot.add(leftChevron);

  // Sculpted ">" Chevron
  const rightChevronGeo = makeExtrudedShape([
    [1.24, 0.0],
    [0.56, 0.58],
    [0.44, 0.45],
    [0.96, 0.0],
    [0.44, -0.45],
    [0.56, -0.58]
  ], 0.18);
  const rightChevron = new THREE.Mesh(rightChevronGeo, bronzeMat);
  rightChevron.castShadow = true;
  rightChevron.receiveShadow = true;
  modelPivot.add(rightChevron);

  // Sculpted Center "/" Monolith
  const slashGeo = makeExtrudedShape([
    [-0.28, -0.74],
    [-0.12, -0.74],
    [0.28, 0.74],
    [0.12, 0.74]
  ], 0.24);
  const slashMesh = new THREE.Mesh(slashGeo, champagneBronzeMat);
  slashMesh.castShadow = true;
  slashMesh.receiveShadow = true;
  modelPivot.add(slashMesh);

  // Inner Orbital Ring + 16 Language Constellation Nodes
  outerRing1 = new THREE.Group();
  const ring1Mesh = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.016, 20, 180), bronzeMat);
  ring1Mesh.castShadow = true;
  outerRing1.add(ring1Mesh);

  const nodeGeo = new THREE.SphereGeometry(0.026, 14, 14);
  for (let i = 0; i < 16; i++) {
    const theta = (i / 16) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, i % 4 === 0 ? champagneBronzeMat : bronzeMat);
    node.position.set(Math.cos(theta) * 1.56, Math.sin(theta) * 1.56, 0);
    outerRing1.add(node);
  }
  outerRing1.rotation.x = Math.PI * 0.22;
  outerRing1.rotation.y = -Math.PI * 0.14;
  modelPivot.add(outerRing1);

  // Outer Smoked-Steel Calibration Ring
  outerRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.011, 18, 180), steelRingMat);
  outerRing2.rotation.x = -Math.PI * 0.28;
  outerRing2.rotation.y = Math.PI * 0.18;
  modelPivot.add(outerRing2);
}

function createBackgroundShader() {
  shaderUniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(sizes.width, sizes.height) },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uScroll: { value: 0 },
    uRipples: {
      value: shaderRipplesData.map((r) => new THREE.Vector4(r.x, r.y, r.t, r.s))
    }
  };

  const vertexShader = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const fragmentShader = `
    varying vec2 vUv;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform vec2 uMouse;
    uniform float uScroll;
    uniform vec4 uRipples[12];

    void main() {
      vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / uResolution.y;
      float aspect = uResolution.x / uResolution.y;

      float time = uTime * 0.08;
      float scroll = uScroll;

      float angle1 = 0.6;
      float angle2 = -0.7;
      float angle3 = 1.2;

      float freq1 = 2.4;
      float freq2 = 3.2;
      float freq3 = 4.0;

      vec2 warpedUv = uv;
      float scrollDeform = scroll * 5.0;

      warpedUv.x += sin(uv.y * 2.5 + time * 0.2 + scrollDeform) * 0.35;
      warpedUv.y += cos(uv.x * 2.5 - time * 0.15 - scrollDeform * 0.8) * 0.35;

      warpedUv.x += sin(uv.y * 1.2 - time * 0.1 - scrollDeform * 1.5) * 0.25;
      warpedUv.y += cos(uv.x * 1.2 + time * 0.18 + scrollDeform * 1.2) * 0.25;

      // Pond ripple radial wave refraction & crema specular caustics
      float rippleCaustic = 0.0;
      for (int i = 0; i < 12; i++) {
        vec4 rp = uRipples[i];
        float age = uTime - rp.z;
        if (rp.w > 0.0 && age >= 0.0 && age < 2.8) {
          vec2 delta = uv - rp.xy;
          float dist = length(delta);
          float radius = age * 0.52;
          float diff = dist - radius;
          float env = exp(-diff * diff * 260.0) * exp(-age * 1.25) * rp.w;
          float wave = sin(diff * 54.0) * env;
          vec2 dir = dist > 0.0001 ? delta / dist : vec2(0.0);
          warpedUv += dir * wave * 0.055;
          rippleCaustic += max(0.0, wave) * 0.42;
        }
      }

      vec2 scrollDrift = vec2(scroll * 0.04, -scroll * 0.02);
      vec2 mouseShift = vec2(uMouse.x * aspect * 0.05, uMouse.y * 0.05);
      warpedUv += scrollDrift + mouseShift;

      vec2 dir1 = vec2(cos(angle1), sin(angle1));
      vec2 dir2 = vec2(cos(angle2), sin(angle2));
      vec2 dir3 = vec2(cos(angle3), sin(angle3));

      float w1 = sin(dot(warpedUv, dir1) * freq1 + time * 1.0);
      float w2 = cos(dot(warpedUv, dir2) * freq2 - time * 1.4 + w1 * 0.4);
      float w3 = sin(dot(warpedUv, dir3) * freq3 + time * 1.8 + w2 * 0.5);

      float waveField = w1 * 0.50 + w2 * 0.35 + w3 * 0.15;

      float wideSheen = pow(max(0.0, 1.0 - abs(waveField - 0.1)), 2.5);
      float crispSpecular = pow(max(0.0, 1.0 - abs(waveField - 0.15)), 8.0);
      float crest = wideSheen * 0.5 + crispSpecular * 0.9;

      vec3 c0_shadow = vec3(0.012, 0.008, 0.005);
      vec3 c0_wave1  = vec3(0.115, 0.062, 0.028);
      vec3 c0_wave2  = vec3(0.062, 0.032, 0.014);
      vec3 c0_crest  = vec3(0.46, 0.30, 0.16);

      vec3 c1_shadow = vec3(0.015, 0.010, 0.007);
      vec3 c1_wave1  = vec3(0.095, 0.058, 0.034);
      vec3 c1_wave2  = vec3(0.052, 0.030, 0.018);
      vec3 c1_crest  = vec3(0.36, 0.24, 0.14);

      float t = smoothstep(0.0, 1.0, scroll);
      vec3 colShadow = mix(c0_shadow, c1_shadow, t);
      vec3 colWave1  = mix(c0_wave1, c1_wave1, t);
      vec3 colWave2  = mix(c0_wave2, c1_wave2, t);
      vec3 colCrest  = mix(c0_crest, c1_crest, t);

      vec3 color = colShadow;
      color = mix(color, colWave2, smoothstep(-0.6, 0.2, waveField));
      color = mix(color, colWave1, smoothstep(0.0, 0.8, waveField));
      color += colCrest * crest * 1.4;
      color += vec3(0.42, 0.28, 0.16) * rippleCaustic;

      float vignette = 1.0 - dot(uv, uv) * 0.12;
      color *= vignette;

      gl_FragColor = vec4(color, 1.0);
    }
  `;

  bgMaterial = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: shaderUniforms,
    depthWrite: false,
    depthTest: false
  });

  const bgGeometry = new THREE.PlaneGeometry(30, 30);
  const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial);
  bgMesh.position.set(0.0, 0.0, -8.0);
  bgMesh.renderOrder = -10;
  camera.add(bgMesh);
}

function onWindowResize() {
  sizes.width = window.innerWidth;
  sizes.height = window.innerHeight;
  resizeFxCanvas();
  if (camera && renderer) {
    camera.aspect = sizes.width / sizes.height;
    camera.updateProjectionMatrix();
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  }
  if (shaderUniforms) {
    shaderUniforms.uResolution.value.set(sizes.width, sizes.height);
  }
}

function splitTitlesIntoChars() {
  const titles = document.querySelectorAll('.slide-title');
  titles.forEach((title) => {
    const html = title.innerHTML;
    let newHTML = '';
    let delayCounter = 0;
    const tokens = html.split(/(<br\s*\/?>|<em>|<\/em>)/i);
    tokens.forEach((part) => {
      if (/^<br/i.test(part) || /^<\/?em>$/i.test(part)) {
        newHTML += part;
      } else {
        for (let i = 0; i < part.length; i++) {
          if (part[i] === ' ') {
            newHTML += ' ';
          } else {
            newHTML += `<span class="char" style="transition-delay: ${delayCounter * 0.032}s">${part[i]}</span>`;
            delayCounter++;
          }
        }
      }
    });
    title.innerHTML = newHTML;
  });
}

function updateGridDots(scroll) {
  const dots = document.querySelectorAll('.grid-dot');
  dots.forEach((dot, i) => {
    const startY = ((i * 17) % 80) + 10;
    let speed = 90 + ((i * 55) % 180);
    if (i % 2 === 0) speed = -speed;
    let y = startY + scroll * speed;
    y = ((y % 100) + 100) % 100;
    dot.style.transform = `translate3d(-50%, ${y.toFixed(2)}vh, 0)`;
  });
}

function updateSlides(scroll) {
  const slide1 = document.getElementById('slide-1');
  const slide2 = document.getElementById('slide-2');
  const slide3 = document.getElementById('slide-3');
  const slide4 = document.getElementById('slide-4');

  for (let i = 1; i <= 4; i++) {
    const fill = document.getElementById(`dash-fill-${i}`);
    if (fill) {
      const start = (i - 1) * 0.25;
      const end = i * 0.25;
      let progress = (scroll - start) / (end - start);
      progress = Math.max(0, Math.min(1, progress));
      fill.style.height = `${progress * 100}%`;
    }
  }

  const inRange = (val, start, end) => val >= start && val <= end;

  if (slide1) slide1.classList.toggle('active', inRange(scroll, -0.1, 0.16));
  if (slide2) {
    const active2 = inRange(scroll, 0.24, 0.44);
    slide2.classList.toggle('active', active2);
    const slide2Img = document.getElementById('slide-2-img');
    if (slide2Img) slide2Img.classList.toggle('active', active2);
  }
  if (slide3) slide3.classList.toggle('active', inRange(scroll, 0.52, 0.72));
  if (slide4) slide4.classList.toggle('active', inRange(scroll, 0.80, 1.05));
}

function setupNavigation() {
  const navLinks = document.querySelectorAll('.nav-link');
  const targetScrolls = [0.0, 0.34, 0.62, 0.94];
  navLinks.forEach((link, index) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const targetY = maxScroll * (targetScrolls[index] || 0);
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    });
  });

  const heroTryBtn = document.getElementById('hero-try-btn');
  if (heroTryBtn) {
    heroTryBtn.addEventListener('click', () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: maxScroll * 0.94, behavior: 'smooth' });
    });
  }
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const deltaTime = clock
    ? Math.min(clock.getDelta(), 0.05)
    : Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  elapsedFallback += deltaTime;
  const elapsed = clock ? clock.getElapsedTime() : elapsedFallback;
  const inWorkspace = document.body.classList.contains('in-workspace');

  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const scrollTop =
    window.scrollY !== undefined
      ? window.scrollY
      : window.pageYOffset !== undefined
      ? window.pageYOffset
      : document.documentElement.scrollTop;
  const targetScroll = inWorkspace ? 0.85 : maxScroll > 0 ? scrollTop / maxScroll : 0;
  const rawPageScroll = maxScroll > 0 ? scrollTop / maxScroll : 0;

  currentScroll += (targetScroll - currentScroll) * 0.035;
  mouseX += (targetMouseX - mouseX) * 0.055;
  mouseY += (targetMouseY - mouseY) * 0.055;

  renderFluidStage(elapsed, deltaTime, rawPageScroll, inWorkspace);

  // Outer cursor GPU-composited spring + subtle velocity stretch
  outerCursorX += (cursorX - outerCursorX) * 0.22;
  outerCursorY += (cursorY - outerCursorY) * 0.22;
  const vx = cursorX - prevCursorX;
  const vy = cursorY - prevCursorY;
  prevCursorX = cursorX;
  prevCursorY = cursorY;

  const cursorOuter = document.querySelector('.cursor-outer');
  if (cursorOuter) {
    const speed = Math.min(Math.hypot(vx, vy), 28);
    const angle = Math.atan2(vy, vx) * (180 / Math.PI);
    const baseTx = `translate3d(${outerCursorX.toFixed(1)}px, ${outerCursorY.toFixed(1)}px, 0) translate(-50%, -50%)`;
    if (
      !cursorOuter.classList.contains('is-hover') &&
      !cursorOuter.classList.contains('is-code') &&
      speed > 1.2
    ) {
      const stretch = 1 + (speed / 28) * 0.3;
      const squash = 1 - (speed / 28) * 0.15;
      cursorOuter.style.transform = `${baseTx} rotate(${angle.toFixed(1)}deg) scale(${stretch.toFixed(2)}, ${squash.toFixed(2)})`;
    } else {
      cursorOuter.style.transform = baseTx;
    }
  }

  renderCursorFx(deltaTime);

  // Drag inertia for sculpture
  if (!isDragging) {
    dragYaw += dragVelX;
    dragPitch += dragVelY;
    dragVelX *= 0.94;
    dragVelY *= 0.94;
  }

  if (modelPivot) {
    modelPivot.visible = !inWorkspace;
    if (!inWorkspace) {
      modelPivot.position.y = -0.12 + Math.sin(elapsed * 0.9) * 0.055;
      modelPivot.rotation.y = mouseX * 0.28 + Math.sin(elapsed * 0.35) * 0.18 + dragYaw;
      modelPivot.rotation.x = Math.max(-0.8, Math.min(0.8, mouseY * 0.16 + dragPitch));
      if (outerRing1) outerRing1.rotation.z += deltaTime * 0.16;
      if (outerRing2) outerRing2.rotation.z -= deltaTime * 0.12;
      if (bronzeCoreMat && THREE) {
        const bronzeEmissive = new THREE.Color('#6b3f1c');
        const cremaEmissive = new THREE.Color('#9c6230');
        bronzeCoreMat.emissive.copy(bronzeEmissive).lerp(cremaEmissive, Math.min(1, currentScroll));
      }
    }
  }

  if (sparkParticles) {
    const positions = sparkParticles.geometry.attributes.position.array;
    const scrollVelocity = Math.abs(targetScroll - currentScroll);
    const speedMultiplier = (isProcessing ? 2.6 : 1.0) + scrollVelocity * 9.0;
    const turbulence = scrollVelocity * 0.8;

    for (let i = 0; i < sparkCount; i++) {
      const idx = i * 3;
      const data = sparkData[i];
      positions[idx] += data.speedX * deltaTime * speedMultiplier;
      positions[idx + 1] += data.speedY * deltaTime * speedMultiplier;
      positions[idx + 2] += data.speedZ * deltaTime * speedMultiplier;

      const currentSway = data.swayRadius * (1.0 + turbulence * 4.0);
      positions[idx] += Math.sin(elapsed * data.swaySpeed + data.phase) * currentSway * deltaTime;
      positions[idx + 2] += Math.cos(elapsed * data.swaySpeed + data.phase) * currentSway * deltaTime;

      if (
        positions[idx + 1] > 3.0 ||
        Math.abs(positions[idx]) > 3.5 ||
        Math.abs(positions[idx + 2]) > 3.5
      ) {
        positions[idx + 1] = -2.5;
        positions[idx] = (Math.random() - 0.5) * 3.0;
        positions[idx + 2] = (Math.random() - 0.5) * 3.0;
      }
    }
    sparkParticles.geometry.attributes.position.needsUpdate = true;
  }

  if (camera && THREE) {
    const phi = currentScroll * Math.PI * 2.0;
    const y = 0.35 + Math.sin(currentScroll * Math.PI) * 0.8;
    const radius = 4.2 - Math.sin(currentScroll * Math.PI) * 0.6;
    const x = radius * Math.sin(phi);
    const z = radius * Math.cos(phi);

    const transitionProgress = Math.min(1.0, currentScroll / 0.28);
    const easeFactor = (Math.cos(transitionProgress * Math.PI) + 1.0) * 0.5;
    const lookAtXOffset = -0.9 * easeFactor;
    const targetLookAt = new THREE.Vector3(lookAtXOffset, -0.15, 0);
    const targetPos = new THREE.Vector3(x, y, z);
    camera.position.lerp(targetPos, 0.035);
    camera.lookAt(targetLookAt);
  }

  lastShaderTime = elapsed * (isProcessing ? 2.2 : 1.0);
  if (shaderUniforms) {
    shaderUniforms.uTime.value = lastShaderTime;
    shaderUniforms.uMouse.value.set(mouseX, -mouseY);
    shaderUniforms.uScroll.value = currentScroll;
  }

  if (!inWorkspace) {
    updateSlides(currentScroll);
    updateGridDots(currentScroll);
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

window.addEventListener(
  'mousemove',
  (event) => {
    const dx = event.clientX - cursorX;
    const dy = event.clientY - cursorY;
    cursorX = event.clientX;
    cursorY = event.clientY;

    if (isDragging) {
      dragVelX = dx * 0.0055;
      dragVelY = dy * 0.004;
      dragYaw += dragVelX;
      dragPitch += dragVelY;
    }

    if (Math.hypot(dx, dy) > 4) {
      spawnCursorEmber(cursorX, cursorY, dx, dy);
    }

    const rippleDist = Math.hypot(cursorX - lastRippleCursorX, cursorY - lastRippleCursorY);
    const nowMs = performance.now();
    if (rippleDist > 30 && nowMs - lastRippleSpawnMs > 65) {
      spawnPondRipple(cursorX, cursorY, 0.65);
      lastRippleCursorX = cursorX;
      lastRippleCursorY = cursorY;
      lastRippleSpawnMs = nowMs;
    }

    const cursorInner = document.querySelector('.cursor-inner');
    const cursorOuter = document.querySelector('.cursor-outer');
    const cursorBadge = document.getElementById('cursor-badge');
    if (cursorInner) {
      cursorInner.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0) translate(-50%, -50%)`;
    }

    if (cursorOuter && event.target && event.target.closest) {
      const isInteractive = Boolean(
        event.target.closest('a, button:not(:disabled), select, .history-item, .lang-chip:not(:disabled), .code-tab, .cmd-item')
      );
      const isCode = Boolean(event.target.closest('[data-cursor="code"]'));
      const isText = Boolean(event.target.closest('input:not([type="hidden"]), textarea'));

      cursorOuter.classList.toggle('is-hover', isInteractive);
      cursorOuter.classList.toggle('is-code', !isInteractive && isCode);
      cursorOuter.classList.toggle('is-text', !isInteractive && !isCode && isText);

      if (cursorBadge) {
        cursorBadge.textContent = !isInteractive && isCode ? 'CODE' : '';
      }
    }

    updateSpotlights(event.clientX, event.clientY);
    targetMouseX = (event.clientX / window.innerWidth) * 2 - 1;
    targetMouseY = (event.clientY / window.innerHeight) * 2 - 1;
  },
  { passive: true }
);

window.addEventListener('mousedown', (event) => {
  spawnClickRipple(event.clientX, event.clientY);
  spawnPondRipple(event.clientX, event.clientY, 1.45);
  const cursorOuter = document.querySelector('.cursor-outer');
  if (cursorOuter) cursorOuter.classList.add('is-down');

  const inWorkspace = document.body.classList.contains('in-workspace');
  if (
    !inWorkspace &&
    event.target &&
    !event.target.closest('button, a, input, textarea, select, .home-analyzer-card, .modal-backdrop')
  ) {
    isDragging = true;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
  }
});

window.addEventListener('mouseup', () => {
  isDragging = false;
  const cursorOuter = document.querySelector('.cursor-outer');
  if (cursorOuter) cursorOuter.classList.remove('is-down');
});

window.addEventListener('resize', onWindowResize);

window.WowCody3D = {
  setProcessing(flag) {
    isProcessing = Boolean(flag);
  },
  refreshTilt() {
    bindMagneticElements();
  }
};

async function boot() {
  resizeFxCanvas();
  splitTitlesIntoChars();
  setupNavigation();
  bindMagneticElements();

  requestAnimationFrame(() => {
    animate();
  });

  try {
    THREE = await import('three');
    clock = new THREE.Clock();
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#000000');
    scene.fog = new THREE.FogExp2('#000000', 0.01);

    camera = new THREE.PerspectiveCamera(50, sizes.width / sizes.height, 0.1, 100);
    camera.position.set(0, 0.2, 3.0);
    scene.add(camera);

    createBackgroundShader();

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 2.2;

    const ambientLight = new THREE.AmbientLight('#ffffff', 0.1);
    scene.add(ambientLight);

    const keyLight = new THREE.SpotLight('#ffffff', 18.0);
    keyLight.position.set(4, 6, 3);
    keyLight.angle = Math.PI / 4;
    keyLight.penumbra = 0.9;
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 15;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#e3f2ff', 10.0);
    rimLight.position.set(-5, 3, -4);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#fff3e6', 0.8);
    fillLight.position.set(-2, -4, 2);
    scene.add(fillLight);

    createSparks();
    createBronzeSculpture();
    onWindowResize();
  } catch (err) {
    console.warn('[WowCody WebGL Fallback]', err.message);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
