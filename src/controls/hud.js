export function createHud({ onSelectPreset, onToggleAutoWalk, onCycleQuality, onVirtualMove }) {
  const root = document.getElementById('hud-root');
  const timecodeEl = document.getElementById('rec-timecode');
  const evEl = document.getElementById('cam-ev');
  const fpsEl = document.getElementById('cam-fps');
  const presetBar = document.getElementById('preset-bar');
  const autoWalkBtn = document.getElementById('btn-autowalk');
  const qualityBtn = document.getElementById('btn-quality');
  const hudToggleBtn = document.getElementById('btn-hud-toggle');
  const joystickEl = document.getElementById('mobile-joystick');
  const joystickKnob = document.getElementById('joystick-knob');
  const loadingScreen = document.getElementById('loading-screen');
  const loaderStatus = document.getElementById('loader-status');
  const loaderFill = document.getElementById('loader-fill');

  let visible = true;
  let elapsed = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let displayedFps = 60;

  function setAutoWalkActive(active) {
    if (!autoWalkBtn) return;
    autoWalkBtn.classList.toggle('active', Boolean(active));
    autoWalkBtn.textContent = active ? '⏸ Walking...' : '▶ Auto-Walk';
  }

  function setQualityLabel(label) {
    if (!qualityBtn) return;
    qualityBtn.textContent = `Quality: ${label}`;
  }

  if (autoWalkBtn) {
    autoWalkBtn.addEventListener('click', () => {
      if (onToggleAutoWalk) {
        const active = onToggleAutoWalk();
        setAutoWalkActive(active);
      }
    });
  }

  if (qualityBtn) {
    qualityBtn.addEventListener('click', () => {
      if (onCycleQuality) {
        onCycleQuality();
      }
    });
  }

  if (hudToggleBtn) {
    hudToggleBtn.addEventListener('click', () => {
      toggleVisible();
    });
  }

  if (presetBar) {
    presetBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-preset]');
      if (!btn) return;
      const idx = parseInt(btn.dataset.preset, 10);
      if (!Number.isNaN(idx) && onSelectPreset) {
        onSelectPreset(idx);
        setAutoWalkActive(false);
      }
    });
  }

  // Multi-touch & pointer-safe virtual walk joystick for mobile/touch screens
  if (joystickEl && joystickKnob) {
    let activeTouchId = null;
    let activePointerId = null;
    const maxRadius = 34;

    const updateStick = (clientX, clientY) => {
      const rect = joystickEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      joystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

      const normX = dx / maxRadius;
      const normY = -dy / maxRadius; // up on screen = forward (+1)
      const mag = Math.min(1, dist / maxRadius);
      const isBrisk = mag > 0.84;
      joystickEl.classList.toggle('brisk', isBrisk);

      if (onVirtualMove) {
        onVirtualMove(normX, normY, isBrisk);
      }
    };

    const resetStick = () => {
      activeTouchId = null;
      activePointerId = null;
      joystickEl.classList.remove('active', 'brisk');
      joystickKnob.style.transform = 'translate3d(0, 0, 0)';
      if (onVirtualMove) {
        onVirtualMove(0, 0, false);
      }
    };

    joystickEl.addEventListener(
      'touchstart',
      (e) => {
        if (activeTouchId !== null || e.changedTouches.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const t = e.changedTouches[0];
        activeTouchId = t.identifier;
        joystickEl.classList.add('active');
        updateStick(t.clientX, t.clientY);
      },
      { passive: false }
    );

    window.addEventListener(
      'touchmove',
      (e) => {
        if (activeTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === activeTouchId) {
            e.preventDefault();
            updateStick(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const onStickTouchEnd = (e) => {
      if (activeTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeTouchId) {
          resetStick();
          break;
        }
      }
    };
    window.addEventListener('touchend', onStickTouchEnd);
    window.addEventListener('touchcancel', onStickTouchEnd);

    // Mouse fallback if testing narrow/mobile layout with mouse pointer
    joystickEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      e.stopPropagation();
      activePointerId = e.pointerId;
      if (joystickEl.setPointerCapture) joystickEl.setPointerCapture(e.pointerId);
      joystickEl.classList.add('active');
      updateStick(e.clientX, e.clientY);
    });
    joystickEl.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || e.pointerId !== activePointerId) return;
      updateStick(e.clientX, e.clientY);
    });
    joystickEl.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' || e.pointerId !== activePointerId) return;
      resetStick();
    });
    joystickEl.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'touch' || e.pointerId !== activePointerId) return;
      resetStick();
    });
  }

  function setActivePreset(idx) {
    if (!presetBar) return;
    const btns = presetBar.querySelectorAll('button[data-preset]');
    btns.forEach((b) => {
      b.classList.toggle('active', parseInt(b.dataset.preset, 10) === idx);
    });
  }

  function setVisible(v) {
    visible = v;
    if (root) {
      root.classList.toggle('hud-hidden', !visible);
    }
  }

  function toggleVisible() {
    setVisible(!visible);
  }

  function setLoading(percent, statusText) {
    if (loaderFill) loaderFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    if (loaderStatus && statusText) loaderStatus.textContent = statusText;
  }

  function hideLoading() {
    if (loadingScreen) {
      loadingScreen.classList.add('fade-out');
      setTimeout(() => {
        loadingScreen.style.display = 'none';
      }, 650);
    }
  }

  function update(dt, exposure = 1.0) {
    elapsed += dt;
    fpsAccum += dt;
    fpsFrames += 1;
    if (fpsAccum >= 0.4) {
      displayedFps = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
      if (fpsEl) fpsEl.textContent = `${displayedFps} FPS`;
    }

    if (timecodeEl) {
      // Base twilight dusk time 17:48:12
      const baseSeconds = 17 * 3600 + 48 * 60 + 12 + elapsed;
      const hh = Math.floor(baseSeconds / 3600) % 24;
      const mm = Math.floor((baseSeconds % 3600) / 60);
      const ss = Math.floor(baseSeconds % 60);
      const ff = Math.floor((elapsed * 30) % 30);
      const pad = (n) => String(n).padStart(2, '0');
      timecodeEl.textContent = `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
    }

    if (evEl) {
      const ev = Math.log2(Math.max(0.05, exposure));
      const sign = ev >= 0 ? '+' : '';
      evEl.textContent = `EV ${sign}${ev.toFixed(1)}`;
    }
  }

  return {
    setActivePreset,
    setAutoWalkActive,
    setQualityLabel,
    setVisible,
    toggleVisible,
    setLoading,
    hideLoading,
    update,
  };
}
