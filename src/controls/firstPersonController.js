import * as THREE from 'three';
import {
  getRoadFrame,
  roadToWorld,
  worldToRoad,
  WALK_HALF_WIDTH,
} from '../roadPath.js';
import {
  CROSS_SOUTH_Z,
  CROSS_NORTH_Z,
  EAST_AVE_X,
  BRIDGE_X,
  getTownGroundHeight,
  resolveTownMovement,
} from '../townMap.js';

export const EYE_HEIGHT = 1.60;

/**
 * Curated viewpoints spanning the entire walkable Japanese Town district.
 * Supports either alley-relative (s, offset) or world-space (x, z, yaw) coordinates.
 */
export const VIEWPOINT_PRESETS = [
  {
    name: 'Alley Hero',
    s: 3.8,
    offset: -0.10,
    y: EYE_HEIGHT,
    yawOffset: 0.0,
    pitch: 0.06,
  },
  {
    name: 'Shotengai',
    x: 2.2,
    z: CROSS_SOUTH_Z - 1.6,
    y: EYE_HEIGHT,
    yaw: 2.58, // Looking across crosswalk toward glowing 24H Konbini, Izakaya & vending machines!
    pitch: 0.04,
  },
  {
    name: 'Canal Bridge',
    x: BRIDGE_X,
    z: CROSS_NORTH_Z + 1.8,
    y: EYE_HEIGHT,
    yaw: 0.0, // Facing north (-Z) straight across arched bridge toward Torii gate!
    pitch: 0.06,
  },
  {
    name: 'Inari Shrine',
    x: BRIDGE_X + 0.3,
    z: -69.2,
    y: EYE_HEIGHT,
    yaw: 0.02, // Standing right in front of the vermilion Torii gate framing the Haiden & Toro lanterns
    pitch: 0.06,
  },
  {
    name: 'East Avenue',
    x: EAST_AVE_X - 1.2,
    z: -16.0,
    y: EYE_HEIGHT,
    yaw: -0.08, // Looking north down wide East Avenue toward Pocket Park & car
    pitch: 0.04,
  },
  {
    name: 'Town Skyline',
    x: 22.0,
    z: -8.0,
    y: 12.5, // Elevated rooftop vista overlooking the entire town & Tokyo Tower skyline!
    yaw: 0.52,
    pitch: -0.14,
    elevated: true,
  },
];

export function createFirstPersonController(camera, domElement, callbacks = {}) {
  const state = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    baseEyeHeight: EYE_HEIGHT,
    targetEyeHeight: EYE_HEIGHT,
    isElevatedView: false,
    keys: new Set(),
    virtualMoveX: 0,
    virtualMoveY: 0,
    virtualBrisk: false,
    lookTouchId: null,
    isPointerLocked: false,
    isDragging: false,
    lastMouseX: 0,
    lastMouseY: 0,
    stridePhase: 0,
    walkBlend: 0,
    actualSpeed: 0,
    autoWalk: false,
    autoWalkS: 3.8,
    autoWalkOffset: 0,
    autoWalkLookYawOffset: 0,
    autoWalkLookPitchOffset: 0,
    activePreset: 0,
    time: 0,
  };

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const forwardVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const prevPos = new THREE.Vector3();

  function notifyAutoWalk(active) {
    if (callbacks.onAutoWalkChange) {
      callbacks.onAutoWalkChange(active);
    }
  }

  function setAutoWalk(active) {
    const next = Boolean(active);
    if (state.autoWalk === next) return state.autoWalk;
    state.autoWalk = next;
    if (next) {
      state.isElevatedView = false;
      const { s, offset } = worldToRoad(state.position.x, state.position.z);
      state.autoWalkS = THREE.MathUtils.clamp(s, 0.5, 52.0);
      state.autoWalkOffset = THREE.MathUtils.clamp(offset, -WALK_HALF_WIDTH, WALK_HALF_WIDTH);
      state.autoWalkLookYawOffset = 0;
      state.autoWalkLookPitchOffset = 0;
      state.targetEyeHeight = EYE_HEIGHT;
    }
    notifyAutoWalk(state.autoWalk);
    return state.autoWalk;
  }

  function setPreset(index) {
    const idx = Math.max(0, Math.min(VIEWPOINT_PRESETS.length - 1, index));
    const p = VIEWPOINT_PRESETS[idx];

    state.isElevatedView = Boolean(p.elevated);
    if (typeof p.s === 'number') {
      const frame = getRoadFrame(p.s);
      const worldPos = roadToWorld(p.s, p.offset || 0, 0);
      state.position.set(worldPos.x, 0, worldPos.z);
      const roadForwardYaw = Math.atan2(-frame.tangent.x, -frame.tangent.z);
      state.yaw = roadForwardYaw + (p.yawOffset || 0);
      state.autoWalkS = p.s;
      state.autoWalkOffset = p.offset || 0;
    } else {
      state.position.set(p.x, 0, p.z);
      state.yaw = p.yaw || 0;
    }

    state.baseEyeHeight = p.y;
    state.targetEyeHeight = p.y;
    state.pitch = p.pitch || 0;
    state.velocity.set(0, 0, 0);
    state.actualSpeed = 0;
    state.walkBlend = 0;

    if (state.autoWalk) {
      state.autoWalk = false;
      notifyAutoWalk(false);
    }
    state.activePreset = idx;

    applyCameraTransform(0, true);
    if (callbacks.onPresetChange) callbacks.onPresetChange(idx);
  }

  function setCustomPose(s, offset, y, yawOffset = 0, pitch = 0) {
    const frame = getRoadFrame(s);
    const worldPos = roadToWorld(s, offset, 0);
    state.position.set(worldPos.x, 0, worldPos.z);
    state.baseEyeHeight = y;
    state.targetEyeHeight = y;
    state.isElevatedView = y > 4.0;
    state.velocity.set(0, 0, 0);
    state.actualSpeed = 0;
    state.walkBlend = 0;
    const roadForwardYaw = Math.atan2(-frame.tangent.x, -frame.tangent.z);
    state.yaw = roadForwardYaw + yawOffset;
    state.pitch = pitch;
    if (state.autoWalk) {
      state.autoWalk = false;
      notifyAutoWalk(false);
    }
    applyCameraTransform(0, true);
  }

  function toggleAutoWalk() {
    return setAutoWalk(!state.autoWalk);
  }

  function dropToStreetIfElevated() {
    if (state.isElevatedView) {
      state.isElevatedView = false;
      // Drop smoothly onto Shotengai Crossroad right below the overlook
      state.position.set(16.0, 0, CROSS_SOUTH_Z);
      state.targetEyeHeight = EYE_HEIGHT;
      state.baseEyeHeight = EYE_HEIGHT;
    } else if (state.targetEyeHeight < 1.35) {
      state.targetEyeHeight = EYE_HEIGHT;
    }
  }

  function setVirtualMove(x = 0, y = 0, brisk = false) {
    state.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    state.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
    state.virtualBrisk = Boolean(brisk);
    if (Math.hypot(state.virtualMoveX, state.virtualMoveY) > 0.08) {
      if (state.autoWalk) setAutoWalk(false);
      dropToStreetIfElevated();
    }
  }

  function applyCameraTransform(dt, snap = false) {
    const t = state.time;
    const speed = state.actualSpeed;
    const targetWalkBlend = Math.min(1, speed / 1.15);
    const blendAlpha = snap ? 1 : 1 - Math.exp(-dt * 9.0);
    state.walkBlend = THREE.MathUtils.lerp(state.walkBlend, targetWalkBlend, blendAlpha);

    if (speed > 0.04) {
      const strideCyclesPerSec = 0.56 + speed * 0.215;
      state.stridePhase += dt * strideCyclesPerSec * Math.PI * 2;
    }

    const stepWave = Math.sin(state.stridePhase * 2.0);
    const heelDip = Math.sin(state.stridePhase * 2.0 - 0.55);
    const bobY = (stepWave * 0.022 + Math.min(0, heelDip) * 0.008) * state.walkBlend;
    const bobX = Math.cos(state.stridePhase) * 0.014 * state.walkBlend;
    const bobRoll = -Math.cos(state.stridePhase) * 0.0055 * state.walkBlend;
    const bobPitch = Math.sin(state.stridePhase * 2.0 - 0.35) * 0.0032 * state.walkBlend;

    const idleScale = snap || state.isElevatedView ? 0 : (1.0 - state.walkBlend * 0.72);
    const idleY = Math.sin(t * 1.25) * 0.0032 * idleScale;
    const idleYaw = Math.sin(t * 0.58) * 0.0014 * idleScale;
    const idlePitch = Math.cos(t * 0.78) * 0.0012 * idleScale;
    const idleRoll = Math.sin(t * 0.46) * 0.0011 * idleScale;

    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    const camRightX = cosY;
    const camRightZ = -sinY;

    const groundY = state.isElevatedView
      ? 0
      : getTownGroundHeight(state.position.x, state.position.z);

    camera.position.set(
      state.position.x + camRightX * bobX,
      groundY + state.baseEyeHeight + bobY + idleY,
      state.position.z + camRightZ * bobX
    );

    euler.set(
      THREE.MathUtils.clamp(state.pitch + bobPitch + idlePitch, -1.25, 1.25),
      state.yaw + idleYaw,
      bobRoll + idleRoll,
      'YXZ'
    );
    camera.quaternion.setFromEuler(euler);
  }

  function onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    state.keys.add(code);

    if (code >= 'Digit1' && code <= 'Digit6') {
      const idx = parseInt(code.replace('Digit', ''), 10) - 1;
      setPreset(idx);
    } else if (code === 'KeyG' && !e.repeat) {
      toggleAutoWalk();
    } else if (code === 'KeyH' && !e.repeat) {
      if (callbacks.onToggleHud) callbacks.onToggleHud();
    } else if (code === 'KeyQ' && !e.repeat) {
      if (callbacks.onCycleQuality) callbacks.onCycleQuality();
    } else if (code === 'KeyT' && !e.repeat) {
      if (callbacks.onCycleTime) callbacks.onCycleTime();
    } else if (code === 'KeyM' && !e.repeat) {
      if (callbacks.onToggleMusic) callbacks.onToggleMusic();
    } else if (code === 'KeyN' && !e.repeat) {
      if (callbacks.onNextTrack) callbacks.onNextTrack();
    } else if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (state.autoWalk) setAutoWalk(false);
      dropToStreetIfElevated();
    }
  }

  function onKeyUp(e) {
    state.keys.delete(e.code);
  }

  function onWindowBlur() {
    state.keys.clear();
    state.isDragging = false;
  }

  function onMouseDown(e) {
    if (e.target !== domElement || e.button !== 0) return;
    state.isDragging = true;
    state.lastMouseX = e.clientX;
    state.lastMouseY = e.clientY;
    if (!state.isPointerLocked && domElement.requestPointerLock) {
      try {
        const res = domElement.requestPointerLock();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Fallback to drag-look
      }
    }
  }

  function onMouseUp() {
    state.isDragging = false;
  }

  function applyLookDelta(dx, dy, sensitivity) {
    if (Math.abs(dx) > 260 || Math.abs(dy) > 260) return;
    if (state.autoWalk) {
      state.autoWalkLookYawOffset = THREE.MathUtils.clamp(
        state.autoWalkLookYawOffset - dx * sensitivity,
        -1.35,
        1.35
      );
      state.autoWalkLookPitchOffset = THREE.MathUtils.clamp(
        state.autoWalkLookPitchOffset - dy * sensitivity,
        -0.75,
        0.75
      );
    } else {
      state.yaw -= dx * sensitivity;
      state.pitch = THREE.MathUtils.clamp(
        state.pitch - dy * sensitivity,
        -1.2,
        1.2
      );
    }
  }

  function onMouseMove(e) {
    const sensitivity = 0.0020;
    if (state.isPointerLocked) {
      applyLookDelta(e.movementX, e.movementY, sensitivity);
    } else if (state.isDragging) {
      const dx = e.clientX - state.lastMouseX;
      const dy = e.clientY - state.lastMouseY;
      state.lastMouseX = e.clientX;
      state.lastMouseY = e.clientY;
      applyLookDelta(dx, dy, sensitivity * 1.25);
    }
  }

  function onTouchStart(e) {
    if (e.target !== domElement || e.changedTouches.length === 0) return;
    if (state.lookTouchId !== null) return;
    const t = e.changedTouches[0];
    state.lookTouchId = t.identifier;
    state.isDragging = true;
    state.lastMouseX = t.clientX;
    state.lastMouseY = t.clientY;
  }

  function onTouchMove(e) {
    if (state.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === state.lookTouchId) {
        const dx = t.clientX - state.lastMouseX;
        const dy = t.clientY - state.lastMouseY;
        state.lastMouseX = t.clientX;
        state.lastMouseY = t.clientY;
        applyLookDelta(dx, dy, 0.0034);
        break;
      }
    }
  }

  function onTouchEnd(e) {
    if (state.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === state.lookTouchId) {
        state.lookTouchId = null;
        state.isDragging = false;
        break;
      }
    }
  }

  function onPointerLockChange() {
    state.isPointerLocked = document.pointerLockElement === domElement;
    if (!state.isPointerLocked) {
      state.isDragging = false;
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  domElement.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  domElement.addEventListener('touchstart', onTouchStart, { passive: true });
  domElement.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd);
  window.addEventListener('touchcancel', onTouchEnd);
  document.addEventListener('pointerlockchange', onPointerLockChange);

  setPreset(0);

  function update(dt) {
    const safeDt = Math.min(Math.max(dt, 0.0005), 0.08);
    state.time += safeDt;

    const eyeAlpha = 1 - Math.exp(-safeDt * 6.5);
    state.baseEyeHeight = THREE.MathUtils.lerp(state.baseEyeHeight, state.targetEyeHeight, eyeAlpha);

    prevPos.copy(state.position);

    if (state.autoWalk) {
      const walkSpeed = 1.45;
      const curFrame = getRoadFrame(state.autoWalkS);
      const dsPerMeter = Math.abs(curFrame.tangent.z);
      state.autoWalkS += walkSpeed * dsPerMeter * safeDt;

      let wrapped = false;
      if (state.autoWalkS > 55.5) {
        state.autoWalkS = 2.5;
        wrapped = true;
      }

      // Gently step slightly left near the parked car around s = 44
      const carAvoid = Math.exp(-Math.pow((state.autoWalkS - 44.0) / 4.2, 2)) * -0.78;
      const desiredOffset = Math.sin(state.autoWalkS * 0.16) * 0.18 + carAvoid;
      const offAlpha = wrapped ? 1 : 1 - Math.exp(-safeDt * 2.2);
      state.autoWalkOffset = THREE.MathUtils.lerp(state.autoWalkOffset, desiredOffset, offAlpha);

      const frame = getRoadFrame(state.autoWalkS);
      const targetPos = roadToWorld(state.autoWalkS, state.autoWalkOffset, 0);

      state.position.set(targetPos.x, 0, targetPos.z);
      if (wrapped) prevPos.copy(state.position);

      const roadForwardYaw = Math.atan2(-frame.tangent.x, -frame.tangent.z);
      const lookSway = Math.sin(state.time * 0.32) * 0.10;
      const targetYaw = roadForwardYaw + lookSway + state.autoWalkLookYawOffset;
      const targetPitch = 0.03 + Math.sin(state.time * 0.25) * 0.035 + state.autoWalkLookPitchOffset;

      let dyaw = targetYaw - state.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const rotAlpha = 1 - Math.exp(-safeDt * 3.0);
      state.yaw += dyaw * rotAlpha;
      state.pitch = THREE.MathUtils.lerp(state.pitch, THREE.MathUtils.clamp(targetPitch, -1.1, 1.1), rotAlpha);

      state.actualSpeed = walkSpeed;
    } else if (!state.isElevatedView) {
      const keyForward =
        (state.keys.has('KeyW') || state.keys.has('ArrowUp') ? 1 : 0) -
        (state.keys.has('KeyS') || state.keys.has('ArrowDown') ? 1 : 0);
      const keyRight =
        (state.keys.has('KeyD') || state.keys.has('ArrowRight') ? 1 : 0) -
        (state.keys.has('KeyA') || state.keys.has('ArrowLeft') ? 1 : 0);

      const moveForward = keyForward !== 0 ? keyForward : state.virtualMoveY;
      const moveRight = keyRight !== 0 ? keyRight : state.virtualMoveX;

      const brisk =
        state.keys.has('ShiftLeft') ||
        state.keys.has('ShiftRight') ||
        state.virtualBrisk;
      // Slightly brisker city exploration speed (1.65 m/s casual walk, 3.25 m/s brisk walk)
      const maxSpeed = brisk ? 3.25 : 1.65;

      forwardVec.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
      rightVec.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

      moveDir.set(0, 0, 0);
      moveDir.addScaledVector(forwardVec, moveForward);
      moveDir.addScaledVector(rightVec, moveRight);
      const rawMag = moveDir.length();
      const hasInput = rawMag > 0.02;
      if (hasInput) {
        const clampedMag = Math.min(1, rawMag);
        moveDir.multiplyScalar((clampedMag / rawMag) * maxSpeed);
      }

      const rate = hasInput ? 10.5 : 12.5;
      const alpha = 1 - Math.exp(-safeDt * rate);
      state.velocity.lerp(moveDir, alpha);
      if (!hasInput && state.velocity.lengthSq() < 0.0004) {
        state.velocity.set(0, 0, 0);
      }

      const nextX = state.position.x + state.velocity.x * safeDt;
      const nextZ = state.position.z + state.velocity.z * safeDt;

      // Full 2D walkable Japanese town collision with smooth wall sliding across intersections
      const resolved = resolveTownMovement(state.position.x, state.position.z, nextX, nextZ);
      state.position.x = resolved.x;
      state.position.z = resolved.z;
      if (resolved.blockedX) state.velocity.x *= 0.2;
      if (resolved.blockedZ) state.velocity.z *= 0.2;

      const movedDist = Math.hypot(state.position.x - prevPos.x, state.position.z - prevPos.z);
      const instSpeed = movedDist / safeDt;
      const spdAlpha = 1 - Math.exp(-safeDt * 14.0);
      state.actualSpeed = THREE.MathUtils.lerp(state.actualSpeed, instSpeed, spdAlpha);
    } else {
      state.actualSpeed = 0;
    }

    applyCameraTransform(safeDt, false);
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    domElement.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('mousemove', onMouseMove);
    domElement.removeEventListener('touchstart', onTouchStart);
    domElement.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
  }

  return {
    update,
    setPreset,
    setCustomPose,
    toggleAutoWalk,
    setAutoWalk,
    setVirtualMove,
    dispose,
    state,
  };
}
