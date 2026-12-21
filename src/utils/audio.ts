/**
 * Web Audio API synthesizer for GameNet alerts.
 * Works 100% offline without external audio files.
 */

export type AlarmSoundType = 'classic' | 'retro' | 'siren' | 'digital' | 'cosmic' | 'custom';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export function playSynthesizedAlarm(type: AlarmSoundType = 'classic', volume: number = 0.8) {
  try {
    if (type === 'custom') {
      const customAudio = localStorage.getItem('gamenet_custom_sound');
      if (customAudio && customAudio.startsWith('data:audio')) {
        const audio = new Audio(customAudio);
        audio.volume = Math.max(0, Math.min(1, volume));
        audio.play().catch(() => playNativeTone('classic', volume));
        return;
      }
      playNativeTone('classic', volume);
      return;
    }
    playNativeTone(type, volume);
  } catch (err) {
    console.error('Audio play error:', err);
  }
}

function playNativeTone(type: Exclude<AlarmSoundType, 'custom'>, volume: number) {
  const ctx = getAudioContext();
  const now = ctx.currentTime;

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(volume, now);
  masterGain.connect(ctx.destination);

  switch (type) {
    case 'classic': {
      // Pleasant dual chime (Ding-Dong / Marimba style)
      const freqs = [587.33, 880, 1174.66]; // D5, A5, D6
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.18);

        gain.gain.setValueAtTime(0, now + idx * 0.18);
        gain.gain.linearRampToValueAtTime(0.4, now + idx * 0.18 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.8);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now + idx * 0.18);
        osc.stop(now + idx * 0.18 + 0.85);
      });
      break;
    }

    case 'retro': {
      // 8-bit arcade arpeggio
      const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        gain.gain.setValueAtTime(0.2, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.08 + 0.12);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.13);
      });
      break;
    }

    case 'siren': {
      // High-priority 2-second siren sweep (4 cycles)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';

      // Sweep frequency up and down over 2.0 seconds
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.linearRampToValueAtTime(1200, now + 0.25);
      osc.frequency.linearRampToValueAtTime(600, now + 0.5);
      osc.frequency.linearRampToValueAtTime(1200, now + 0.75);
      osc.frequency.linearRampToValueAtTime(600, now + 1.0);
      osc.frequency.linearRampToValueAtTime(1200, now + 1.25);
      osc.frequency.linearRampToValueAtTime(600, now + 1.5);
      osc.frequency.linearRampToValueAtTime(1200, now + 1.75);
      osc.frequency.linearRampToValueAtTime(600, now + 2.0);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.setValueAtTime(0.3, now + 1.85);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + 2.02);
      break;
    }

    case 'digital': {
      // Modern high-tech double beep
      [0, 0.2, 0.4].forEach((timeOffset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1760, now + timeOffset); // A6

        gain.gain.setValueAtTime(0, now + timeOffset);
        gain.gain.linearRampToValueAtTime(0.35, now + timeOffset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + timeOffset + 0.12);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now + timeOffset);
        osc.stop(now + timeOffset + 0.13);
      });
      break;
    }

    case 'cosmic': {
      // Ambient spatial sci-fi chord
      const freqs = [220, 277.18, 329.63, 440, 659.25];
      freqs.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 1.45);
      });
      break;
    }
  }
}
