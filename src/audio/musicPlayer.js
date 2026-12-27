/**
 * Free-use Japanese BGM player using bundled CC BY 4.0 tracks by Kevin MacLeod (incompetech.com):
 * - "Senbazuru" (Koto, Flute, Cello, warm atmospheric Japanese soundscape)
 * - "Ishikari Lore" (Traditional Japanese Koto, Flute & Percussion)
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
  let volume = 0.48;

  const audio = new Audio();
  audio.preload = 'none';
  audio.loop = false;
  audio.volume = volume;
  audio.crossOrigin = 'anonymous';
  audio.src = JAPANESE_TRACKS[trackIndex].src;

  function notify() {
    if (onStateChange) {
      onStateChange({
        isPlaying,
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
  }

  notify();

  return {
    play,
    pause,
    toggle,
    nextTrack,
    setVolume,
    getState: () => ({ isPlaying, track: JAPANESE_TRACKS[trackIndex], trackIndex, volume }),
    dispose,
  };
}
