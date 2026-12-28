/**
 * Procedural Web Audio Japanese Town Soundscape Layers
 * Zero external audio files — lightweight, smooth-crossfading ambient beds &
 * delicate organic event synths tailored for Roji Town's 4 times of day:
 * - pagi  (Morning): gentle morning breeze + occasional distant birdsong chirps (4–9s)
 * - siang (Day):     soft summer afternoon breeze + ultra-subtle distant cicada (semi) shimmer
 * - senja (Twilight): gentle post-rain drip patter + soft distant town murmur
 * - malam (Night):   calm steady post-rain drizzle + subtle distant canal water trickle
 */

const TIME_KEYS = ['pagi', 'siang', 'senja', 'malam'];

const TIME_ALIASES = {
  pagi: 'pagi',
  morning: 'pagi',
  dawn: 'pagi',
  siang: 'siang',
  day: 'siang',
  afternoon: 'siang',
  senja: 'senja',
  twilight: 'senja',
  dusk: 'senja',
  evening: 'senja',
  malam: 'malam',
  night: 'malam',
};

function normalizeTimeKey(key) {
  if (typeof key !== 'string') return null;
  return TIME_ALIASES[key.trim().toLowerCase()] || null;
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Generates a seamless stereo looping noise buffer (equal-power crossfade wrap
 * across the boundary so there is never an audible click or seam).
 */
function createSeamlessNoiseBuffer(audioCtx, durationSec, mode) {
  const sampleRate = audioCtx.sampleRate;
  const length = Math.max(sampleRate, Math.floor(sampleRate * durationSec));
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.25), Math.floor(length * 0.15));
  const totalGen = length + fadeSamples;
  const buffer = audioCtx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(totalGen);

    if (mode === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < totalGen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        raw[i] = lastOut * 0.42;
      }
    } else {
      // Paul Kellet pink-noise approximation (warm, smooth spectral roll-off)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < totalGen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.76160 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
        raw[i] = pink;
      }
    }

    const out = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      out[i] = raw[i];
    }

    // Equal-power overlap-add wrap of tail into head for clickless looping
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const headWeight = Math.sin(t * Math.PI * 0.5);
      const tailWeight = Math.cos(t * Math.PI * 0.5);
      out[i] = raw[i] * headWeight + raw[length + i] * tailWeight;
    }
  }

  return buffer;
}

/**
 * Helper to ramp an AudioParam cleanly with setTargetAtTime.
 */
function smoothParam(param, target, now, timeConstant) {
  param.cancelScheduledValues(now);
  param.setTargetAtTime(target, now, timeConstant);
}

export function createTownAmbientLayers(audioCtx, destinationNode) {
  if (!audioCtx) {
    return {
      setTimeOfDay() {},
      setEnabled() {},
      setVolume() {},
      dispose() {},
    };
  }

  const dest = destinationNode || audioCtx.destination;
  const hasStereoPanner = typeof audioCtx.createStereoPanner === 'function';

  let disposed = false;
  let enabled = false;
  let currentTimeKey = 'senja';
  let masterVolume = 0.85;

  // Track persistent nodes & timers for clean teardown
  const continuousSources = [];
  const persistentNodes = [];
  const activeTimers = new Set();

  function trackNode(node) {
    persistentNodes.push(node);
    return node;
  }

  function createLoopSource(buffer, playbackRate = 1.0, offset = 0) {
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = playbackRate;
    src.start(0, buffer.duration > 0 ? offset % buffer.duration : 0);
    continuousSources.push(src);
    persistentNodes.push(src);
    return src;
  }

  function createLfo(freqHz, depth, targetParam, type = 'sine') {
    const osc = audioCtx.createOscillator();
    osc.type = type;
    osc.frequency.value = freqHz;
    const gain = audioCtx.createGain();
    gain.gain.value = depth;
    osc.connect(gain);
    gain.connect(targetParam);
    osc.start();
    continuousSources.push(osc);
    persistentNodes.push(osc, gain);
    return { osc, gain };
  }

  function scheduleTimeout(fn, delayMs) {
    if (disposed) return null;
    const id = setTimeout(() => {
      activeTimers.delete(id);
      if (!disposed) fn();
    }, delayMs);
    activeTimers.add(id);
    return id;
  }

  function clearAllTimers() {
    for (const id of activeTimers) {
      clearTimeout(id);
    }
    activeTimers.clear();
  }

  function canEmitOneShot() {
    if (disposed || !enabled) return false;
    if (audioCtx.state !== 'running') return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    return true;
  }

  // Shared master output bus (gentle air smoothing so nothing ever sounds harsh)
  const masterGain = trackNode(audioCtx.createGain());
  masterGain.gain.value = 0.0;

  const masterSoftener = trackNode(audioCtx.createBiquadFilter());
  masterSoftener.type = 'lowpass';
  masterSoftener.frequency.value = 6400;
  masterSoftener.Q.value = 0.5;

  masterGain.connect(masterSoftener);
  masterSoftener.connect(dest);

  // Per-time-of-day crossfade submix buses
  const layerGains = {};
  for (const key of TIME_KEYS) {
    const g = trackNode(audioCtx.createGain());
    g.gain.value = key === currentTimeKey ? 1.0 : 0.0;
    g.connect(masterGain);
    layerGains[key] = g;
  }

  // Build only 2 compact seamless noise buffers shared across all layers
  const pinkBuffer = createSeamlessNoiseBuffer(audioCtx, 4.0, 'pink');
  const brownBuffer = createSeamlessNoiseBuffer(audioCtx, 4.0, 'brown');

  // =========================================================================
  // 1. PAGI (Morning): Gentle morning breeze + delicate distant birdsong
  // =========================================================================
  {
    const pagiBus = layerGains.pagi;

    // Warm, airy morning breeze bed
    const breezeSrc = createLoopSource(brownBuffer, 0.96, 0.2);
    const breezeFilter = trackNode(audioCtx.createBiquadFilter());
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.value = 370;
    breezeFilter.Q.value = 0.72;
    const breezeGain = trackNode(audioCtx.createGain());
    breezeGain.gain.value = 0.16;

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(pagiBus);

    createLfo(0.085, 130, breezeFilter.frequency);
    createLfo(0.062, 0.045, breezeGain.gain);

    // Subtle high rustle of morning leaves
    const leafSrc = createLoopSource(pinkBuffer, 1.02, 1.1);
    const leafFilter = trackNode(audioCtx.createBiquadFilter());
    leafFilter.type = 'bandpass';
    leafFilter.frequency.value = 1150;
    leafFilter.Q.value = 0.85;
    const leafGain = trackNode(audioCtx.createGain());
    leafGain.gain.value = 0.042;

    leafSrc.connect(leafFilter);
    leafFilter.connect(leafGain);
    leafGain.connect(pagiBus);

    createLfo(0.054, 0.018, leafGain.gain);
  }

  // Shared distant air-absorption filter for morning birdsong chirps
  const birdBus = trackNode(audioCtx.createBiquadFilter());
  birdBus.type = 'lowpass';
  birdBus.frequency.value = 4100;
  birdBus.Q.value = 0.6;
  birdBus.connect(layerGains.pagi);

  function playChirpNote(startTime, startFreq, endFreq, durationSec, peakGain, pan, fmDepth = 0, fmRatio = 2.0) {
    const carrier = audioCtx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(startFreq, startTime);
    carrier.frequency.exponentialRampToValueAtTime(Math.max(120, endFreq), startTime + durationSec);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    const attackEnd = startTime + Math.min(0.018, durationSec * 0.28);
    env.gain.linearRampToValueAtTime(peakGain, attackEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const cleanupNodes = [carrier, env];

    if (fmDepth > 0) {
      const mod = audioCtx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(startFreq * fmRatio, startTime);
      const modGain = audioCtx.createGain();
      modGain.gain.setValueAtTime(fmDepth, startTime);
      modGain.gain.exponentialRampToValueAtTime(1.0, startTime + durationSec);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      mod.start(startTime);
      mod.stop(startTime + durationSec + 0.02);
      cleanupNodes.push(mod, modGain);
    }

    carrier.connect(env);
    if (hasStereoPanner) {
      const panner = audioCtx.createStereoPanner();
      panner.pan.setValueAtTime(pan, startTime);
      env.connect(panner);
      panner.connect(birdBus);
      cleanupNodes.push(panner);
    } else {
      env.connect(birdBus);
    }

    carrier.onended = () => {
      for (const n of cleanupNodes) {
        try {
          n.disconnect();
        } catch {
          // Ignore disconnect errors if already torn down
        }
      }
    };

    carrier.start(startTime);
    carrier.stop(startTime + durationSec + 0.02);
  }

  function triggerMorningBirdsong() {
    if (!canEmitOneShot() || currentTimeKey !== 'pagi') return;
    const now = audioCtx.currentTime + 0.03;
    const pan = randRange(-0.68, 0.68);
    const motif = Math.random();

    if (motif < 0.42) {
      // Distant sparrow (suzume) delicate double-chirp
      const base = randRange(2550, 3200);
      const vol = randRange(0.016, 0.026);
      playChirpNote(now, base, base * randRange(1.12, 1.24), randRange(0.06, 0.085), vol, pan, 45, 1.5);
      playChirpNote(
        now + randRange(0.11, 0.17),
        base * randRange(1.04, 1.15),
        base * randRange(0.90, 0.98),
        randRange(0.065, 0.095),
        vol * 0.85,
        pan,
        35,
        1.5
      );
    } else if (motif < 0.76) {
      // Distant bush warbler (uguisu) soft whistle + gentle rising warble
      const f1 = randRange(1750, 2050);
      const vol = randRange(0.015, 0.023);
      playChirpNote(now, f1, f1 * 1.03, randRange(0.20, 0.28), vol * 0.82, pan, 14, 0.004);
      const t2 = now + randRange(0.32, 0.44);
      const f2 = f1 * randRange(1.28, 1.42);
      playChirpNote(t2, f2 * 0.92, f2 * 1.16, randRange(0.07, 0.095), vol, pan, 55, 2.0);
      playChirpNote(t2 + 0.095, f2 * 1.14, f2 * 0.96, randRange(0.08, 0.11), vol * 0.88, pan, 40, 2.0);
    } else {
      // Soft three-note distant morning trill
      const base = randRange(2750, 3300);
      const vol = randRange(0.014, 0.022);
      playChirpNote(now, base, base * 0.95, 0.055, vol, pan, 25, 2.0);
      playChirpNote(now + 0.085, base * 0.94, base * 0.88, 0.06, vol * 0.9, pan, 20, 2.0);
      playChirpNote(now + 0.18, base * 0.87, base * 0.82, 0.075, vol * 0.75, pan, 15, 2.0);
    }
  }

  // =========================================================================
  // 2. SIANG (Day): Soft summer afternoon breeze + ultra-subtle distant cicada (semi)
  // =========================================================================
  {
    const siangBus = layerGains.siang;

    // Warm afternoon air whisper
    const dayAirSrc = createLoopSource(pinkBuffer, 0.98, 2.3);
    const dayAirFilter = trackNode(audioCtx.createBiquadFilter());
    dayAirFilter.type = 'bandpass';
    dayAirFilter.frequency.value = 660;
    dayAirFilter.Q.value = 0.65;
    const dayAirGain = trackNode(audioCtx.createGain());
    dayAirGain.gain.value = 0.115;

    dayAirSrc.connect(dayAirFilter);
    dayAirFilter.connect(dayAirGain);
    dayAirGain.connect(siangBus);

    createLfo(0.105, 190, dayAirFilter.frequency);
    createLfo(0.072, 0.032, dayAirGain.gain);

    // Ultra-subtle distant Japanese summer cicada (semi) warm shimmer
    const semiBus = trackNode(audioCtx.createGain());
    semiBus.gain.value = 0.038;

    const semiSoftener = trackNode(audioCtx.createBiquadFilter());
    semiSoftener.type = 'lowpass';
    semiSoftener.frequency.value = 5400;
    semiSoftener.Q.value = 0.7;

    semiBus.connect(semiSoftener);
    semiSoftener.connect(siangBus);

    // Filtered noise shimmer band (sounds like distant trees full of abura-zemi)
    const semiNoiseSrc = createLoopSource(pinkBuffer, 1.05, 0.7);
    const semiHp = trackNode(audioCtx.createBiquadFilter());
    semiHp.type = 'highpass';
    semiHp.frequency.value = 2900;
    const semiBp = trackNode(audioCtx.createBiquadFilter());
    semiBp.type = 'bandpass';
    semiBp.frequency.value = 4150;
    semiBp.Q.value = 2.6;
    const semiNoiseGain = trackNode(audioCtx.createGain());
    semiNoiseGain.gain.value = 0.85;

    semiNoiseSrc.connect(semiHp);
    semiHp.connect(semiBp);
    semiBp.connect(semiNoiseGain);
    semiNoiseGain.connect(semiBus);

    // Whisper-soft detuned harmonic oscillators for natural cicada chorus warmth
    const semiOsc1 = audioCtx.createOscillator();
    semiOsc1.type = 'triangle';
    semiOsc1.frequency.value = 3920;
    const semiOsc2 = audioCtx.createOscillator();
    semiOsc2.type = 'sine';
    semiOsc2.frequency.value = 4310;
    const semiOscGain = trackNode(audioCtx.createGain());
    semiOscGain.gain.value = 0.085;
    const semiOscBp = trackNode(audioCtx.createBiquadFilter());
    semiOscBp.type = 'bandpass';
    semiOscBp.frequency.value = 4120;
    semiOscBp.Q.value = 2.0;

    semiOsc1.connect(semiOscBp);
    semiOsc2.connect(semiOscBp);
    semiOscBp.connect(semiOscGain);
    semiOscGain.connect(semiBus);
    semiOsc1.start();
    semiOsc2.start();
    continuousSources.push(semiOsc1, semiOsc2);
    persistentNodes.push(semiOsc1, semiOsc2);

    // Organic pulsing shimmer (gentle ~8.5 Hz wingbeat shimmer + slow ~14s breeze swell)
    createLfo(8.4, 0.008, semiBus.gain);
    createLfo(0.071, 0.014, semiBus.gain);
    createLfo(0.19, 140, semiBp.frequency);
  }

  // Ultra-delicate distant Japanese glass wind chime (furin) for summer afternoon breeze
  const furinBus = trackNode(audioCtx.createBiquadFilter());
  furinBus.type = 'lowpass';
  furinBus.frequency.value = 5200;
  furinBus.Q.value = 0.6;
  furinBus.connect(layerGains.siang);

  function triggerSummerFurin() {
    if (!canEmitOneShot() || currentTimeKey !== 'siang') return;
    const now = audioCtx.currentTime + 0.03;
    const pan = randRange(-0.65, 0.65);
    const fundamental = randRange(2180, 2680);
    const partials = [
      { ratio: 1.0, gain: randRange(0.010, 0.016), dur: randRange(1.1, 1.55) },
      { ratio: 2.04, gain: randRange(0.004, 0.007), dur: randRange(0.65, 0.95) },
    ];

    for (const p of partials) {
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * p.ratio, now);

      const env = audioCtx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(p.gain, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

      const cleanupNodes = [osc, env];
      osc.connect(env);
      if (hasStereoPanner) {
        const panner = audioCtx.createStereoPanner();
        panner.pan.setValueAtTime(pan, now);
        env.connect(panner);
        panner.connect(furinBus);
        cleanupNodes.push(panner);
      } else {
        env.connect(furinBus);
      }

      osc.onended = () => {
        for (const n of cleanupNodes) {
          try {
            n.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        }
      };

      osc.start(now);
      osc.stop(now + p.dur + 0.02);
    }
  }

  // =========================================================================
  // 3. SENJA (Twilight): Gentle post-rain drip patter + soft distant town murmur
  // =========================================================================
  {
    const senjaBus = layerGains.senja;

    // Soft distant town murmur (warm low-mid ambient hum, sub-bass rolled off)
    const townSrc = createLoopSource(brownBuffer, 0.92, 1.8);
    const townHp = trackNode(audioCtx.createBiquadFilter());
    townHp.type = 'highpass';
    townHp.frequency.value = 78;
    const townLp = trackNode(audioCtx.createBiquadFilter());
    townLp.type = 'lowpass';
    townLp.frequency.value = 310;
    townLp.Q.value = 0.55;
    const townGain = trackNode(audioCtx.createGain());
    townGain.gain.value = 0.165;

    townSrc.connect(townHp);
    townHp.connect(townLp);
    townLp.connect(townGain);
    townGain.connect(senjaBus);

    createLfo(0.052, 0.035, townGain.gain);

    // Very light damp post-rain evening air bed
    const dampSrc = createLoopSource(pinkBuffer, 1.0, 3.1);
    const dampFilter = trackNode(audioCtx.createBiquadFilter());
    dampFilter.type = 'bandpass';
    dampFilter.frequency.value = 1320;
    dampFilter.Q.value = 0.65;
    const dampGain = trackNode(audioCtx.createGain());
    dampGain.gain.value = 0.052;

    dampSrc.connect(dampFilter);
    dampFilter.connect(dampGain);
    dampGain.connect(senjaBus);
  }

  const dripBus = trackNode(audioCtx.createBiquadFilter());
  dripBus.type = 'lowpass';
  dripBus.frequency.value = 3200;
  dripBus.Q.value = 0.65;
  dripBus.connect(layerGains.senja);

  function playWaterDrop(targetBus, startTime, baseFreq, endRatio, durationSec, peakGain, pan) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    // Real water-drop acoustics (Minnaert bubble resonance sweeps swiftly upward)
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * endRatio, startTime + durationSec);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const cleanupNodes = [osc, env];
    osc.connect(env);

    if (hasStereoPanner) {
      const panner = audioCtx.createStereoPanner();
      panner.pan.setValueAtTime(pan, startTime);
      env.connect(panner);
      panner.connect(targetBus);
      cleanupNodes.push(panner);
    } else {
      env.connect(targetBus);
    }

    osc.onended = () => {
      for (const n of cleanupNodes) {
        try {
          n.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    };

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }

  function triggerTwilightDrip() {
    if (!canEmitOneShot() || currentTimeKey !== 'senja') return;
    const now = audioCtx.currentTime + 0.02;
    const pan = randRange(-0.72, 0.72);
    const freq = randRange(580, 1280);
    const dur = randRange(0.032, 0.056);
    const vol = randRange(0.018, 0.036);

    playWaterDrop(dripBus, now, freq, randRange(1.65, 2.05), dur, vol, pan);

    // Occasional soft double-drip from roof eaves
    if (Math.random() < 0.34) {
      const delay = randRange(0.14, 0.32);
      const f2 = freq * randRange(0.86, 1.18);
      playWaterDrop(
        dripBus,
        now + delay,
        f2,
        randRange(1.6, 1.95),
        randRange(0.028, 0.048),
        vol * randRange(0.55, 0.8),
        Math.max(-0.85, Math.min(0.85, pan + randRange(-0.12, 0.12)))
      );
    }
  }

  // =========================================================================
  // 4. MALAM (Night): Calm steady post-rain drizzle + subtle distant canal trickle
  // =========================================================================
  {
    const malamBus = layerGains.malam;

    // Calm, silky post-rain drizzle
    const drizzleSrc = createLoopSource(pinkBuffer, 1.0, 0.45);
    const drizzleBp = trackNode(audioCtx.createBiquadFilter());
    drizzleBp.type = 'bandpass';
    drizzleBp.frequency.value = 1180;
    drizzleBp.Q.value = 0.52;
    const drizzleLp = trackNode(audioCtx.createBiquadFilter());
    drizzleLp.type = 'lowpass';
    drizzleLp.frequency.value = 3500;
    const drizzleGain = trackNode(audioCtx.createGain());
    drizzleGain.gain.value = 0.185;

    drizzleSrc.connect(drizzleBp);
    drizzleBp.connect(drizzleLp);
    drizzleLp.connect(drizzleGain);
    drizzleGain.connect(malamBus);

    createLfo(0.075, 0.022, drizzleGain.gain);

    // Warm rain-on-pavement body
    const pavementSrc = createLoopSource(brownBuffer, 1.0, 2.6);
    const pavementBp = trackNode(audioCtx.createBiquadFilter());
    pavementBp.type = 'bandpass';
    pavementBp.frequency.value = 410;
    pavementBp.Q.value = 0.65;
    const pavementGain = trackNode(audioCtx.createGain());
    pavementGain.gain.value = 0.078;

    pavementSrc.connect(pavementBp);
    pavementBp.connect(pavementGain);
    pavementGain.connect(malamBus);

    // Subtle distant canal water trickle (organic dual-LFO flowing water modulation)
    const canalSrc = createLoopSource(pinkBuffer, 0.94, 1.9);
    const canalBp = trackNode(audioCtx.createBiquadFilter());
    canalBp.type = 'bandpass';
    canalBp.frequency.value = 670;
    canalBp.Q.value = 1.35;
    const canalGain = trackNode(audioCtx.createGain());
    canalGain.gain.value = 0.082;

    canalSrc.connect(canalBp);
    canalBp.connect(canalGain);
    canalGain.connect(malamBus);

    createLfo(0.23, 155, canalBp.frequency);
    createLfo(0.37, 0.024, canalGain.gain);
  }

  const canalTrickleBus = trackNode(audioCtx.createBiquadFilter());
  canalTrickleBus.type = 'lowpass';
  canalTrickleBus.frequency.value = 2100;
  canalTrickleBus.Q.value = 0.7;
  canalTrickleBus.connect(layerGains.malam);

  function triggerCanalTrickleDrop() {
    if (!canEmitOneShot() || currentTimeKey !== 'malam') return;
    const now = audioCtx.currentTime + 0.02;
    const pan = randRange(-0.55, 0.55);
    const freq = randRange(310, 540);
    const dur = randRange(0.05, 0.085);
    const vol = randRange(0.011, 0.021);
    playWaterDrop(canalTrickleBus, now, freq, randRange(1.45, 1.75), dur, vol, pan);
  }

  // =========================================================================
  // Organic event scheduler (runs only for the active mood while enabled)
  // =========================================================================
  function startSchedulersForCurrentMood() {
    clearAllTimers();
    if (disposed || !enabled) return;

    if (currentTimeKey === 'pagi') {
      const loopBird = () => {
        if (disposed || !enabled || currentTimeKey !== 'pagi') return;
        triggerMorningBirdsong();
        scheduleTimeout(loopBird, randRange(4000, 9000));
      };
      // Gentle initial delay before first morning chirp
      scheduleTimeout(loopBird, randRange(1600, 3600));
    } else if (currentTimeKey === 'siang') {
      const loopFurin = () => {
        if (disposed || !enabled || currentTimeKey !== 'siang') return;
        triggerSummerFurin();
        scheduleTimeout(loopFurin, randRange(11000, 19000));
      };
      scheduleTimeout(loopFurin, randRange(3500, 7500));
    } else if (currentTimeKey === 'senja') {
      const loopDrip = () => {
        if (disposed || !enabled || currentTimeKey !== 'senja') return;
        triggerTwilightDrip();
        scheduleTimeout(loopDrip, randRange(600, 2100));
      };
      scheduleTimeout(loopDrip, randRange(400, 1200));
    } else if (currentTimeKey === 'malam') {
      const loopCanal = () => {
        if (disposed || !enabled || currentTimeKey !== 'malam') return;
        triggerCanalTrickleDrop();
        scheduleTimeout(loopCanal, randRange(1200, 3200));
      };
      scheduleTimeout(loopCanal, randRange(700, 1800));
    }
  }

  function applyLayerCrossfade(timeConstant = 0.65) {
    const now = audioCtx.currentTime;
    for (const key of TIME_KEYS) {
      const target = key === currentTimeKey ? 1.0 : 0.0;
      smoothParam(layerGains[key].gain, target, now, timeConstant);
    }
  }

  function applyMasterGain(timeConstant = 0.35) {
    const now = audioCtx.currentTime;
    const target = enabled ? masterVolume : 0.0;
    smoothParam(masterGain.gain, target, now, timeConstant);
  }

  // =========================================================================
  // Public API
  // =========================================================================
  function setTimeOfDay(key) {
    if (disposed) return;
    const normalized = normalizeTimeKey(key);
    if (!normalized) return;
    const changed = normalized !== currentTimeKey;
    currentTimeKey = normalized;
    // Crossfade smoothly (fast snap if currently muted so first enable starts clean)
    applyLayerCrossfade(enabled ? 0.65 : 0.05);
    if (changed && enabled) {
      startSchedulersForCurrentMood();
    }
  }

  function setEnabled(bool) {
    if (disposed) return;
    const next = Boolean(bool);
    const changed = next !== enabled;
    enabled = next;
    applyMasterGain(0.35);
    if (changed) {
      if (enabled) {
        startSchedulersForCurrentMood();
      } else {
        clearAllTimers();
      }
    }
  }

  function setVolume(v) {
    if (disposed) return;
    const num = Number(v);
    if (!Number.isFinite(num)) return;
    masterVolume = Math.max(0, Math.min(1, num));
    if (enabled) {
      applyMasterGain(0.12);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    enabled = false;
    clearAllTimers();

    for (const src of continuousSources) {
      try {
        src.stop();
      } catch {
        // Already stopped or context closed
      }
    }
    continuousSources.length = 0;

    for (const node of persistentNodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
    persistentNodes.length = 0;
  }

  return {
    setTimeOfDay,
    setEnabled,
    setVolume,
    dispose,
  };
}
