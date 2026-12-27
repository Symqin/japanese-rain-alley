import * as THREE from 'three';
import {
  getRoadFrame,
  getRoadHeight,
  roadToWorld,
  worldToRoad,
  WALK_HALF_WIDTH,
} from '../roadPath.js';

export const EYE_HEIGHT = 1.60;

/**
 * Curated viewpoints for exploring and visually inspecting the scene.
 * Each preset uses alley-relative coordinates (s, offset, y, yawOffset, pitch).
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
    name: 'Puddle Low',
    s: 7.4,
    offset: 0.18,
    y: 0.56,
    yawOffset: -0.04,
    pitch: 0.03,
  },
  {
    name: 'Mid Alley',
    s: 19.5,
    offset: -0.15,
    y: EYE_HEIGHT,
    yawOffset: 0.02,
    pitch: 0.04,
  },
  {
    name: 'Facade Detail',
    s: 13.8,
    offset: 0.72,
    y: 1.48,
    yawOffset: 0.52,
    pitch: -0.04,
  },
  {
    name: 'Sky & Wires',
    s: 10.6,
    offset: 0.08,
    y: 1.55,
    yawOffset: -0.02,
    pitch: 0.28,
  },
  {
    name: 'Curve & Car',
    s: 33.5,
    offset: -0.25,
    y: 1.48,
    yawOffset: 0.0,
    pitch: 0.01,
  },
];

const S_MIN_WALK = -4.5;
const S_MAX_WALK = 42.5;

export function createFirstPersonController(camera, domElement, callbacks = {}) {
  const state = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    baseEyeHeight: EYE_HEIGHT,
    targetEyeHeight: EYE_HEIGHT,
    roadOffset: 0,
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
      const { s, offset } = worldToRoad(state.position.x, state.position.z);
      state.autoWalkS = THREE.MathUtils.clamp(s, 0.5, 38.0);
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
    const frame = getRoadFrame(p.s);
    const groundY = getRoadHeight(p.offset);
    const worldPos = roadToWorld(p.s, p.offset, groundY + p.y);

    state.position.copy(worldPos);
    state.baseEyeHeight = p.y;
    state.targetEyeHeight = p.y;
    state.roadOffset = p.offset;
    state.velocity.set(0, 0, 0);
    state.actualSpeed = 0;
    state.walkBlend = 0;

    // In Three.js camera looks down local -Z.
    // For tangent (tx, 0, tz), camera yaw aligning -Z with tangent is atan2(-tx, -tz).
    const roadForwardYaw = Math.atan2(-frame.tangent.x, -frame.tangent.z);
    state.yaw = roadForwardYaw + (p.yawOffset || 0);
    state.pitch = p.pitch || 0;
    if (state.autoWalk) {
      state.autoWalk = false;
      notifyAutoWalk(false);
    }
    state.autoWalkS = p.s;
    state.autoWalkOffset = p.offset;
    state.activePreset = idx;

    applyCameraTransform(0, true);
    if (callbacks.onPresetChange) callbacks.onPresetChange(idx);
  }

  function setCustomPose(s, offset, y, yawOffset = 0, pitch = 0) {
    const frame = getRoadFrame(s);
    const groundY = getRoadHeight(offset);
    const worldPos = roadToWorld(s, offset, groundY + y);
    state.position.copy(worldPos);
    state.baseEyeHeight = y;
    state.targetEyeHeight = y;
    state.roadOffset = offset;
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

  function setVirtualMove(x = 0, y = 0, brisk = false) {
    state.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    state.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
    state.virtualBrisk = Boolean(brisk);
    if (Math.hypot(state.virtualMoveX, state.virtualMoveY) > 0.08) {
      if (state.autoWalk) setAutoWalk(false);
      if (state.targetEyeHeight < 1.35) {
        state.targetEyeHeight = EYE_HEIGHT;
      }
    }
  }

  function applyCameraTransform(dt, snap = false) {
    const t = state.time;
    const speed = state.actualSpeed;
    const targetWalkBlend = Math.min(1, speed / 1.15);
    const blendAlpha = snap ? 1 : 1 - Math.exp(-dt * 9.0);
    state.walkBlend = THREE.MathUtils.lerp(state.walkBlend, targetWalkBlend, blendAlpha);

    // Natural human bipedal cadence:
    // ~1.72 steps/sec at 1.45 m/s casual walk (~0.86 full L+R stride cycles/sec)
    // ~2.30 steps/sec at 2.65 m/s brisk walk (~1.15 full L+R stride cycles/sec)
    // Advance phase proportionally to actual ground speed so steps feel grounded, never frantic!
    if (speed > 0.04) {
      const strideCyclesPerSec = 0.56 + speed * 0.215;
      state.stridePhase += dt * strideCyclesPerSec * Math.PI * 2;
    }

    // Grounded bodycam gait curve:
    // Vertical bounce occurs twice per L+R stride (once per footfall), slightly heavier on heel strike.
    const stepWave = Math.sin(state.stridePhase * 2.0);
    const heelDip = Math.sin(state.stridePhase * 2.0 - 0.55);
    const bobY = (stepWave * 0.022 + Math.min(0, heelDip) * 0.008) * state.walkBlend;
    // Gentle lateral weight transfer left-to-right at 1x stride frequency
    const bobX = Math.cos(state.stridePhase) * 0.014 * state.walkBlend;
    // Very subtle bodycam shoulder roll & footstep pitch nod (kept comfortable, never nauseating)
    const bobRoll = -Math.cos(state.stridePhase) * 0.0055 * state.walkBlend;
    const bobPitch = Math.sin(state.stridePhase * 2.0 - 0.35) * 0.0032 * state.walkBlend;

    // Subtle organic idle bodycam breathing micro-drift (suppressed on snapped low shots)
    const idleScale = snap ? 0 : (1.0 - state.walkBlend * 0.72);
    const idleY = Math.sin(t * 1.25) * 0.0032 * idleScale;
    const idleYaw = Math.sin(t * 0.58) * 0.0014 * idleScale;
    const idlePitch = Math.cos(t * 0.78) * 0.0012 * idleScale;
    const idleRoll = Math.sin(t * 0.46) * 0.0011 * idleScale;

    // Local right vector for lateral sway
    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    const camRightX = cosY;
    const camRightZ = -sinY;

    const groundY = getRoadHeight(state.roadOffset);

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
      // Smoothly stand up to eye height when walking away from a low preset
      if (state.targetEyeHeight < 1.35) {
        state.targetEyeHeight = EYE_HEIGHT;
      }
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
    // Guard against Chromium/Windows pointer-lock focus jump spikes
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

  // Initialize at Hero preset
  setPreset(0);

  function update(dt) {
    const safeDt = Math.min(Math.max(dt, 0.0005), 0.08);
    state.time += safeDt;

    // Smoothly transition eye height (e.g. standing up from Puddle Low preset)
    const eyeAlpha = 1 - Math.exp(-safeDt * 6.5);
    state.baseEyeHeight = THREE.MathUtils.lerp(state.baseEyeHeight, state.targetEyeHeight, eyeAlpha);

    prevPos.copy(state.position);

    if (state.autoWalk) {
      const walkSpeed = 1.32; // Natural relaxed stroll m/s
      const curFrame = getRoadFrame(state.autoWalkS);
      // Advance by true world arc length so speed stays constant through the curve
      const dsPerMeter = Math.abs(curFrame.tangent.z);
      state.autoWalkS += walkSpeed * dsPerMeter * safeDt;

      let wrapped = false;
      if (state.autoWalkS > 38.5) {
        state.autoWalkS = 2.5;
        wrapped = true;
      }

      const desiredOffset = Math.sin(state.autoWalkS * 0.18) * 0.20;
      const offAlpha = wrapped ? 1 : 1 - Math.exp(-safeDt * 1.8);
      state.autoWalkOffset = THREE.MathUtils.lerp(state.autoWalkOffset, desiredOffset, offAlpha);

      const frame = getRoadFrame(state.autoWalkS);
      const targetPos = roadToWorld(state.autoWalkS, state.autoWalkOffset, state.baseEyeHeight);

      if (wrapped) {
        state.position.copy(targetPos);
        prevPos.copy(targetPos);
      } else {
        state.position.copy(targetPos);
      }
      state.roadOffset = state.autoWalkOffset;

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
    } else {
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
      // Natural human walking speed (1.48 m/s stroll, 2.75 m/s brisk walk)
      const maxSpeed = brisk ? 2.75 : 1.48;

      forwardVec.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
      rightVec.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

      moveDir.set(0, 0, 0);
      moveDir.addScaledVector(forwardVec, moveForward);
      moveDir.addScaledVector(rightVec, moveRight);
      const rawMag = moveDir.length();
      const hasInput = rawMag > 0.02;
      if (hasInput) {
        // Support analog joystick speed control while clamping diagonal keyboard speed to 1.0
        const clampedMag = Math.min(1, rawMag);
        moveDir.multiplyScalar((clampedMag / rawMag) * maxSpeed);
      }

      // Frame-rate-independent exponential acceleration & stopping
      const rate = hasInput ? 10.5 : 12.5;
      const alpha = 1 - Math.exp(-safeDt * rate);
      state.velocity.lerp(moveDir, alpha);
      if (!hasInput && state.velocity.lengthSq() < 0.0004) {
        state.velocity.set(0, 0, 0);
      }

      state.position.x += state.velocity.x * safeDt;
      state.position.z += state.velocity.z * safeDt;

      // Exact curve-aligned alley collision clamp with smooth wall sliding
      const { s, offset, frame } = worldToRoad(state.position.x, state.position.z);
      const clampedS = THREE.MathUtils.clamp(s, S_MIN_WALK, S_MAX_WALK);
      const clampedOffset = THREE.MathUtils.clamp(offset, -WALK_HALF_WIDTH, WALK_HALF_WIDTH);

      if (clampedS !== s || clampedOffset !== offset) {
        const clampedPos = roadToWorld(clampedS, clampedOffset, state.baseEyeHeight);
        state.position.x = clampedPos.x;
        state.position.z = clampedPos.z;

        // Cancel only the outward velocity component so player slides cleanly along fences
        if (clampedOffset !== offset) {
          const vLat = state.velocity.x * frame.right.x + state.velocity.z * frame.right.z;
          if ((offset > WALK_HALF_WIDTH && vLat > 0) || (offset < -WALK_HALF_WIDTH && vLat < 0)) {
            state.velocity.x -= frame.right.x * vLat;
            state.velocity.z -= frame.right.z * vLat;
          }
        }
        if (clampedS !== s) {
          const vFwd = state.velocity.x * frame.tangent.x + state.velocity.z * frame.tangent.z;
          if ((s > S_MAX_WALK && vFwd > 0) || (s < S_MIN_WALK && vFwd < 0)) {
            state.velocity.x -= frame.tangent.x * vFwd;
            state.velocity.z -= frame.tangent.z * vFwd;
          }
        }
      }

      state.roadOffset = clampedOffset;

      // Drive head-bob strictly from ACTUAL ground displacement (never bobs in place against a wall!)
      const movedDist = Math.hypot(state.position.x - prevPos.x, state.position.z - prevPos.z);
      const instSpeed = movedDist / safeDt;
      const spdAlpha = 1 - Math.exp(-safeDt * 14.0);
      state.actualSpeed = THREE.MathUtils.lerp(state.actualSpeed, instSpeed, spdAlpha);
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
