import * as THREE from 'three';
import './style.css';
import { createSkyAndEnvironment, TIME_OF_DAY_PRESETS } from './renderer/skyAndClouds.js';
import { createPlanarReflection } from './renderer/planarReflection.js';
import { createPostProcessor } from './renderer/postProcessing.js';
import { createLightPool } from './renderer/lightPool.js';
import { createAtmosphereParticles } from './renderer/atmosphereParticles.js';
import { createAtmosphereAccents } from './renderer/atmosphereAccents.js';
import { createProceduralTextures } from './textures/proceduralTextures.js';
import { createRoadAndDrainage } from './world/roadAndDrainage.js';
import { createHousesAndFences } from './world/houses.js';
import { createUtilities } from './world/utilities.js';
import { createPropsAndFoliage } from './world/propsAndFoliage.js';
import { createTownDistrict } from './world/townDistrict.js';
import { createLivingWorld } from './world/livingWorld.js';
import { createDistantCar } from './world/car.js';
import { createRoadDetails } from './world/details/roadDetails.js';
import { createTownFloraDetails } from './world/details/floraCraft.js';
import { createCanalDetails } from './world/details/canalCraft.js';
import { createShrineDetails } from './world/details/shrineCraft.js';
import { createShopfrontDetails } from './world/details/shopfrontCraft.js';
import { createStreetProps } from './world/details/streetProps.js';
import { createFacadeAccents } from './world/details/facadeAccents.js';
import { createSkylineDetails } from './world/details/skylineDetail.js';
import { batchStaticGroup } from './world/optimizeStaticGroup.js';
import { createRng } from './roadPath.js';
import { createFirstPersonController } from './controls/firstPersonController.js';
import { createHud } from './controls/hud.js';
import { createMusicPlayer } from './audio/musicPlayer.js';
import { EAST_AVE_X, getDistrictName } from './townMap.js';

const QUALITY_PRESETS = {
  fast: {
    label: 'Fast',
    maxDprDesktop: 1.0,
    maxDprMobile: 1.25,
    maxPixels: 980000,
    msaaSamples: 0,
    reflectionEnabled: true,
    reflectionScale: 0.24,
    reflectionMaxDim: 384,
    reflectionInterval: 3,
    bloomLevelsActive: 1,
  },
  balanced: {
    label: 'Balanced',
    maxDprDesktop: 1.0,
    maxDprMobile: 1.5,
    maxPixels: 1280000,
    msaaSamples: 0,
    reflectionEnabled: true,
    reflectionScale: 0.28,
    reflectionMaxDim: 448,
    reflectionInterval: 2,
    bloomLevelsActive: 2,
  },
  high: {
    label: 'High',
    maxDprDesktop: 1.35,
    maxDprMobile: 1.75,
    maxPixels: 3686400,
    msaaSamples: 4,
    reflectionEnabled: true,
    reflectionScale: 0.46,
    reflectionMaxDim: 820,
    reflectionInterval: 1,
    bloomLevelsActive: 3,
  },
};

const QUALITY_ORDER = ['balanced', 'high', 'fast'];
const TIME_ORDER = ['pagi', 'siang', 'senja', 'malam'];

function isMobileViewport(w, h) {
  const coarse =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(pointer: coarse)').matches;
  return coarse || Math.min(w, h) <= 768;
}

function computeAdaptiveFov(aspect) {
  if (aspect >= 1.0) return 68;
  const portraitFactor = THREE.MathUtils.clamp((1.0 - aspect) / 0.55, 0, 1);
  return 68 + portraitFactor * 14;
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
  let applyTimeOfDay = null;
  let musicPlayer = null;

  // Check URL query options (?preset=0..5, ?hud=0, ?freeze=1, ?quality=fast|balanced|high, ?time=pagi|siang|senja|malam)
  const params = new URLSearchParams(window.location.search);
  const initialPreset = params.has('preset') ? parseInt(params.get('preset'), 10) : 0;
  const freezeMode = params.get('freeze') === '1';
  const requestedQuality = (params.get('quality') || 'balanced').toLowerCase();
  let currentQualityKey = QUALITY_PRESETS[requestedQuality] ? requestedQuality : 'balanced';
  const requestedTime = (params.get('time') || 'senja').toLowerCase();
  let currentTimeKey = TIME_OF_DAY_PRESETS[requestedTime] ? requestedTime : 'senja';
  let currentNightFactor = TIME_OF_DAY_PRESETS[currentTimeKey].nightFactor;

  const hud = createHud({
    onSelectPreset: (idx) => {
      if (controller) controller.setPreset(idx);
    },
    onSelectTime: (key) => {
      if (applyTimeOfDay) applyTimeOfDay(key);
    },
    onToggleMusic: () => {
      if (musicPlayer) musicPlayer.toggle();
    },
    onToggleRain: () => {
      if (musicPlayer) musicPlayer.toggleRain();
    },
    onNextTrack: () => {
      if (musicPlayer) musicPlayer.nextTrack(true);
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

  musicPlayer = createMusicPlayer((st) => hud.setMusicState(st));

  if (params.get('hud') === '0') {
    hud.setVisible(false);
  }

  hud.setLoading(12, 'Initializing WebGL2 HDR renderer...');

  const initialQ = QUALITY_PRESETS[currentQualityKey];
  const initW = Math.max(320, window.innerWidth || 1280);
  const initH = Math.max(240, window.innerHeight || 720);
  const initPr = computeEffectivePixelRatio(initW, initH, initialQ);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: freezeMode,
  });
  renderer.setPixelRatio(initPr);
  renderer.setSize(initW, initH);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161b2e);

  const initAspect = initW / initH;
  const camera = new THREE.PerspectiveCamera(
    computeAdaptiveFov(initAspect),
    initAspect,
    0.15,
    520
  );

  hud.setLoading(26, 'Synthesizing weathered Japanese PBR textures...');
  await new Promise((r) => requestAnimationFrame(r));
  const textures = createProceduralTextures(renderer);

  hud.setLoading(44, 'Baking HDR sky, 3D cumulus clouds & IBL...');
  await new Promise((r) => requestAnimationFrame(r));
  const skyEnv = createSkyAndEnvironment(renderer, scene, currentTimeKey);

  // Dynamic GPU-friendly LightPool: 8 active PointLights smoothly covering nearby lamps, shops & moving cars!
  const lightPool = createLightPool(scene, 8);

  const planarReflection = createPlanarReflection(renderer, {
    clipBias: 0.004,
    planeY: 0.015,
    scale: initialQ.reflectionScale,
    maxDim: initialQ.reflectionMaxDim,
    enabled: initialQ.reflectionEnabled,
    updateInterval: initialQ.reflectionInterval,
  });

  hud.setLoading(60, 'Constructing rain alley, U-gutters & wooden houses...');
  await new Promise((r) => requestAnimationFrame(r));
  const roadSystem = createRoadAndDrainage(textures, planarReflection);
  scene.add(roadSystem.group);

  const housesSystem = createHousesAndFences(textures, lightPool);

  hud.setLoading(76, 'Expanding Shotengai shops, canal bridge, Torii shrine & skyline...');
  await new Promise((r) => requestAnimationFrame(r));
  const townSystem = createTownDistrict(textures, roadSystem.roadMaterial, lightPool);
  // Preserve wet road shader planes (which use custom aRoadCoord attribute) while batching all 70+ crosswalk/dash/manhole decals!
  townSystem.roadGroup.traverse((child) => {
    if (child.isMesh && child.material === roadSystem.roadMaterial) {
      child.userData.noMerge = true;
    }
  });
  batchStaticGroup(townSystem.roadGroup, { chunkSize: 0, disposeSourceGeometries: true });
  scene.add(townSystem.roadGroup);

  const utilitiesSystem = createUtilities(textures, housesSystem.houseDropAnchors, lightPool);

  // Unified primary architectural group (reflected in puddles, globally merged with vertex-color solid-material collapse!)
  const reflectionStaticRoot = new THREE.Group();
  reflectionStaticRoot.name = 'reflectionStaticRoot';
  reflectionStaticRoot.add(housesSystem.group);
  reflectionStaticRoot.add(townSystem.staticGroup);
  reflectionStaticRoot.add(utilitiesSystem.group);
  batchStaticGroup(reflectionStaticRoot, { chunkSize: 0, disposeSourceGeometries: true });
  scene.add(reflectionStaticRoot);

  const propsSystem = createPropsAndFoliage(textures, housesSystem.propZones);

  // 15-Specialist Modular Urban, Flora, Canal, Shrine, Shopfront, Facade & Skyline Detail Overhaul
  hud.setLoading(86, 'Crafting Japanese road markings, flora, shrine, shopfronts & skyline...');
  await new Promise((r) => requestAnimationFrame(r));

  const roadDetails = createRoadDetails(textures, createRng(5419));
  scene.add(roadDetails.roadGroup);

  const floraDetails = createTownFloraDetails(textures, createRng(6123));
  const canalDetails = createCanalDetails(textures, createRng(6451));
  scene.add(canalDetails.group);

  const shrineDetails = createShrineDetails(textures, createRng(6789), lightPool);
  const shopfrontDetails = createShopfrontDetails(textures, createRng(7103), lightPool);
  const streetPropsDetails = createStreetProps(textures, createRng(5821), lightPool);
  const facadeAccents = createFacadeAccents(textures, createRng(7421));

  // Unified secondary static detail group (hidden from planar reflections, globally merged with vertex-color solid-material collapse!)
  const detailStaticRoot = new THREE.Group();
  detailStaticRoot.name = 'detailStaticRoot';
  detailStaticRoot.add(propsSystem.group);
  detailStaticRoot.add(roadDetails.staticGroup);
  detailStaticRoot.add(floraDetails.group);
  detailStaticRoot.add(shrineDetails.group);
  detailStaticRoot.add(shopfrontDetails.group);
  detailStaticRoot.add(streetPropsDetails.group);
  detailStaticRoot.add(facadeAccents.group);
  batchStaticGroup(detailStaticRoot, { chunkSize: 0, disposeSourceGeometries: true });
  scene.add(detailStaticRoot);

  const skylineDetails = createSkylineDetails(textures, createRng(7907));
  scene.add(skylineDetails.group);

  // Main alley car + East Avenue parked town car (parked wheels merged too -> ~9 DC each!)
  const carSystem = createDistantCar(textures, { lightPool });
  carSystem.group.traverse((o) => {
    if (o.isGroup) o.userData.noMerge = false;
  });
  batchStaticGroup(carSystem.group, { chunkSize: 0, disposeSourceGeometries: true });
  scene.add(carSystem.group);

  const eastCar = createDistantCar(textures, {
    name: 'eastAvenueCar',
    position: new THREE.Vector3(EAST_AVE_X + 1.6, 0.02, -38.5),
    yaw: 0.0,
    paintColor: 0x3b4856,
    lightPool,
  });
  eastCar.group.traverse((o) => {
    if (o.isGroup) o.userData.noMerge = false;
  });
  batchStaticGroup(eastCar.group, { chunkSize: 0, disposeSourceGeometries: true });
  scene.add(eastCar.group);

  // Lightweight living town: organic sculpted men/women walkers, cruising cars, koi, crows, cats, flags & steam!
  const livingWorld = createLivingWorld(textures, lightPool);
  scene.add(livingWorld.group);

  // Lightweight GPU atmospheric particles + Fresnel volumetric lamp cones, wet light pools, canal mist & sun shafts!
  const particles = createAtmosphereParticles(scene);
  const atmosphereAccents = createAtmosphereAccents(textures);
  scene.add(atmosphereAccents.group);

  hud.setLoading(94, 'Compiling HDR Auto-Exposure & Bodycam post-processing...');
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

  applyTimeOfDay = (key) => {
    const preset = skyEnv.setTimeOfDay(key);
    currentTimeKey = preset.key;
    currentNightFactor = preset.nightFactor;

    housesSystem.setNightFactor(currentNightFactor);
    utilitiesSystem.setNightFactor(currentNightFactor);
    townSystem.setNightFactor(currentNightFactor, preset.key);
    canalDetails.setNightFactor(currentNightFactor, preset.key);
    shrineDetails.setNightFactor(currentNightFactor);
    shopfrontDetails.setNightFactor(currentNightFactor);
    streetPropsDetails.setNightFactor(currentNightFactor);
    skylineDetails.setNightFactor(currentNightFactor);
    carSystem.setNightFactor(currentNightFactor);
    eastCar.setNightFactor(currentNightFactor);
    livingWorld.setTimeOfDay(preset.key, currentNightFactor);
    particles.setTimeOfDay(preset.key);
    atmosphereAccents.setTimeOfDay(preset.key);
    if (musicPlayer) musicPlayer.setTimeOfDay(preset.key);

    postProcessor.setConfig({
      keyValue: preset.post.keyValue,
      minExposure: preset.post.minExposure,
      maxExposure: preset.post.maxExposure,
      bloomThreshold: preset.post.bloomThreshold,
      bloomStrength: preset.post.bloomStrength,
      grainIntensity: preset.post.grainIntensity,
      shadowTint: preset.post.shadowTint,
      highlightTint: preset.post.highlightTint,
      resetExposure: true,
    });

    // Force planar reflection refresh immediately on scene switch
    planarReflection.configure({ enabled: QUALITY_PRESETS[currentQualityKey].reflectionEnabled });
    hud.setActiveTime(preset.key, preset.clockStartSeconds, preset.isoLabel);
  };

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
    onCycleTime: () => {
      const idx = TIME_ORDER.indexOf(currentTimeKey);
      const nextKey = TIME_ORDER[(idx + 1) % TIME_ORDER.length];
      applyTimeOfDay(nextKey);
    },
    onToggleMusic: () => {
      if (musicPlayer) musicPlayer.toggle();
    },
    onToggleRain: () => {
      if (musicPlayer) musicPlayer.toggleRain();
    },
    onNextTrack: () => {
      if (musicPlayer) musicPlayer.nextTrack(true);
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
  applyTimeOfDay(currentTimeKey);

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

  window.__roji = {
    setPreset: (idx) => controller.setPreset(idx),
    setPose: (s, offset, y, yawOffset, pitch) =>
      controller.setCustomPose(s, offset, y, yawOffset, pitch),
    setTime: (t) => applyTimeOfDay(t),
    getTime: () => currentTimeKey,
    toggleMusic: () => musicPlayer.toggle(),
    nextTrack: () => musicPlayer.nextTrack(true),
    setHud: (v) => hud.setVisible(v),
    toggleAutoWalk: () => controller.toggleAutoWalk(),
    setQuality: (q) => applyQualityPreset(q),
    getQuality: () => currentQualityKey,
    getExposure: () => postProcessor.getExposure(),
    getStats: () => {
      const mainStats = postProcessor.getStats();
      const reflStats = planarReflection.getStats();
      return {
        calls: mainStats.calls + reflStats.calls,
        sceneCalls: mainStats.calls,
        reflectionCalls: reflStats.calls,
        triangles: mainStats.triangles + reflStats.triangles,
        sceneTriangles: mainStats.triangles,
        reflectionTriangles: reflStats.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        quality: currentQualityKey,
        timeOfDay: currentTimeKey,
        pooledLights: lightPool.anchors.length,
        pixelRatio: renderer.getPixelRatio(),
        renderSize: [
          Math.round(renderer.domElement.width),
          Math.round(renderer.domElement.height),
        ],
      };
    },
    scene,
    camera,
    renderer,
    postProcessor,
    skyEnv,
    lightPool,
    roadSystem,
    housesSystem,
    townSystem,
    utilitiesSystem,
    propsSystem,
    roadDetails,
    floraDetails,
    canalDetails,
    shrineDetails,
    shopfrontDetails,
    streetPropsDetails,
    facadeAccents,
    skylineDetails,
    atmosphereAccents,
    carSystem,
    livingWorld,
    controller,
    musicPlayer,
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

  // Bake static sun shadow map once (re-baked automatically on Pagi/Siang/Senja/Malam switch!)
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // Hide road/gutter planes, decals, fine micro-props, livingWorld walkers/fauna, particles & additive accents during low-res planar reflection pass
  // (Big architectural silhouettes: sky, clouds, houses, town buildings, lamps, utility poles, skyline, train & parked cars reflect cleanly at high FPS!)
  const hiddenDuringReflection = [
    roadSystem.group,
    townSystem.roadGroup,
    roadDetails.roadGroup,
    detailStaticRoot,
    canalDetails.group,
    livingWorld.group,
    particles.group,
    atmosphereAccents.group,
  ];
  let lastTime = performance.now();
  let elapsed = 0;

  function animate(now) {
    if (isPaused) return;

    const dt = freezeMode ? 0.05 : Math.min((now - lastTime) * 0.001, 0.08);
    lastTime = now;
    elapsed += dt;

    controller.update(dt);

    // Dynamically assign the 8 GPU PointLights to the 8 nearest town lamps/lanterns!
    lightPool.update(camera.position, currentNightFactor);

    if (skyEnv.skyMesh) {
      skyEnv.skyMesh.position.copy(camera.position);
    }

    if (skyEnv.update) skyEnv.update(elapsed);
    if (roadSystem.update) roadSystem.update(elapsed);
    if (townSystem.update) townSystem.update(elapsed);
    if (utilitiesSystem.update) utilitiesSystem.update(elapsed);
    if (propsSystem.update) propsSystem.update(elapsed);
    if (canalDetails.update) canalDetails.update(elapsed);
    if (facadeAccents.update) facadeAccents.update(elapsed);
    if (skylineDetails.update) skylineDetails.update(elapsed);
    if (carSystem.update) carSystem.update(elapsed);
    livingWorld.update(elapsed, dt, camera.position);
    particles.update(elapsed, camera.position);
    atmosphereAccents.update(elapsed);

    planarReflection.update(scene, camera, hiddenDuringReflection);
    postProcessor.render(scene, camera, dt);

    const district =
      camera.position.y > 7.5
        ? 'Roji Skyline Overlook'
        : getDistrictName(camera.position.x, camera.position.z);
    hud.update(dt, postProcessor.getExposure(), district);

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
  console.error('Failed to initialize Roji Town:', err);
  const status = document.getElementById('loader-status');
  if (status) {
    status.textContent = `Error: ${err.message}`;
    status.style.color = '#ff7b72';
  }
});
