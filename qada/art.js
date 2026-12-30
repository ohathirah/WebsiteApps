// Simple flat icons, one per prayer, drawn from where the sun or moon is at that time.
const Art = (() => {
  const svg = (inner, box = '0 0 100 100') => `<svg viewBox="${box}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const flower = (x, y, r, petal, eye, turn = 0) => {
    let s = '';
    for (let i = 0; i < 5; i++) s += `<ellipse cx="0" cy="${-r * .58}" rx="${r * .37}" ry="${r * .46}" fill="${petal}" transform="rotate(${turn + i * 72})"/>`;
    return `<g transform="translate(${x} ${y})">${s}<circle r="${r * .27}" fill="${eye}"/></g>`;
  };
  const rays = (x, y, from, to, turns, c) => `<g stroke="${c}" stroke-width="6" stroke-linecap="round">${turns.map(t => `<path d="M${x} ${y - from}V${y - to}" transform="rotate(${t} ${x} ${y})"/>`).join('')}</g>`;
  const line = (d, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`;

  const subuh = () => svg('<path d="M28 66A22 22 0 0 1 72 66Z" fill="#f2b63f"/>' + rays(50, 66, 32, 42, [-72, -36, 0, 36, 72], '#f2b63f') + line('M14 78H86', '#6f2838'));
  const zohor = () => svg('<circle cx="50" cy="50" r="19" fill="#e39a26"/>' + rays(50, 50, 29, 39, [0, 45, 90, 135, 180, 225, 270, 315], '#e39a26'));
  const asar = () => svg('<circle cx="62" cy="40" r="18" fill="#f2b63f"/>' + rays(62, 40, 26, 33, [-45, 0, 45, 90], '#f2b63f') + '<path d="M30 78A15 15 0 0 1 30 48A20 20 0 0 1 66 52A13.500 13.500 0 0 1 68 78Z" fill="#fff8ea"/>');
  const maghrib = () => svg('<path d="M24 56A26 26 0 0 1 76 56Z" fill="#cf5a45"/>' + line('M14 67H86', '#6f2838') + line('M28 79H72', '#6f2838') + line('M41 91H59', '#6f2838'));
  const isyak = () => svg('<path d="M58 18A34 34 0 1 0 82 66A28 28 0 0 1 58 18Z" fill="#fff3cf"/><g fill="#fff3cf"><circle cx="78" cy="28" r="4"/><circle cx="70" cy="46" r="3"/><circle cx="89" cy="46" r="2.500"/></g>');
  const beads = () => {
    let s = '<circle cx="50" cy="42" r="30" fill="none" stroke="#6f2838" stroke-width="2"/>';
    for (let i = 0; i < 14; i++) { const a = (i + .5) * Math.PI / 7; s += `<circle cx="${(50 + 30 * Math.sin(a)).toFixed(1)}" cy="${(42 - 30 * Math.cos(a)).toFixed(1)}" r="5.600" fill="${i % 2 ? '#6f2838' : '#eab54c'}"/>`; }
    return svg(s + '<path d="M50 72V82" stroke="#6f2838" stroke-width="3"/><path d="M46 80H54L57 98H43Z" fill="#cf6a59"/>');
  };
  const daisy = (petal = '#fffaf0', eye = '#e3a93c') => svg(flower(20, 20, 19, petal, eye), '0 0 40 40');
  const bloom = () => svg(flower(36, 36, 32, '#fffaf0', '#eab54c', 10) + flower(76, 74, 22, '#efa7a0', '#8b3042', 30));
  const bloomR = () => svg(flower(64, 64, 32, '#efa7a0', '#fdf5e3', 24) + flower(25, 28, 21, '#eab54c', '#8b3042'));
  const squiggle = '<svg class="squiggle" viewBox="0 0 64 10" aria-hidden="true"><path d="M2 6C8 0 12 0 17 5S27 10 32 5S42 0 47 5S57 10 62 4" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
  return { subuh, zohor, asar, maghrib, isyak, beads, bloom, bloomR, daisy, squiggle, pink: () => daisy('#d9776a', '#f2c15c'), daisyR: () => daisy('#ecb84f', '#a5493f') };
})();
