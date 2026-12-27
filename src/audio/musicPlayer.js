/**
 * Free-use Japanese BGM + soft procedural Post-Rain Ambience player:
 * Bundled CC BY 4.0 tracks by Kevin MacLeod (incompetech.com):
 * - "Senbazuru" (Koto, Flute, Cello, warm atmospheric Japanese soundscape)
 * - "Ishikari Lore" (Traditional Japanese Koto, Flute & Percussion)
 * Plus a lightweight Web Audio pink-noise rain patter soundscape so the town sounds alive!
 */
export const JAPANESE_TRACKS = [
  {
    id: 'senbazuru',
    title: 'Senbazuru',
    artist: 'Kevin MacLeod (CC BY 4.0)',
    src: '/audio/senbazuru.mp3',
  },
  {
    id: 'ishikari',
    title: 'Ishikari Lore',
    artist: 'Kevin MacLeod (CC BY 4.0)',
    src: '/audio/ishikari-lore.mp3',
  },
];

export function createMusicPlayer(onStateChange) {
  let trackIndex = 0;
  let isPlaying = false;
  let rainEnabled = false;
  let volume = 0.48;

  const audio = new Audio();
  audio.preload = 'none';
  audio.loop = false;
  audio.volume = volume;
  audio.crossOrigin = 'anonymous';
  audio.src = JAPANESE_TRACKS[trackIndex].src;

  // Lightweight procedural Web Audio post-rain drizzle soundscape
  let audioCtx = null;
  let rainGain = null;

  function ensureRainAudio() {
    if (audioCtx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();

    // Generate 3-second seamless pink-ish rain noise buffer once
    const sampleRate = audioCtx.sampleRate;
    const len = sampleRate * 3;
    const buf = audioCtx.createBuffer(2, len, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
        data[i] = pink;
      }
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.45;

    rainGain = audioCtx.createGain();
    rainGain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(rainGain);
    rainGain.connect(audioCtx.destination);
    src.start();
  }

  function updateRainGain() {
    if (!audioCtx || !rainGain) return;
    const now = audioCtx.currentTime;
    rainGain.gain.cancelScheduledValues(now);
    rainGain.gain.setTargetAtTime(rainEnabled ? 0.22 : 0.0, now, 0.25);
  }

  function notify() {
    if (onStateChange) {
      onStateChange({
        isPlaying,
        rainEnabled,
        track: JAPANESE_TRACKS[trackIndex],
        trackIndex,
        volume,
      });
    }
  }

  audio.addEventListener('ended', () => {
    nextTrack(true);
  });

  audio.addEventListener('error', () => {
    isPlaying = false;
    notify();
  });

  async function play() {
    try {
      if (!audio.src || !audio.src.endsWith(JAPANESE_TRACKS[trackIndex].src)) {
        audio.src = JAPANESE_TRACKS[trackIndex].src;
      }
      audio.volume = volume;
      await audio.play();
      isPlaying = true;
      // Softly turn on gentle rain ambience alongside the music the first time!
      if (!rainEnabled) {
        rainEnabled = true;
        ensureRainAudio();
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        updateRainGain();
      }
      notify();
      return true;
    } catch {
      isPlaying = false;
      notify();
      return false;
    }
  }

  function pause() {
    audio.pause();
    isPlaying = false;
    notify();
  }

  async function toggle() {
    if (isPlaying) {
      pause();
      return false;
    }
    return play();
  }

  function toggleRain() {
    rainEnabled = !rainEnabled;
    if (rainEnabled) {
      ensureRainAudio();
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    }
    updateRainGain();
    notify();
    return rainEnabled;
  }

  async function nextTrack(forcePlay = false) {
    trackIndex = (trackIndex + 1) % JAPANESE_TRACKS.length;
    audio.src = JAPANESE_TRACKS[trackIndex].src;
    if (isPlaying || forcePlay) {
      await play();
    } else {
      notify();
    }
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    audio.volume = volume;
    notify();
  }

  function dispose() {
    audio.pause();
    audio.src = '';
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
  }

  notify();

  return {
    play,
    pause,
    toggle,
    toggleRain,
    nextTrack,
    setVolume,
    getState: () => ({ isPlaying, rainEnabled, track: JAPANESE_TRACKS[trackIndex], trackIndex, volume }),
    dispose,
  };
}
