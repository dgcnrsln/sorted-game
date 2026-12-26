/* Kısa sesler Web Audio ile notalardan üretilir; ses dosyası yoktur. */
(function () {
  'use strict';

  // [Do5'ten yarım ses farkı, başlangıç (sn), süre (sn)]
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  const EFFECTS = {
    start: () => [[0, 0, 0.12], [7, 0.08, 0.2]],
    correct: (count) => [[SCALE[Math.min(Math.max(count - 1, 0), SCALE.length - 1)], 0, 0.28]],
    lost: () => [[-5, 0, 0.22], [-9, 0.16, 0.24], [-14, 0.32, 0.5]],
    won: () => [[0, 0, 0.3], [4, 0.11, 0.3], [7, 0.22, 0.3], [12, 0.33, 0.3], [16, 0.44, 0.7], [19, 0.44, 0.7]],
  };
  let context = null;

  function tone(frequency, start, duration, volume) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  window.Sound = {
    enabled: true,
    /** Tarayıcılar sesi ancak kullanıcı dokununca açar; bu yüzden ilk çağrıda kurulur. */
    async play(name, count) {
      if (!this.enabled) return;
      try {
        if (!context) {
          // iPhone'da sessiz anahtar açıkken de duyulsun.
          if (navigator.audioSession) navigator.audioSession.type = 'playback';
          context = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (context.state !== 'running') await context.resume();
        for (const [semitones, delay, duration] of EFFECTS[name](count)) {
          const frequency = 523.25 * 2 ** (semitones / 12);
          tone(frequency, context.currentTime + delay, duration, 0.22);
          tone(frequency * 2, context.currentTime + delay, duration, 0.05);
        }
      } catch (error) {
        console.warn('Ses çalınamadı:', error);
      }
    },
  };
})();
