import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';
import { PacManRobot, GHOST_COLORS } from './robot/PacManRobot.js';
import { Stage } from './scene/Stage.js';
import { SoundFX } from './audio/SoundFX.js';

const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x11141b);
scene.fog = new THREE.FogExp2(0x11141b, 0.085);

const camera = new THREE.PerspectiveCamera(
  38,
  window.innerWidth / window.innerHeight,
  0.1,
  50
);
camera.position.set(0.18, 1.85, 3.35);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.65, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 2.0;
controls.maxDistance = 5.5;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = Math.PI * 0.485; // Stay above the screen floor
controls.minAzimuthAngle = -Math.PI * 0.42;
controls.maxAzimuthAngle = Math.PI * 0.42;
controls.update();

const soundFX = new SoundFX();
const stage = new Stage(scene);
const robot = new PacManRobot(soundFX);
scene.add(robot.root);

// Active Pac-Dots & eat burst particles
const dots = [];
const particles = [];

function spawnPacDot(worldPos) {
  const clampedX = THREE.MathUtils.clamp(worldPos.x, -1.6, 1.6);
  const clampedZ = THREE.MathUtils.clamp(worldPos.z, -0.75, 1.35);

  const isPowerPellet = Math.random() < 0.22;
  const radius = isPowerPellet ? 0.095 : 0.06;

  const dotGeo = new THREE.SphereGeometry(radius, 20, 20);
  const dotMat = new THREE.MeshStandardMaterial({
    color: 0xffd23f,
    emissive: 0xffaa00,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const mesh = new THREE.Mesh(dotGeo, dotMat);
  mesh.position.set(clampedX, 0.14, clampedZ);
  mesh.castShadow = true;
  scene.add(mesh);

  const dot = { mesh, baseY: 0.14, phase: Math.random() * Math.PI * 2 };
  dots.push(dot);

  robot.walkTo(new THREE.Vector3(clampedX, 0, clampedZ), () => {
    const idx = dots.indexOf(dot);
    if (idx !== -1) dots.splice(idx, 1);
    scene.remove(mesh);
    dotGeo.dispose();
    dotMat.dispose();
    spawnBurst(new THREE.Vector3(clampedX, 0.35, clampedZ));
  });
}

function spawnBurst(origin) {
  const count = 14;
  for (let i = 0; i < count; i++) {
    const geo = new THREE.SphereGeometry(0.025, 8, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xffd23f : 0x38d9ff,
      transparent: true,
      opacity: 1,
    });
    const p = new THREE.Mesh(geo, mat);
    p.position.copy(origin);
    scene.add(p);

    const angle = Math.random() * Math.PI * 2;
    const speed = 1.2 + Math.random() * 1.6;
    particles.push({
      mesh: p,
      vel: new THREE.Vector3(
        Math.cos(angle) * speed,
        1.4 + Math.random() * 1.8,
        Math.sin(angle) * speed
      ),
      life: 0.55,
      maxLife: 0.55,
    });
  }
}

// Raycasting for pointer tracking, petting robot, and dropping Pac-Dots
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const airPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.2);
const intersectPt = new THREE.Vector3();

let downPos = { x: 0, y: 0 };

canvas.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  if (raycaster.ray.intersectPlane(floorPlane, intersectPt)) {
    robot.setLookTarget(new THREE.Vector3(intersectPt.x, 0.55, intersectPt.z));
  } else if (raycaster.ray.intersectPlane(airPlane, intersectPt)) {
    robot.setLookTarget(intersectPt);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6) return; // Ignore orbit drags

  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  // Check if user tapped the robot
  const robotHits = raycaster.intersectObject(robot.root, true);
  if (robotHits.length > 0) {
    robot.pet();
    return;
  }

  // Otherwise spawn a Pac-Dot on the floor
  if (raycaster.ray.intersectPlane(floorPlane, intersectPt)) {
    spawnPacDot(intersectPt);
  }
});

// HUD Controls
const hud = document.getElementById('hud');
const btnShowUi = document.getElementById('btn-show-ui');
const btnHideUi = document.getElementById('btn-hide-ui');
const btnStage = document.getElementById('btn-stage');
const btnSound = document.getElementById('btn-sound');
const btnFullscreen = document.getElementById('btn-fullscreen');

function toggleUI() {
  const hidden = hud.classList.toggle('hidden');
  btnShowUi.classList.toggle('hidden', !hidden);
}

btnHideUi.addEventListener('click', toggleUI);
btnShowUi.addEventListener('click', toggleUI);

btnStage.addEventListener('click', () => {
  const next = stage.mode === 'folded' ? 'glass' : 'folded';
  stage.setMode(next);
  btnStage.textContent = next === 'folded' ? 'Stage: Folded' : 'Stage: Pure Glass';
});

btnSound.addEventListener('click', () => {
  soundFX.enabled = !soundFX.enabled;
  btnSound.textContent = soundFX.enabled ? 'Sound: On' : 'Sound: Off';
});

btnFullscreen.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

const colorOrder = ['red', 'orange', 'cyan', 'pink'];
let colorIdx = 0;

const btnColor = document.getElementById('btn-color');
const btnPacman = document.getElementById('btn-pacman');
const btnChomp = document.getElementById('btn-chomp');
const badgeDot = document.getElementById('badge-dot');
const badgeLabel = document.getElementById('badge-label');

function updateHUDIdentity() {
  if (robot.characterType === 'pacman') {
    badgeLabel.textContent = 'PAC-MAN';
    badgeDot.style.background = '#f5d716';
    badgeDot.style.boxShadow = '0 0 10px rgba(245, 215, 22, 0.55)';
    btnPacman.textContent = '返去鬼魂';
    btnChomp.textContent = 'Chomp Boost!';
  } else {
    const c = GHOST_COLORS[robot.ghostColorKey];
    badgeLabel.textContent = c.label;
    badgeDot.style.background = c.hex;
    badgeDot.style.boxShadow = `0 0 10px ${c.hex}`;
    btnColor.textContent = `顏色: ${c.name}`;
    btnPacman.textContent = '黃色食鬼獸';
    btnChomp.textContent = 'Wave Boost!';
  }
}

btnColor.addEventListener('click', () => {
  if (robot.characterType === 'ghost') {
    colorIdx = (colorIdx + 1) % colorOrder.length;
  }
  robot.setGhostColor(colorOrder[colorIdx]);
  updateHUDIdentity();
});

btnPacman.addEventListener('click', () => {
  const nextType = robot.characterType === 'pacman' ? 'ghost' : 'pacman';
  robot.setCharacterType(nextType);
  updateHUDIdentity();
});

btnChomp.addEventListener('click', () => robot.triggerWaveBoost());
document.getElementById('btn-jump').addEventListener('click', () => robot.triggerJump());
document.getElementById('btn-spin').addEventListener('click', () => robot.triggerSpin());
document.getElementById('btn-feed').addEventListener('click', () => {
  const rx = (Math.random() - 0.5) * 2.0;
  const rz = 0.25 + Math.random() * 0.85;
  spawnPacDot(new THREE.Vector3(rx, 0, rz));
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') toggleUI();
  if (e.key === 'f' || e.key === 'F') btnFullscreen.click();
  if (e.key === ' ') robot.triggerWaveBoost();
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  stage.resize(w, h);
});

// Animation Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const elapsed = clock.getElapsedTime();

  robot.update(dt, elapsed);

  // Float Pac-Dots
  for (const d of dots) {
    d.mesh.position.y = d.baseY + Math.sin(elapsed * 5 + d.phase) * 0.035;
    d.mesh.rotation.y += dt * 2.5;
  }

  // Update burst particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vel.y -= 6.5 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.material.opacity = p.life / p.maxLife;
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
