/* Sonucu hikâye boyutunda bir görsele çizer. Sayıları göstermez, günün oyununu bozmaz. */
(function () {
  'use strict';

  const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, "Segoe UI", Roboto, sans-serif';

  /** { title, score, percent, streak, challenge, slots, won } bilgisinden PNG üretir. */
  window.drawShareImage = function (card) {
    const W = 1080;
    const H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d');

    const fill = (style) => { c.fillStyle = style; };
    const text = (value, y, size, style, weight = 800) => {
      let px = size;
      do { c.font = `${weight} ${px}px ${FONT}`; px -= 4; } while (c.measureText(value).width > W - 160 && px > 24);
      fill(style);
      c.fillText(value, W / 2, y);
    };
    const glow = (x, y, color) => {
      const g = c.createRadialGradient(x, y, 0, x, y, 1200);
      g.addColorStop(0, color);
      g.addColorStop(1, 'transparent');
      fill(g);
      c.fillRect(0, 0, W, H);
    };

    const back = c.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, '#07071a');
    back.addColorStop(1, '#0d1230');
    fill(back);
    c.fillRect(0, 0, W, H);
    glow(0, 0, 'rgba(158,107,255,.42)');
    glow(W, H, 'rgba(77,148,255,.36)');

    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const brand = c.createLinearGradient(330, 0, 750, 0);
    brand.addColorStop(0, '#b98cff');
    brand.addColorStop(1, '#5c9dff');
    text('Sorted', 330, 150, brand);
    text(card.title, 420, 52, 'rgba(255,255,255,.75)', 600);
    text(card.score, 660, 210, card.won ? '#3de08f' : '#ffffff');
    if (card.streak) text(card.streak, 750, 46, '#ffcc59', 700);

    const top = 810;
    const gap = 14;
    const height = (720 - gap * (card.slots.length - 1)) / card.slots.length;
    card.slots.forEach((slot, i) => {
      fill(!slot ? 'rgba(255,255,255,.1)' : slot.correct ? '#3de08f' : '#ff5c6b');
      c.beginPath();
      const y = top + i * (height + gap);
      if (c.roundRect) c.roundRect(240, y, 600, height, 18);
      else c.rect(240, y, 600, height);
      c.fill();
    });

    text(card.challenge, 1660, 68, '#ffffff');
    if (card.url) text(card.url, 1740, 38, 'rgba(255,255,255,.65)', 600);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  };
})();
