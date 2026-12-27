import * as THREE from 'three';
import './style.css';
import { createSkyAndEnvironment } from './renderer/skyAndClouds.js';
import { createPlanarReflection } from './renderer/planarReflection.js';
import { createPostProcessor } from './renderer/postProcessing.js';
import { createProceduralTextures } from './textures/proceduralTextures.js';
import { createRoadAndDrainage } from './world/roadAndDrainage.js';
import { createHousesAndFences } from './world/houses.js';
import { createUtilities } from './world/utilities.js';
import { createPropsAndFoliage } from './world/propsAndFoliage.js';
import { createDistantCar } from './world/car.js';
import { batchStaticGroup } from './world/optimizeStaticGroup.js';
import { createFirstPersonController } from './controls/firstPersonController.js';
import { createHud } from './controls/hud.js';

/**
 * Quality tiers tuned so BOTH mobile phones AND laptops (including integrated GPUs)
 * hit smooth 60 FPS without HalfFloat MSAA bottlenecks or blurry downscaling:
 * - Balanced & Fast use crisp edge-directed FXAA (msaaSamples: 0) to eliminate ANGLE/D3D11
 *   HalfFloat MSAA resolve overhead that commonly locks laptops to 30 FPS VSync.
 * - Mobile high-PPI small viewports get higher DPR (up to 1.5) while large desktop screens
 *   cap pixel budget cleanly in Balanced/Fast so both stay sharp and fast.
 */
const QUALITY_PRESETS = {
  fast: {
    label: 'Fast',
    maxDprDesktop: 1.0,
    maxDprMobile: 1.25,
    maxPixels: 1050000, // ~1366x768 max internal pixels on huge monitors (1:1 on 720p/mobile)
    msaaSamples: 0,
    reflectionEnabled: true,
    reflectionScale: 0.25,
    reflectionMaxDim: 400,
    reflectionInterval: 1,
    bloomLevelsActive: 1,
  },
  balanced: {
    label: 'Balanced',
    maxDprDesktop: 1.0,
    maxDprMobile: 1.5,
    maxPixels: 1380000, // ~1560x880 on 1080p, 1:1 on 1440x900/mobile — crisp & 60 FPS on laptop iGPUs!
    msaaSamples: 0, // Uses crisp edge-directed FXAA (avoids ~20 FPS HalfFloat MSAA penalty on Windows laptops)
    reflectionEnabled: true,
    reflectionScale: 0.34,
    reflectionMaxDim: 512,
    reflectionInterval: 1,
    bloomLevelsActive: 2,
  },
  high: {
    label: 'High',
    maxDprDesktop: 1.35,
    maxDprMobile: 1.75,
    maxPixels: 3686400, // Up to 2560x1440
    msaaSamples: 4,
    reflectionEnabled: true,
    reflectionScale: 0.46,
    reflectionMaxDim: 820,
    reflectionInterval: 1,
    bloomLevelsActive: 3,
  },
};

const QUALITY_ORDER = ['balanced', 'high', 'fast'];

function isMobileViewport(w, h) {
  const coarse =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(pointer: coarse)').matches;
  return coarse || Math.min(w, h) <= 768;
}

/**
 * Compute adaptive vertical FOV so portrait mobile screens don't feel zoomed-in
 * like a telephoto lens while desktop 16:9 stays at the signature 68-deg 24mm look.
 */
function computeAdaptiveFov(aspect) {
  if (aspect >= 1.0) return 68;
  // Smoothly widen vertical FOV as aspect drops toward tall phone portrait (~0.46)
  const portraitFactor = THREE.MathUtils.clamp((1.0 - aspect) / 0.55, 0, 1);
  return 68 + portraitFactor * 14; // 68 deg -> 82 deg max in tall portrait
}

function computeEffectivePixelRatio(w, h, q) {
  const nativeDpr = window.devicePixelRatio || 1;
  const maxDpr = isMobileViewport(w, h) ? q.maxDprMobile : q.maxDprDesktop;
  let pr = Math.min(nativeDpr, maxDpr);
  const rawPixels = w * pr * (h * pr);
  if (q.maxPixels && rawPixels > q.maxPixels) {
    pr *= Math.sqrt(q.maxPixels / rawPixels);
  }
  return Math.max(0.75, pr);
}

async function init() {
  const canvas = document.getElementById('scene-canvas');
  let controller = null;
  let applyQualityPreset = null;

  // Check URL query options (?preset=0..5, ?hud=0, ?freeze=1, ?quality=fast|balanced|high)
  const params = new URLSearchParams(window.location.search);
  const initialPreset = params.has('preset') ? parseInt(params.get('preset'), 10) : 0;
  const freezeMode = params.get('freeze') === '1';
  const requestedQuality = (params.get('quality') || 'balanced').toLowerCase();
  let currentQualityKey = QUALITY_PRESETS[requestedQuality] ? requestedQuality : 'balanced';

  const hud = createHud({
    onSelectPreset: (idx) => {
      if (controller) controller.setPreset(idx);
    },
    onToggleAutoWalk: () => (controller ? controller.toggleAutoWalk() : false),
    onCycleQuality: () => {
      const idx = QUALITY_ORDER.indexOf(currentQualityKey);
      const nextKey = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
      if (applyQualityPreset) applyQualityPreset(nextKey);
    },
    onVirtualMove: (x, y, brisk) => {
      if (controller) controller.setVirtualMove(x, y, brisk);
    },
  });

  if (params.get('hud') === '0') {
    hud.setVisible(false);
  }

  hud.setLoading(15, 'Initializing WebGL2 HDR renderer...');

  const initialQ = QUALITY_PRESETS[currentQualityKey];
  const initW = Math.max(320, window.innerWidth || 1280);
  const initH = Math.max(240, window.innerHeight || 720);
  const initPr = computeEffectivePixelRatio(initW, initH, initialQ);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false, // AA handled in HDR post-processing (FXAA or MSAA on High)
    powerPreference: 'high-performance',
    preserveDrawingBuffer: freezeMode,
  });
  renderer.setPixelRatio(initPr);
  renderer.setSize(initW, initH);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // Handled in custom HDR post-processing
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161b2e);

  // Wide-angle bodycam lens (adaptive FOV for mobile portrait; near=0.15 doubles depth precision)
  const initAspect = initW / initH;
  const camera = new THREE.PerspectiveCamera(
    computeAdaptiveFov(initAspect),
    initAspect,
    0.15,
    520
  );

  hud.setLoading(30, 'Synthesizing high-resolution weathered PBR textures...');
  await new Promise((r) => requestAnimationFrame(r));
  const textures = createProceduralTextures(renderer);

  hud.setLoading(50, 'Baking HDR twilight sky, 3D cumulus clouds & IBL...');
  await new Promise((r) => requestAnimationFrame(r));
  const skyEnv = createSkyAndEnvironment(renderer, scene);

  const planarReflection = createPlanarReflection(renderer, {
    clipBias: 0.004,
    planeY: 0.015,
    scale: initialQ.reflectionScale,
    maxDim: initialQ.reflectionMaxDim,
    enabled: initialQ.reflectionEnabled,
    updateInterval: initialQ.reflectionInterval,
  });

  hud.setLoading(68, 'Constructing wet asphalt road, U-gutters & Japanese houses...');
  await new Promise((r) => requestAnimationFrame(r));
  const roadSystem = createRoadAndDrainage(textures, planarReflection);
  scene.add(roadSystem.group);

  const housesSystem = createHousesAndFences(textures);
  batchStaticGroup(housesSystem.group, { chunkSize: 26 });
  scene.add(housesSystem.group);

  hud.setLoading(84, 'Stringing power lines, streetlamps, trees & distant car...');
  await new Promise((r) => requestAnimationFrame(r));
  const utilitiesSystem = createUtilities(textures, housesSystem.houseDropAnchors);
  batchStaticGroup(utilitiesSystem.group, { chunkSize: 28 });
  scene.add(utilitiesSystem.group);

  const propsSystem = createPropsAndFoliage(textures, housesSystem.propZones);
  batchStaticGroup(propsSystem.group, { chunkSize: 26 });
  scene.add(propsSystem.group);

  const carSystem = createDistantCar(textures);
  scene.add(carSystem.group);

  hud.setLoading(95, 'Compiling HDR Auto-Exposure & Bodycam post-processing...');
  await new Promise((r) => requestAnimationFrame(r));

  const postProcessor = createPostProcessor(
    renderer,
    initW * initPr,
    initH * initPr,
    initialQ.msaaSamples
  );
  postProcessor.setConfig({ bloomLevelsActive: initialQ.bloomLevelsActive });

  let isPaused = false;
  let freezeFramesLeft = freezeMode ? 20 : -1;

  controller = createFirstPersonController(camera, canvas, {
    onPresetChange: (idx) => {
      hud.setActivePreset(idx);
      if (isPaused) {
        isPaused = false;
        freezeFramesLeft = freezeMode ? 14 : -1;
        requestAnimationFrame(animate);
      }
    },
    onAutoWalkChange: (active) => {
      hud.setAutoWalkActive(active);
    },
    onToggleHud: () => hud.toggleVisible(),
    onCycleQuality: () => {
      const idx = QUALITY_ORDER.indexOf(currentQualityKey);
      const nextKey = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
      if (applyQualityPreset) applyQualityPreset(nextKey);
    },
  });

  if (!Number.isNaN(initialPreset)) {
    controller.setPreset(initialPreset);
  }

  function onResize() {
    const q = QUALITY_PRESETS[currentQualityKey];
    const w = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 1280);
    const h = Math.max(240, window.innerHeight || document.documentElement.clientHeight || 720);
    const pr = computeEffectivePixelRatio(w, h, q);
    const aspect = w / h;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    camera.aspect = aspect;
    camera.fov = computeAdaptiveFov(aspect);
    camera.updateProjectionMatrix();
    planarReflection.setSize(w * pr, h * pr);
    postProcessor.setSize(w * pr, h * pr);
    if (isPaused) {
      isPaused = false;
      freezeFramesLeft = 4;
      requestAnimationFrame(animate);
    }
  }

  applyQualityPreset = (key) => {
    if (!QUALITY_PRESETS[key]) return;
    currentQualityKey = key;
    const q = QUALITY_PRESETS[key];
    hud.setQualityLabel(q.label);
    planarReflection.configure({
      enabled: q.reflectionEnabled,
      scale: q.reflectionScale,
      maxDim: q.reflectionMaxDim,
      updateInterval: q.reflectionInterval,
    });
    postProcessor.setSamples(q.msaaSamples);
    postProcessor.setConfig({ bloomLevelsActive: q.bloomLevelsActive });
    onResize();
  };

  hud.setQualityLabel(initialQ.label);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP') {
      isPaused = !isPaused;
      freezeFramesLeft = -1;
      if (!isPaused) {
        lastTime = performance.now();
        requestAnimationFrame(animate);
      }
    } else if (isPaused && (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD')) {
      isPaused = false;
      freezeFramesLeft = -1;
      lastTime = performance.now();
      requestAnimationFrame(animate);
    }
  });

  // Expose lightweight runtime inspection handle
  window.__roji = {
    setPreset: (idx) => controller.setPreset(idx),
    setPose: (s, offset, y, yawOffset, pitch) =>
      controller.setCustomPose(s, offset, y, yawOffset, pitch),
    setHud: (v) => hud.setVisible(v),
    toggleAutoWalk: () => controller.toggleAutoWalk(),
    setQuality: (q) => applyQualityPreset(q),
    getQuality: () => currentQualityKey,
    getExposure: () => postProcessor.getExposure(),
    getStats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      quality: currentQualityKey,
      pixelRatio: renderer.getPixelRatio(),
      renderSize: [
        Math.round(renderer.domElement.width),
        Math.round(renderer.domElement.height),
      ],
    }),
    scene,
    camera,
    renderer,
    postProcessor,
    skyEnv,
    roadSystem,
    housesSystem,
    utilitiesSystem,
    propsSystem,
    carSystem,
    controller,
    ready: true,
  };

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(onResize).observe(document.body);
  }
  onResize();

  hud.setLoading(100, 'Ready');
  hud.hideLoading();

  // Bake static sun shadow map once (houses, fences, utility poles are static) for huge FPS gain
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // Hide the entire road/gutter/underground group during planar reflection (all <= planeY)
  const hiddenDuringReflection = [roadSystem.group];
  let lastTime = performance.now();
  let elapsed = 0;

  function animate(now) {
    if (isPaused) return;

    const dt = freezeMode ? 0.05 : Math.min((now - lastTime) * 0.001, 0.08);
    lastTime = now;
    elapsed += dt;

    controller.update(dt);

    // Keep sky dome centered on camera so horizon never parallax-shifts
    if (skyEnv.skyMesh) {
      skyEnv.skyMesh.position.copy(camera.position);
    }

    if (skyEnv.update) skyEnv.update(elapsed);
    if (roadSystem.update) roadSystem.update(elapsed);
    if (utilitiesSystem.update) utilitiesSystem.update(elapsed);
    if (propsSystem.update) propsSystem.update(elapsed);
    if (carSystem.update) carSystem.update(elapsed);

    // Update real-time HDR planar reflection of the alley onto the wet road
    planarReflection.update(scene, camera, hiddenDuringReflection);

    // Render full HDR scene with Auto-Exposure, Bloom, AgX/ACES, Lens Distortion & Grain
    postProcessor.render(scene, camera, dt);

    hud.update(dt, postProcessor.getExposure());

    if (freezeFramesLeft > 0) {
      freezeFramesLeft--;
      if (freezeFramesLeft === 0) {
        isPaused = true;
        document.documentElement.dataset.frozen = '1';
        return;
      }
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to initialize Roji scene:', err);
  const status = document.getElementById('loader-status');
  if (status) {
    status.textContent = `Error: ${err.message}`;
    status.style.color = '#ff7b72';
  }
});
