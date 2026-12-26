/* Ekranlar ve oyun akışı. Kurallar game.js, metinler strings.js içindedir. */
(function () {
  'use strict';

  const G = window.Game;
  const $ = (selector, root = document) => root.querySelector(selector);
  const app = $('#app');
  const dialog = $('#dialog');

  // ---- Kayıt ----

  const KEYS = { stats: 'sorted.stats', language: 'sorted.language', sound: 'sorted.sound', rules: 'sorted.seenRules' };
  // Gizli pencerede veya dolu depoda oyun kayıtsız da çalışmalıdır.
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* kayıtsız devam */ } },
  };

  // ---- Durum ----

  let stats = G.normalizeStats(store.get(KEYS.stats));
  let language = store.get(KEYS.language);
  if (!(language in window.Strings.LANGUAGES)) language = /^tr\b/i.test(navigator.language || '') ? 'tr' : 'en';
  let t = window.Strings.translator(language);
  window.Sound.enabled = store.get(KEYS.sound) !== false;

  let screen = 'home'; // home | game | result
  let session = null;
  let day = null; // Günün Oyunu'nun günü; gece yarısı geçilse de oyun boyunca değişmez.
  let outcome = null;
  let message = 'msgStart';
  let lastMove = 0;
  let finishTimer = 0;
  let statsMode = 'classic';
  const today = () => G.dayOf(new Date());

  // ---- Çizim yardımcıları ----

  const ICONS = {
    home: '<path d="M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10"/>',
    help: '<path d="M7.6 8.3a4.5 4.5 0 1 1 6.6 4.2c-1.5.8-2.2 1.7-2.2 3.2M12 20v.1"/>',
    restart: '<path d="M5 12a7 7 0 1 0 2.2-5.1M7 3.5V7h3.5"/>',
    soundOn: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
    soundOff: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>',
    calendar: '<path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4"/>',
    classic: '<path d="m12 4 8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
    easy: '<path d="M5 19C4 10 9 5 19.5 4.5 20 14 15 19.5 7.5 16.5M5 19c2-5 5-7.5 9-9"/>',
    timed: '<path d="M12 6.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 10v3.7l2.3 1.5M9.5 3.5h5"/>',
    chart: '<path d="M5 19.5V13M12 19.5V5M19 19.5V9"/>',
    medal: '<path d="M12 9.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8.3 10.7 5 3.5h4.3L12 9.5l2.7-6H19l-3.3 7.2"/>',
    lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
    flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2C5.5 10.5 10 9 10.5 3.5c4 2 8 6.5 8 11.3C18.5 18.3 16 21 12 21"/>',
    trophy: '<path d="M8 4.5h8V10a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.7M16 6h3.5c0 3-1.5 4.5-3.7 4.7M12 14v5.5M8.5 19.5h7"/>',
    shield: '<path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2.2 2.2L15 10.2"/>',
    share: '<path d="M12 15V4M8 7.5 12 3.8l4 3.7M6 11.5H5v8.5h14v-8.5h-1"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    cross: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    next: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  };
  const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const mark = (slot) => (slot ? icon(slot.correct ? 'check' : 'cross') : '');
  const slotClass = (slot) => (!slot ? '' : slot.correct ? 'ok' : 'bad');
  const achievementName = (a) => t(a === 'perfect' ? 'perfectName' : a);
  const announce = (value) => { $('#live').textContent = value; };

  const soundButton = (className, withLabel) => {
    const label = t(window.Sound.enabled ? 'soundOn' : 'soundOff');
    return `<button class="${className}" data-act="sound" aria-label="${label}" title="${label}">
      ${icon(window.Sound.enabled ? 'soundOn' : 'soundOff')}${withLabel ? `<span>${label}</span>` : ''}</button>`;
  };

  function render() {
    document.documentElement.lang = language;
    document.body.dataset.screen = screen;
    app.innerHTML = { home: homeView, game: gameView, result: resultView }[screen]();
    updateCountdown();
    if (screen === 'game') updateGame();
  }

  // ---- Ana menü ----

  function dailyStatus(daily) {
    if (G.isFinished(daily)) return [t('dailyDone', G.correctCount(daily), daily.slots.length), t('viewResult')];
    return G.correctCount(daily) ? [t('dailyResume'), t('resume')] : [t('dailyDetail'), t('play')];
  }

  const streakBadge = (value) => (value > 0 ? `<span class="badge gold">${icon('flame')}${t('streak', value)}</span>` : '');

  function homeView() {
    const now = today();
    const daily = G.dailySession(stats, now);
    const [status, action] = dailyStatus(daily);
    const modeCard = (mode) => {
      const { best } = stats.modes[mode];
      const { slots } = G.MODES[mode];
      return `<button class="card mode ${mode}" data-act="play" data-mode="${mode}">
        <span class="tile">${icon(mode)}</span>
        <span class="mode-text"><strong>${t(mode)}</strong><span class="muted">${t(mode + 'Detail')}</span></span>
        <span class="mode-best"><span class="muted">${t('best')}</span><b>${best}/${slots}</b>
          <i class="bar"><i style="width:${(best * 100) / slots}%"></i></i></span>
      </button>`;
    };
    const totals = [[G.gamesPlayed(stats), 'games'],
      [Object.values(stats.modes).reduce((sum, mode) => sum + mode.wins, 0), 'perfect'],
      [G.currentStreak(stats, now), 'dayStreak']];

    return `<div class="home">
      <header class="brand">
        <div><h1>Sorted</h1><p class="muted">Blind Sort · ${t('tagline')}</p></div>
        <div class="segmented" role="group" aria-label="${t('language')}">
          ${Object.entries(window.Strings.LANGUAGES).map(([code, name]) =>
            `<button data-act="language" data-value="${code}" lang="${code}" aria-pressed="${code === language}">${name}</button>`).join('')}
        </div>
      </header>
      <button class="daily" data-act="play" data-mode="daily">
        <span class="daily-top">${icon('calendar')}${streakBadge(G.currentStreak(stats, now))}</span>
        <span class="daily-text"><strong>${t('daily')} <span class="day">#${now + 1}</span></strong><span>${status}</span>
          ${G.isFinished(daily) ? '<span class="countdown" id="countdown"></span>' : ''}
          <span class="pill">${action}</span></span>
        <span class="mini" aria-hidden="true">${daily.slots.map((slot) => `<i class="${slotClass(slot)}">${mark(slot)}</i>`).join('')}</span>
      </button>
      <div class="modes">${G.FREE_MODES.map(modeCard).join('')}</div>
      <button class="card overview" data-act="stats">
        <span class="overview-title">${icon('chart')}<strong>${t('stats')}</strong>
          <span class="muted">${t('achievements')}</span><b class="gold">${stats.achievements.length}/${G.ACHIEVEMENTS.length}</b>${icon('next')}</span>
        <span class="medals" aria-hidden="true">${G.ACHIEVEMENTS.map((a) =>
          `<i class="${stats.achievements.includes(a) ? 'gold' : ''}">${icon('medal')}</i>`).join('')}</span>
        <span class="totals">${totals.map(([value, key]) => `<span><b>${value}</b><span class="muted">${t(key)}</span></span>`).join('')}</span>
      </button>
      <nav class="links">
        <button class="card" data-act="rules">${icon('help')}<span>${t('howToPlay')}</span></button>
        ${soundButton('card', true)}
        <button class="card" data-act="privacy">${icon('shield')}<span>${t('privacy')}</span></button>
      </nav>
    </div>`;
  }

  /** Günün oyunu bittiyse yeni oyuna kalan süre; gece yarısı menüyü yeniler. */
  function updateCountdown() {
    const element = $('#countdown');
    if (!element) return;
    const now = new Date();
    const minutes = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 6e4);
    const pad = (value) => String(value).padStart(2, '0');
    element.textContent = t('dailyNext', `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  }
  let shownDay = today();
  setInterval(() => {
    if (screen === 'home' && today() !== shownDay) { shownDay = today(); render(); } else updateCountdown();
  }, 10000);

  // ---- Oyun ----

  function gameView() {
    const { seconds } = G.MODES[session.mode];
    return `<div class="game ${session.slots.length < 10 ? 'few' : ''}">
      <header class="bar-top">
        <button class="round" data-act="menu" aria-label="${t('menu')}" title="${t('menu')}">${icon('home')}</button>
        <h1>${t(session.mode)}${day === null ? '' : ` #${day + 1}`}</h1>
        <button class="round" data-act="rules" aria-label="${t('howToPlay')}" title="${t('howToPlay')}">${icon('help')}</button>
        ${soundButton('round', false)}
        ${session.mode === 'daily' ? '' : `<button class="round" data-act="restart" aria-label="${t('newGame')}" title="${t('newGame')}">${icon('restart')}</button>`}
      </header>
      <section class="card panel">
        <div class="number"><span class="label" id="number-label"></span><output id="number"></output></div>
        <div class="info">
          <p id="message"></p>
          <div class="scores"><span><span class="label">${t('correct')}</span><b class="green" id="score"></b></span>
            <span><span class="label">${t('best')}</span><b class="gold">${stats.modes[session.mode].best}/${session.slots.length}</b></span></div>
        </div>
        ${seconds ? '<div class="timer" id="timer" aria-hidden="true"><i></i></div>' : ''}
        <p class="keys muted">${t('keyboard')}</p>
      </section>
      <ol class="board" style="--count:${session.slots.length}">
        ${session.slots.map((_, i) => `<li><button class="slot" data-act="place" data-index="${i}">
          <span class="position">${i + 1}</span><span class="value"></span><span class="mark"></span></button></li>`).join('')}
      </ol>
    </div>`;
  }

  /** Yalnızca değişen yerleri günceller; böylece klavye odağı ve animasyonlar korunur. */
  function updateGame() {
    const number = G.currentNumber(session);
    const output = $('#number');
    $('#number-label').textContent = t(number === null ? 'gameOver' : 'nextNumber');
    // Oyun bitince son sayı ekranda kalır; yanıldıysa kırmızı görünür.
    const shown = String(session.sequence[Math.min(G.correctCount(session), session.sequence.length - 1)]);
    output.classList.toggle('lost', number === null && !G.isWon(session));
    if (output.textContent !== shown) {
      output.textContent = shown;
      output.classList.remove('pop');
      void output.offsetWidth; // animasyonu baştan başlatır
      output.classList.add('pop');
    }
    $('#message').textContent = t(message);
    $('#message').className = { msgCorrect: 'green', msgWon: 'green', msgLost: 'red', msgTimedOut: 'red', msgNoSlot: 'gold' }[message] || '';
    $('#score').textContent = `${G.correctCount(session)}/${session.slots.length}`;
    $('.board').classList.toggle('done', number === null);

    app.querySelectorAll('.slot').forEach((button, i) => {
      const slot = session.slots[i];
      const isConflict = session.mistake && session.mistake.otherIndex === i;
      button.className = `slot ${slotClass(slot)} ${isConflict ? 'conflict' : ''}`;
      button.setAttribute('aria-disabled', String(Boolean(slot) || number === null));
      const content = slot ? t(slot.correct ? 'boxCorrect' : 'boxWrong', slot.number) : t('empty');
      button.setAttribute('aria-label', `${t('box', i + 1)}: ${content}`);
      const value = $('.value', button);
      value.textContent = slot ? slot.number : '';
      // Fareyle üzerine gelince sayının nereye konacağını gösterir.
      value.dataset.ghost = slot || number === null ? '' : number;
      if (slot && !$('.mark', button).innerHTML) $('.mark', button).innerHTML = mark(slot);
    });
  }

  function start(mode) {
    clearTimeout(finishTimer);
    stopClock();
    // Başka sekmede oynanmış olabilir.
    stats = G.normalizeStats(store.get(KEYS.stats) || stats);
    day = mode === 'daily' ? today() : null;
    session = mode === 'daily' ? G.dailySession(stats, day) : G.createSession(mode);
    outcome = { newRecord: false, achievements: [] };
    message = 'msgStart';
    if (G.isFinished(session)) return show('result');
    if (!G.hasValidSlot(session)) message = 'msgNoSlot';
    show('game');
    window.Sound.play('start');
    announce(t('nextIs', G.currentNumber(session)));
    startClock();
  }

  function place(index) {
    // Çift dokunuş, henüz görülmemiş sayıyı yerleştirmesin.
    if (screen !== 'game' || dialog.open || performance.now() - lastMove < 280) return;
    if (!G.place(session, index)) return;
    lastMove = performance.now();
    if (session.mode === 'daily') {
      G.saveDailyMove(stats, day, index);
      store.set(KEYS.stats, stats);
    }
    const won = G.isWon(session);
    if (session.mistake) feedback('msgLost', 'lost', [60, 50, 90]);
    else if (won) feedback('msgWon', 'won', [30, 40, 30, 40, 60]);
    else feedback(G.hasValidSlot(session) ? 'msgCorrect' : 'msgNoSlot', 'correct', 18);
    if (G.isFinished(session)) finish();
    else startClock();
  }

  function feedback(newMessage, sound, vibration) {
    message = newMessage;
    updateGame();
    window.Sound.play(sound, G.correctCount(session));
    if (navigator.vibrate) navigator.vibrate(vibration);
    const number = G.currentNumber(session);
    announce(t(message) + (number === null ? '' : ' ' + t('nextIs', number)));
  }

  function finish() {
    stopClock();
    outcome = G.record(stats, session, day);
    store.set(KEYS.stats, stats);
    // Son hamle tahtada görülsün, sonra sonuç açılsın.
    finishTimer = setTimeout(() => { show('result'); if (G.isWon(session)) celebrate(); }, 1300);
  }

  // ---- Süre ----

  let clock = null; // { limit, left, end } – end null ise duraklatılmıştır.
  const clockLeft = () => Math.max(0, clock.end === null ? clock.left : clock.end - performance.now());

  function startClock() {
    stopClock();
    const { seconds } = G.MODES[session.mode];
    if (!seconds) return;
    clock = { limit: seconds * 1000, left: seconds * 1000, end: null, frame: 0, timeout: 0 };
    updateClockPause();
  }

  function haltClock() {
    cancelAnimationFrame(clock.frame);
    clearTimeout(clock.timeout);
  }

  function stopClock() {
    if (clock) haltClock();
    clock = null;
  }

  /** Sekme gizlenince veya bir pencere açılınca süre durur. */
  function updateClockPause() {
    if (!clock) return;
    const paused = document.hidden || dialog.open;
    if (paused && clock.end !== null) {
      clock.left = clockLeft();
      clock.end = null;
      haltClock();
    } else if (!paused && clock.end === null) {
      clock.end = performance.now() + clock.left;
      clock.timeout = setTimeout(timeUp, clock.left);
      drawClock();
    }
  }

  function drawClock() {
    const left = clockLeft();
    const bar = $('#timer');
    bar.firstElementChild.style.transform = `scaleX(${left / clock.limit})`;
    bar.classList.toggle('low', left < 2500);
    if (left > 0) clock.frame = requestAnimationFrame(drawClock);
  }

  function timeUp() {
    G.expire(session);
    feedback('msgTimedOut', 'lost', [60, 50, 90]);
    finish();
  }

  // ---- Sonuç ----

  function explanation() {
    const m = session.mistake;
    if (m) return t('explainMistake', m.number, m.index + 1, m.otherIndex + 1, m.otherNumber);
    if (session.timedOut) return t('explainTimeout', session.sequence[G.correctCount(session)]);
    return t('explainWon');
  }

  const statTile = ([value, key]) => `<div class="card stat"><b>${value}</b><span class="muted">${t(key)}</span></div>`;

  function resultView() {
    const won = G.isWon(session);
    const correct = G.correctCount(session);
    const count = session.slots.length;
    const percent = (correct * 100) / count;
    const mode = stats.modes[session.mode];
    const isDaily = session.mode === 'daily';
    const titleKey = won ? 'won' : session.timedOut ? 'msgTimedOut' : 'lost';
    const shareButton = `<button class="button ${isDaily ? 'primary' : ''}" data-act="share">${icon('share')}${t('share')}</button>`;

    return `<div class="result">
      <header class="result-head">
        <h1 class="${won ? 'green' : 'red'}" tabindex="-1">${t(titleKey)}</h1>
        <p class="muted">${explanation()}</p>
        <div class="badges">${outcome.newRecord ? `<span class="badge gold">${icon('trophy')}${t('newRecord')}</span>` : ''}
          ${isDaily ? streakBadge(G.currentStreak(stats, day)) : ''}</div>
        ${isDaily ? '<span class="muted countdown" id="countdown"></span>' : ''}
      </header>
      <div class="card ring-card">
        <div class="ring ${won ? 'won' : ''}" style="--value:${percent}">
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle cx="60" cy="60" r="52" pathLength="100"/></svg>
          <div><b>${t('percent', Math.round(percent))}</b><span class="muted">${t('correctOf', correct, count)}</span></div>
        </div>
      </div>
      <div class="stats-grid">${[[`${mode.best}/${count}`, 'best'], [mode.played, 'games'],
        [t('percent', G.average(stats, session.mode)), 'average'], [mode.wins, 'perfect']].map(statTile).join('')}</div>
      <ol class="card final" style="--count:${count}">
        ${session.slots.map((slot, i) => `<li class="${slotClass(slot)}"><span class="position">${i + 1}</span>
          <b>${slot ? slot.number : '–'}</b><span class="mark">${mark(slot)}</span></li>`).join('')}
      </ol>
      ${outcome.achievements.length ? `<ul class="card earned">${outcome.achievements.map(achievementRow).join('')}</ul>` : ''}
      <div class="actions">
        <button class="button" data-act="menu">${icon('home')}${t('menu')}</button>
        ${shareButton}
        ${isDaily ? '' : `<button class="button primary" data-act="replay">${icon('restart')}${t('playAgain')}</button>`}
      </div>
    </div>`;
  }

  function achievementRow(a) {
    const unlocked = stats.achievements.includes(a);
    return `<li class="${unlocked ? '' : 'locked'}"><span class="${unlocked ? 'gold' : 'muted'}">${icon(unlocked ? 'medal' : 'lock')}</span>
      <span><strong>${achievementName(a)}</strong><span class="muted">${t(a + 'Detail')}</span></span>
      <span class="sr-only">${t(unlocked ? 'unlocked' : 'locked')}</span></li>`;
  }

  function celebrate() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div');
    box.className = 'confetti';
    box.setAttribute('aria-hidden', 'true');
    const colors = ['#9e6bff', '#4d94ff', '#3de08f', '#ffcc59'];
    box.innerHTML = Array.from({ length: 60 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${colors[i % 4]};
      animation-delay:${Math.random() * 0.7}s;animation-duration:${2 + Math.random() * 1.6}s"></i>`).join('');
    document.body.append(box);
    setTimeout(() => box.remove(), 4500);
  }

  // ---- Paylaşma ----

  let shareData = null;

  function prepareShare() {
    const correct = G.correctCount(session);
    const count = session.slots.length;
    const won = G.isWon(session);
    const title = t(session.mode) + (day === null ? '' : ` #${day + 1}`);
    const isWeb = location.protocol.startsWith('http');
    const url = isWeb ? location.origin + location.pathname.replace(/index\.html$/, '') : '';
    const streak = day === null ? 0 : G.currentStreak(stats, day);
    const data = {
      text: `Sorted: Blind Sort · ${title}\n${correct}/${count} ${G.emojiSummary(session)}`,
      url, file: null,
    };
    shareData = data;
    // Görsel önceden hazırlanır; paylaşma penceresi dokunuştan hemen sonra açılmalıdır.
    data.ready = window.drawShareImage({
      title, won, score: `${correct}/${count}`, slots: session.slots,
      streak: streak > 0 ? t('streak', streak) : '', challenge: t(won ? 'challengeWon' : 'challenge'),
      url: url.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    }).then((blob) => { if (blob) data.file = new File([blob], 'sorted.png', { type: 'image/png' }); });
  }

  async function share() {
    const data = shareData;
    await data.ready;
    const text = data.url ? `${data.text}\n${data.url}` : data.text;
    const isTouch = matchMedia('(pointer: coarse)').matches;
    if (isTouch && data.file && navigator.canShare && navigator.canShare({ files: [data.file] })) {
      try {
        await navigator.share({ files: [data.file], text });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const image = data.file ? URL.createObjectURL(data.file) : '';
    openDialog(t('share'), `<p class="muted center">${t('shareHint')}</p>
      ${image ? `<img class="share-image" src="${image}" alt="">` : ''}
      <div class="dialog-actions">
        ${image ? `<a class="button primary" href="${image}" download="sorted.png">${t('download')}</a>` : ''}
        <button class="button" data-act="copy">${t('copy')}</button></div>`);
    if (image) dialog.addEventListener('close', () => URL.revokeObjectURL(image), { once: true });
    dialog.dataset.copy = text;
  }

  async function copyText(button) {
    let copied = true;
    try { await navigator.clipboard.writeText(dialog.dataset.copy); } catch { copied = false; }
    button.textContent = t(copied ? 'copied' : 'copyFailed');
    announce(button.textContent);
  }

  // ---- Pencereler ----

  function openDialog(title, body, className = '') {
    dialog.className = className;
    dialog.innerHTML = `<div class="dialog-body"><header><h2 id="dialog-title">${title}</h2>
      <button class="round" data-act="close" aria-label="${t('close')}">${icon('cross')}</button></header>${body}</div>`;
    if (!dialog.open) dialog.showModal();
    updateClockPause();
  }

  function closeDialog() {
    if (dialog.open) dialog.close();
    updateClockPause();
  }

  function rulesDialog() {
    openDialog(t('howToPlay'), `<ol class="rules">${[1, 2, 3, 4, 5].map((n) => `<li><span>${t('rule' + n)}</span></li>`).join('')}</ol>
      <p class="muted keys">${t('keyboard')}</p><button class="button primary" data-act="close">${t('close')}</button>`);
  }

  function privacyDialog() {
    openDialog(t('privacy'), `<p>${t('privacy1')}</p><p class="muted">${t('privacy2')}</p>
      <button class="button primary" data-act="close">${t('close')}</button>`);
  }

  function statsDialog() {
    const mode = stats.modes[statsMode];
    const { slots } = G.MODES[statsMode];
    const highest = Math.max(1, ...Object.values(mode.distribution));
    const tiles = [[mode.played, 'games'], [`${mode.best}/${slots}`, 'best'],
      [t('percent', G.average(stats, statsMode)), 'average'], [mode.wins, 'perfect']];
    if (statsMode === 'daily') tiles.push([G.currentStreak(stats, today()), 'dayStreak'], [stats.bestStreak, 'bestStreak']);

    openDialog(t('stats'), `<div class="segmented wide" role="group">${[...G.FREE_MODES, 'daily'].map((m) =>
        `<button data-act="stats-mode" data-value="${m}" aria-pressed="${m === statsMode}">${t(m)}</button>`).join('')}</div>
      <div class="stats-grid four">${tiles.map(statTile).join('')}</div>
      <section class="card chart"><h3>${t('distribution')}</h3><ul>${Array.from({ length: slots + 1 }, (_, i) => {
        const games = mode.distribution[i] || 0;
        return `<li aria-label="${t('distributionBar', i, games)}"><b>${games || ''}</b>
          <i class="${i === slots ? 'full' : ''}" style="height:${games ? Math.max(6, (games * 100) / highest) : 3}%"></i><span>${i}</span></li>`;
      }).join('')}</ul></section>
      <section class="card"><h3>${t('achievements')} <b class="gold">${stats.achievements.length}/${G.ACHIEVEMENTS.length}</b></h3>
        <ul class="achievements">${G.ACHIEVEMENTS.map(achievementRow).join('')}</ul></section>`, 'large');
  }

  function confirmDialog(title, action, act) {
    openDialog(title, `<p class="muted center">${t('progressLost')}</p><div class="dialog-actions">
      <button class="button" data-act="close">${t('cancel')}</button>
      <button class="button danger" data-act="${act}">${action}</button></div>`, 'small');
  }

  // ---- Gezinme ----

  function show(next) {
    const wasHome = screen === 'home';
    screen = next;
    // Telefonun geri tuşu siteden çıkmak yerine ana menüye dönsün.
    if (wasHome && next !== 'home') history.pushState({ playing: true }, '');
    shownDay = today();
    document.querySelectorAll('.confetti').forEach((box) => box.remove());
    render();
    window.scrollTo(0, 0);
    if (next === 'result') {
      prepareShare();
      $('.result h1').focus({ preventScroll: true });
      announce(`${$('.result h1').textContent} ${t('correctOf', G.correctCount(session), session.slots.length)}`);
    }
  }

  /** Günün Oyunu kaydedilir; diğer modlarda yarım oyun silineceği için sorulur. */
  const hasUnsavedProgress = () => screen === 'game' && session.mode !== 'daily' && !G.isFinished(session) && G.correctCount(session) > 0;

  function goHome() {
    clearTimeout(finishTimer);
    stopClock();
    closeDialog();
    if (history.state && history.state.playing) history.back();
    else show('home');
  }

  let leaving = false; // onaylanmış çıkış yeniden sorulmaz
  addEventListener('popstate', () => {
    if (screen === 'home') return;
    if (hasUnsavedProgress() && !leaving) {
      history.pushState({ playing: true }, '');
      confirmDialog(t('leaveTitle'), t('leave'), 'leave');
      return;
    }
    leaving = false;
    clearTimeout(finishTimer);
    stopClock();
    closeDialog();
    show('home');
  });

  // ---- Olaylar ----

  const ACTIONS = {
    play: (el) => start(el.dataset.mode),
    replay: () => start(session.mode),
    place: (el) => place(Number(el.dataset.index)),
    menu: () => (hasUnsavedProgress() ? confirmDialog(t('leaveTitle'), t('leave'), 'leave') : goHome()),
    leave: () => { leaving = true; goHome(); },
    restart: () => {
      if (G.isFinished(session)) return;
      if (hasUnsavedProgress()) confirmDialog(t('restartTitle'), t('newGame'), 'restart-confirmed');
      else start(session.mode);
    },
    'restart-confirmed': () => { closeDialog(); start(session.mode); },
    rules: rulesDialog,
    privacy: privacyDialog,
    stats: statsDialog,
    'stats-mode': (el) => {
      statsMode = el.dataset.value;
      statsDialog();
      $(`[data-value="${statsMode}"]`, dialog).focus();
    },
    share,
    copy: copyText,
    close: closeDialog,
    language: (el) => {
      language = el.dataset.value;
      t = window.Strings.translator(language);
      store.set(KEYS.language, language);
      render();
      $(`[data-act="language"][data-value="${language}"]`).focus();
    },
    sound: (el) => {
      window.Sound.enabled = !window.Sound.enabled;
      store.set(KEYS.sound, window.Sound.enabled);
      window.Sound.play('start');
      el.outerHTML = soundButton(el.className, Boolean($('span', el)));
      $('[data-act="sound"]').focus();
    },
  };

  document.addEventListener('click', (event) => {
    if (event.target === dialog) { closeDialog(); return; } // pencerenin dışına tıklandı
    const element = event.target.closest('[data-act]');
    if (element) ACTIONS[element.dataset.act](element);
  });

  document.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || dialog.open) return;
    if (screen === 'game' && /^[0-9]$/.test(event.key)) place(event.key === '0' ? 9 : Number(event.key) - 1);
  });

  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeDialog(); }); // Esc
  dialog.addEventListener('close', updateClockPause);
  document.addEventListener('visibilitychange', updateClockPause);
  // Başka sekmede oynanınca menüdeki sonuçlar güncellensin.
  addEventListener('storage', (event) => {
    if (event.key !== KEYS.stats || screen !== 'home') return;
    stats = G.normalizeStats(store.get(KEYS.stats));
    render();
  });

  // ---- Açılış ----

  if (history.state) history.replaceState(null, '');
  render();
  if (!store.get(KEYS.rules)) {
    store.set(KEYS.rules, true);
    rulesDialog();
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* çevrimdışı destek olmadan devam */ });
  }
})();
