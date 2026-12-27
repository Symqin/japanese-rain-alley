import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  getRoadHeight,
  CAR_S,
} from '../roadPath.js';
import { buildSculptedVehicleGeometry } from './sculptedVehicles.js';

const HEADLIGHT_BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const HEADLIGHT_BEAM_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

void main() {
  float along = smoothstep(0.0, 0.85, vUv.y);
  float nearLampFade = smoothstep(1.0, 0.92, vUv.y);
  vec3 viewDir = normalize(vViewPos);
  float edgeSoft = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);
  float alpha = along * along * nearLampFade * edgeSoft * uOpacity;
  gl_FragColor = vec4(uColor * alpha * 1.4, alpha);
}
`;

/**
 * Create a sculpted Japanese compact hatchback/sedan idling on the wet street
 * with glowing HDR halogen headlights, volumetric light beams & grounded contact shadow.
 */
export function createDistantCar(textures = {}, options = {}) {
  const group = new THREE.Group();
  group.name = options.name || 'distantCar';

  if (options.position) {
    group.position.copy(options.position);
    group.rotation.y = options.yaw || 0;
  } else {
    const carOffset = 0.56;
    const frame = getRoadFrame(CAR_S);
    const roadY = getRoadHeight(carOffset);
    const carPos = roadToWorld(CAR_S, carOffset, roadY);
    const forwardToViewer = frame.tangent.clone().negate();
    const carYaw = Math.atan2(forwardToViewer.x, forwardToViewer.z);

    group.position.copy(carPos);
    group.rotation.y = carYaw;
  }

  const paintMat = new THREE.MeshStandardMaterial({
    color: options.paintColor ?? 0x5c6674,
    metalness: 0.82,
    roughness: 0.18,
    envMapIntensity: 1.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0a101a,
    metalness: 0.22,
    roughness: 0.06,
    envMapIntensity: 1.45,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.62,
    metalness: 0.22,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd8,
    roughness: 0.18,
    metalness: 0.90,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    roughness: 0.88,
    metalness: 0.04,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: new THREE.Color(0xffdc96),
    emissiveIntensity: 13.0,
    roughness: 0.14,
  });
  const amberAccentMat = new THREE.MeshStandardMaterial({
    color: 0xff9a22,
    emissive: new THREE.Color(0xff7d12),
    emissiveIntensity: 5.5,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x881414,
    emissive: new THREE.Color(0xff2218),
    emissiveIntensity: 6.0,
    roughness: 0.22,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xdce0da,
    emissive: new THREE.Color(0xffeed0),
    emissiveIntensity: 0.45,
    roughness: 0.50,
  });

  // Grounded soft contact shadow under car
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 4.45),
    new THREE.MeshBasicMaterial({
      color: 0x020306,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI * 0.5;
  contactShadow.position.set(0, 0.018, 0.0);
  group.add(contactShadow);

  const sculpted = buildSculptedVehicleGeometry({
    variant: options.variant || 'hatchback',
    paintMat,
    glassMat,
    trimMat,
    chromeMat,
    tireMat,
    headlightMat,
    amberMat: amberAccentMat,
    taillightMat,
    plateMat,
  });
  group.add(sculpted.bodyGroup);

  const headLights = [];
  const halos = [];
  const beams = [];

  const beamMat = new THREE.ShaderMaterial({
    vertexShader: HEADLIGHT_BEAM_VERT,
    fragmentShader: HEADLIGHT_BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xffe0a6) },
      uOpacity: { value: 0.11 },
    },
  });

  const beamGeo = new THREE.ConeGeometry(1.55, 11.5, 16, 1, true);
  beamGeo.translate(0, -11.5 * 0.5, 0);
  beamGeo.rotateX(-Math.PI * 0.5);

  const spriteMat = new THREE.SpriteMaterial({
    map: textures.glowSprite || null,
    color: new THREE.Color(0xffd896),
    transparent: true,
    opacity: 0.70,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let i = 0; i < sculpted.headLightOffsets.length; i++) {
    const off = sculpted.headLightOffsets[i];
    const sx = off.x < 0 ? -1 : 1;

    const halo = new THREE.Sprite(spriteMat);
    halo.position.set(off.x, off.y, off.z + 0.04);
    halo.scale.set(0.68, 0.54, 1.0);
    sculpted.bodyGroup.add(halo);
    halos.push(halo);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(off.x, off.y, off.z);
    beam.rotation.x = 0.06;
    beam.rotation.y = sx * 0.04;
    sculpted.bodyGroup.add(beam);
    beams.push(beam);
  }

  if (options.lightPool) {
    group.updateMatrixWorld(true);
    const beamWorld = new THREE.Vector3(0, 0.72, 4.2).applyMatrix4(group.matrixWorld);
    options.lightPool.registerLight({
      position: beamWorld,
      color: 0xffe2ae,
      intensity: 20,
      distance: 22,
      decay: 1.75,
      nightOnly: true,
    });
  } else {
    const headSpot = new THREE.SpotLight(0xffe2ae, 68, 38, 0.54, 0.72, 1.7);
    headSpot.position.set(0, 0.64, 2.25);
    headSpot.target.position.set(0, 0.08, 17.5);
    headSpot.castShadow = false;
    sculpted.bodyGroup.add(headSpot);
    sculpted.bodyGroup.add(headSpot.target);
    headLights.push(headSpot);
  }

  function setNightFactor(nightFactor) {
    const f = Math.max(0, nightFactor);
    headlightMat.emissiveIntensity = 13.0 * f;
    amberAccentMat.emissiveIntensity = 5.5 * f;
    taillightMat.emissiveIntensity = 6.0 * f;
    plateMat.emissiveIntensity = 0.45 * f;
    beamMat.uniforms.uOpacity.value = 0.11 * Math.min(1.25, f);
    const show = f > 0.12;
    for (const h of halos) h.visible = show;
    for (const b of beams) b.visible = show;
    for (const l of headLights) l.intensity = 68 * f;
  }

  function update() {}

  return { group, headLights, setNightFactor, update };
}
