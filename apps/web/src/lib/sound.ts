// Lightweight Web Audio API chimes for operational events (no external audio assets required)
let audioCtx: AudioContext | null = null;

export function isNotificationSoundEnabled(): boolean {
  try {
    return localStorage.getItem('rms_notif_sound') !== 'muted';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem('rms_notif_sound', enabled ? 'enabled' : 'muted');
  } catch {
    // ignore
  }
}

export function playNotificationChime(category: string): void {
  if (!isNotificationSoundEnabled() || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const playTone = (freq: number, startOffset: number, dur = 0.14) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.09, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur);
    };

    if (category === 'ASSISTANCE') {
      // Urgent double high chime for Call Waiter
      playTone(880, 0, 0.14);
      playTone(1046.5, 0.16, 0.18);
    } else if (category === 'WAITER') {
      // Bright triad for Food Ready
      playTone(659.25, 0, 0.12);
      playTone(783.99, 0.12, 0.16);
    } else if (category === 'BILLING' || category === 'PAYMENT') {
      // Crisp double chime for Bill / Payment
      playTone(587.33, 0, 0.12);
      playTone(880, 0.13, 0.18);
    } else {
      // Warm kitchen order chime
      playTone(523.25, 0, 0.14);
      playTone(659.25, 0.14, 0.18);
    }
  } catch {
    // Browser autoplay policy may block until first user gesture
  }
}
