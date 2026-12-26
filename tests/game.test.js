const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../js/game.js');
const { TEXT, translator } = require('../js/strings.js');

const NUMBERS = [24, 7, 41, 15, 33, 46, 3, 20, 28, 37];
const SOLUTION = [4, 1, 8, 2, 6, 9, 0, 3, 5, 7];
const play = (moves, mode = 'classic', sequence = NUMBERS) => {
  const s = G.createSession(mode, sequence);
  moves.forEach((i) => G.place(s, i));
  return s;
};
const solve = (sequence) => sequence.map((n) => [...sequence].sort((a, b) => a - b).indexOf(n));

test('rastgele oyunlar tekrarsız ve 1-50 arasındadır', () => {
  for (const mode of Object.keys(G.MODES)) for (let i = 0; i < 200; i++) {
    const { sequence } = G.createSession(mode);
    assert.equal(sequence.length, G.MODES[mode].slots);
    assert.equal(new Set(sequence).size, sequence.length);
    assert.ok(sequence.every((n) => n >= 1 && n <= 50));
  }
});

test('doğru çözüm kazandırır', () => {
  const s = play(SOLUTION);
  assert.ok(G.isWon(s) && G.isFinished(s));
  assert.equal(G.currentNumber(s), null);
  assert.equal(G.place(s, 0), false);
});

test('sırayı bozan ilk hamle oyunu bitirir ve en yakın çelişkiyi gösterir', () => {
  const s = play([4, 1, 5, 6]);
  assert.deepEqual(s.mistake, { number: 15, index: 6, otherNumber: 41, otherIndex: 5 });
  assert.equal(G.correctCount(s), 3);
  assert.ok(G.isFinished(s) && !G.isWon(s));
});

test('dolu veya olmayan kutu hamle sayılmaz', () => {
  const s = play([4]);
  assert.equal(G.place(s, 4), false);
  assert.equal(G.place(s, 10), false);
  assert.equal(G.place(s, -1), false);
  assert.equal(G.currentNumber(s), 7);
});

test('uygun kutu kalmadığı anlaşılır', () => {
  assert.equal(G.hasValidSlot(play([0])), false);
  assert.equal(G.hasValidSlot(play([4])), true);
});

test('süre dolunca oyun biter', () => {
  const s = play([4], 'timed');
  G.expire(s);
  assert.ok(G.isFinished(s) && !G.isWon(s));
});

test('günün sayıları sabittir, günler farklıdır', () => {
  const seen = new Set();
  for (let day = -5; day < 400; day++) {
    const sequence = G.dailySequence(day);
    assert.deepEqual(sequence, G.dailySequence(day));
    assert.equal(new Set(sequence).size, 10);
    seen.add(sequence.join());
  }
  assert.equal(seen.size, 405);
});

test('gün yerel gece yarısında değişir', () => {
  assert.equal(G.dayOf(new Date(2026, 11, 1, 0, 0)), 0);
  assert.equal(G.dayOf(new Date(2026, 11, 1, 23, 59)), 0);
  assert.equal(G.dayOf(new Date(2026, 11, 26)), 25);
  assert.equal(G.dayOf(new Date(2027, 6, 1, 12)), 212);
});

test('günün oyunu kaldığı yerden sürer, günde bir kez sayılır', () => {
  const stats = G.emptyStats();
  const solution = solve(G.dailySequence(3));
  solution.slice(0, 4).forEach((i) => G.saveDailyMove(stats, 3, i));
  const restored = G.normalizeStats(JSON.parse(JSON.stringify(stats)));
  const s = G.dailySession(restored, 3);
  assert.equal(G.correctCount(s), 4);
  assert.equal(G.correctCount(G.dailySession(restored, 4)), 0);
  solution.slice(4).forEach((i) => G.place(s, i));
  assert.ok(G.record(restored, s, 3).newRecord);
  G.record(restored, s, 3);
  assert.equal(restored.modes.daily.played, 1);
});

test('gün serisi artar, ara verince sıfırlanır', () => {
  const stats = G.emptyStats();
  const finish = (day) => G.record(stats, play(solve(G.dailySequence(day)), 'daily', G.dailySequence(day)), day);
  finish(0); finish(1);
  assert.ok(finish(2).achievements.includes('dailyStreak3'));
  assert.equal(G.currentStreak(stats, 3), 3);
  assert.equal(G.currentStreak(stats, 4), 0);
  finish(5);
  assert.deepEqual([stats.streak, stats.bestStreak], [1, 3]);
});

test('rekor, ortalama ve başarımlar', () => {
  const stats = G.emptyStats();
  assert.equal(G.record(stats, play([4])).newRecord, false); // bitmemiş oyun
  assert.equal(G.gamesPlayed(stats), 0);
  assert.equal(G.record(stats, play([4, 1, 5, 6])).newRecord, true);
  const won = G.record(stats, play(SOLUTION));
  assert.deepEqual(won.achievements, ['sevenCorrect', 'nineCorrect', 'perfect']);
  assert.equal(G.record(stats, play(SOLUTION)).newRecord, false);
  assert.equal(stats.modes.classic.best, 10);
  assert.equal(G.average(stats, 'classic'), 77);
  assert.equal(G.average(stats, 'easy'), 0);
});

test('bozuk kayıt oyunu çökertmez', () => {
  for (const raw of [null, 5, 'x', [], { modes: 3 }, { modes: { classic: { best: '<b>', played: -1 } }, daily: { day: 1, moves: [99, 'a', 2] }, achievements: ['yok'] }]) {
    const stats = G.normalizeStats(raw);
    assert.equal(stats.modes.classic.best, 0);
    assert.deepEqual(stats.achievements, []);
    G.dailySession(stats, 1);
  }
});

test('özet sayıları göstermez', () => {
  assert.equal(G.emojiSummary(play([4, 1, 5, 6])), '⬜🟩⬜⬜🟩🟩🟥⬜⬜⬜');
});

test('bütün metinlerin iki dili ve aynı yer tutucuları vardır', () => {
  for (const [key, pair] of Object.entries(TEXT)) {
    assert.equal(pair.length, 2, key);
    const holes = pair.map((s) => (s.match(/\{\d\}/g) || []).sort().join());
    assert.ok(pair.every(Boolean) && holes[0] === holes[1], key);
  }
  assert.equal(translator('tr')('correctOf', 3, 10), '3/10 doğru');
});
