/* Oyunun kuralları, günün sayıları ve istatistikler. Arayüzden bağımsızdır; Node ile test edilir. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Game = factory();
})(this, function () {
  'use strict';

  const MAX_NUMBER = 50;
  /* seconds: her sayı için düşünme süresi. Anahtarlar kayıtlarda kullanılır, değiştirilmemeli. */
  const MODES = {
    daily: { slots: 10 },
    classic: { slots: 10 },
    easy: { slots: 6 },
    timed: { slots: 10, seconds: 7 },
  };
  const FREE_MODES = ['classic', 'easy', 'timed'];
  const ACHIEVEMENTS = ['sevenCorrect', 'nineCorrect', 'perfect', 'easyPerfect', 'timedPerfect',
    'dailyPerfect', 'dailyStreak3', 'dailyStreak7', 'tenGames', 'hundredGames'];

  const allNumbers = () => Array.from({ length: MAX_NUMBER }, (_, i) => i + 1);

  /** İlk `count` elemanı karıştırır; `below(n)` 0..n-1 arasında tam sayı verir. */
  function draw(count, below) {
    const numbers = allNumbers();
    for (let i = 0; i < count; i++) {
      const j = i + below(numbers.length - i);
      [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
    }
    return numbers.slice(0, count);
  }

  // ---- Günün Oyunu ----

  /** 1 Aralık 2026'dan bu yana geçen gün (cihazın yerel gününe göre). */
  function dayOf(date) {
    return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2026, 11, 1)) / 864e5);
  }

  /** SplitMix64: aynı gün her cihazda aynı sayıları üretir. Yayından sonra değiştirilmemeli. */
  function dailySequence(day) {
    const u64 = (value) => BigInt.asUintN(64, value);
    let state = u64(BigInt(day) * 0x2545F4914F6CDD1Dn);
    const next = () => {
      state = u64(state + 0x9E3779B97F4A7C15n);
      let value = state;
      value = u64((value ^ (value >> 30n)) * 0xBF58476D1CE4E5B9n);
      value = u64((value ^ (value >> 27n)) * 0x94D049BB133111EBn);
      return value ^ (value >> 31n);
    };
    return draw(MODES.daily.slots, (n) => Number(next() % BigInt(n)));
  }

  // ---- Tek bir tur ----

  /** slots: boş kutu null, dolu kutu { number, correct }. */
  function createSession(mode, sequence) {
    const count = MODES[mode].slots;
    return {
      mode,
      sequence: sequence || draw(count, (n) => Math.floor(Math.random() * n)),
      slots: Array(count).fill(null),
      mistake: null,
      timedOut: false,
    };
  }

  const correctCount = (s) => s.slots.filter((slot) => slot && slot.correct).length;
  const isWon = (s) => correctCount(s) === s.slots.length;
  const isFinished = (s) => Boolean(s.mistake) || s.timedOut || isWon(s);
  const currentNumber = (s) => (isFinished(s) ? null : s.sequence[correctCount(s)]);

  /** Sayı bu kutuya konursa sırayı bozan en yakın dolu kutu; yoksa -1. */
  function conflict(s, number, index) {
    let nearest = -1;
    s.slots.forEach((slot, other) => {
      if (!slot || other === index) return;
      const breaks = other < index ? slot.number > number : slot.number < number;
      if (breaks && (nearest < 0 || Math.abs(other - index) < Math.abs(nearest - index))) nearest = other;
    });
    return nearest;
  }

  function hasValidSlot(s) {
    const number = currentNumber(s);
    return number !== null && s.slots.some((slot, i) => !slot && conflict(s, number, i) < 0);
  }

  /** Sıradaki sayıyı kutuya kilitler. Dolu kutuda veya biten oyunda false döner. */
  function place(s, index) {
    const number = currentNumber(s);
    if (number === null || s.slots[index] !== null) return false;
    const other = conflict(s, number, index);
    if (other >= 0) s.mistake = { number, index, otherNumber: s.slots[other].number, otherIndex: other };
    s.slots[index] = { number, correct: other < 0 };
    return true;
  }

  function expire(s) {
    if (!isFinished(s)) s.timedOut = true;
  }

  // ---- İstatistik ----

  const emptyMode = () => ({ best: 0, played: 0, wins: 0, distribution: {} });

  function emptyStats() {
    return {
      modes: Object.fromEntries(Object.keys(MODES).map((mode) => [mode, emptyMode()])),
      achievements: [], daily: null, lastDailyDay: null, streak: 0, bestStreak: 0,
    };
  }

  /** Kayıttan gelen veriyi doğrular; bozuk alanları sıfırlar. */
  function normalizeStats(raw) {
    const stats = emptyStats();
    if (!raw || typeof raw !== 'object') return stats;
    const whole = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);
    for (const mode of Object.keys(MODES)) {
      const saved = (raw.modes && raw.modes[mode]) || {};
      const target = stats.modes[mode];
      target.best = Math.min(whole(saved.best), MODES[mode].slots);
      target.played = whole(saved.played);
      target.wins = whole(saved.wins);
      for (let i = 0; i <= MODES[mode].slots; i++) {
        const games = whole(saved.distribution && saved.distribution[i]);
        if (games) target.distribution[i] = games;
      }
    }
    if (Array.isArray(raw.achievements)) stats.achievements = ACHIEVEMENTS.filter((a) => raw.achievements.includes(a));
    if (raw.daily && Number.isInteger(raw.daily.day) && Array.isArray(raw.daily.moves)) {
      stats.daily = { day: raw.daily.day, moves: raw.daily.moves.filter((m) => whole(m) === m && m < MODES.daily.slots) };
    }
    stats.lastDailyDay = Number.isInteger(raw.lastDailyDay) ? raw.lastDailyDay : null;
    stats.streak = whole(raw.streak);
    stats.bestStreak = whole(raw.bestStreak);
    return stats;
  }

  const gamesPlayed = (stats) => Object.values(stats.modes).reduce((sum, mode) => sum + mode.played, 0);

  function average(stats, mode) {
    const { played, distribution } = stats.modes[mode];
    if (!played) return 0;
    const total = Object.entries(distribution).reduce((sum, [correct, games]) => sum + correct * games, 0);
    return Math.round((total * 100) / (played * MODES[mode].slots));
  }

  /** O günün oyunu; başlanmışsa kaldığı yerden, bitmişse son haliyle. */
  function dailySession(stats, day) {
    const session = createSession('daily', dailySequence(day));
    if (stats.daily && stats.daily.day === day) stats.daily.moves.forEach((index) => place(session, index));
    return session;
  }

  function saveDailyMove(stats, day, index) {
    if (!stats.daily || stats.daily.day !== day) stats.daily = { day, moves: [] };
    stats.daily.moves.push(index);
  }

  /** Bugün veya dün oynandıysa süren seri; aksi halde 0. */
  const currentStreak = (stats, day) => (stats.lastDailyDay !== null && stats.lastDailyDay >= day - 1 ? stats.streak : 0);

  /** Biten oyunu işler; Günün Oyunu bir gün için yalnızca bir kez sayılır. */
  function record(stats, session, day) {
    const none = { newRecord: false, achievements: [] };
    if (!isFinished(session)) return none;
    const isDaily = session.mode === 'daily';
    if (isDaily && stats.lastDailyDay === day) return none;

    const mode = stats.modes[session.mode];
    const correct = correctCount(session);
    const newRecord = correct > mode.best;
    mode.best = Math.max(mode.best, correct);
    mode.played += 1;
    mode.wins += isWon(session) ? 1 : 0;
    mode.distribution[correct] = (mode.distribution[correct] || 0) + 1;

    if (isDaily) {
      stats.streak = stats.lastDailyDay === day - 1 ? stats.streak + 1 : 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
      stats.lastDailyDay = day;
    }

    const ten = session.slots.length === 10;
    const won = isWon(session);
    const earned = {
      sevenCorrect: ten && correct >= 7,
      nineCorrect: ten && correct >= 9,
      perfect: ten && won,
      easyPerfect: session.mode === 'easy' && won,
      timedPerfect: session.mode === 'timed' && won,
      dailyPerfect: isDaily && won,
      dailyStreak3: stats.streak >= 3,
      dailyStreak7: stats.streak >= 7,
      tenGames: gamesPlayed(stats) >= 10,
      hundredGames: gamesPlayed(stats) >= 100,
    };
    const achievements = ACHIEVEMENTS.filter((a) => earned[a] && !stats.achievements.includes(a));
    stats.achievements.push(...achievements);
    return { newRecord, achievements };
  }

  const emojiSummary = (s) => s.slots.map((slot) => (!slot ? '⬜' : slot.correct ? '🟩' : '🟥')).join('');

  return {
    MODES, FREE_MODES, ACHIEVEMENTS, dayOf, dailySequence, createSession, correctCount, isWon, isFinished,
    currentNumber, hasValidSlot, place, expire, emptyStats, normalizeStats, gamesPlayed, average, dailySession,
    saveDailyMove, currentStreak, record, emojiSummary,
  };
});
