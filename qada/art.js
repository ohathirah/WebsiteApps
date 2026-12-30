// Hand-drawn ceramics and flowers as inline SVG. Every piece is lit from the upper left.
const Art = (() => {
  let n = 0;
  const defs = `<svg width="0" height="0" class="defs" aria-hidden="true"><defs>
    <linearGradient id="gShade"><stop offset="0" stop-color="#5a2a1c" stop-opacity=".1"/><stop offset=".22" stop-color="#fff" stop-opacity=".34"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#5a2a1c" stop-opacity=".34"/></linearGradient>
    <linearGradient id="gFoot" x2="0" y2="1"><stop offset=".6" stop-color="#5a2a1c" stop-opacity="0"/><stop offset="1" stop-color="#5a2a1c" stop-opacity=".22"/></linearGradient>
    <linearGradient id="gLeaf" x2="1" y2="1"><stop offset="0" stop-color="#5f9458"/><stop offset="1" stop-color="#2f5f3c"/></linearGradient>
    <linearGradient id="gTulip" x2="1"><stop offset="0" stop-color="#d4574d"/><stop offset="1" stop-color="#9c2b36"/></linearGradient>
    <linearGradient id="gOrange" x2="1"><stop offset="0" stop-color="#f3b05a"/><stop offset="1" stop-color="#dc7f38"/></linearGradient>
    <radialGradient id="gGlow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient>
  </defs></svg>`;

  // A body in one colour, its pattern clipped to it, then light and shade on top.
  const body = (d, fill, pattern = '') => {
    const id = 'c' + n++;
    return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${fill}"/><g clip-path="url(#${id})">${pattern}</g><path d="${d}" fill="url(#gShade)"/><path d="${d}" fill="url(#gFoot)"/>`;
  };
  const shadow = (x, y, rx) => `<ellipse cx="${x + 8}" cy="${y}" rx="${rx}" ry="8" fill="#5a2a1c" opacity=".2"/>`;
  const flower = (x, y, r, petal, eye, petals = 5, turn = 0) => {
    let s = '';
    for (let i = 0; i < petals; i++) s += `<ellipse cx="0" cy="${-r * .58}" rx="${r * (petals > 6 ? .24 : .37)}" ry="${r * .46}" fill="${petal}" transform="rotate(${turn + i * 360 / petals})"/>`;
    return `<g transform="translate(${x} ${y})">${s}<circle r="${r * .27}" fill="${eye}"/></g>`;
  };
  const leaf = (x, y, len, turn, fill = 'url(#gLeaf)') => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 0C${-len * .34} ${-len * .3} ${-len * .26} ${-len * .75} 0 ${-len}C${len * .26} ${-len * .75} ${len * .34} ${-len * .3} 0 0Z" fill="${fill}"/><path d="M0 0V${-len * .8}" stroke="#fff" stroke-opacity=".25" stroke-width="1.5"/></g>`;
  const stem = (d, w = 4) => `<path d="${d}" fill="none" stroke="#3f7146" stroke-width="${w}" stroke-linecap="round"/>`;
  const tulip = (x, y, s, turn, fill = 'url(#gTulip)') => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M-17-34C-10-32-4-28 0-22C4-28 10-32 17-34C23-14 17 2 0 3C-17 2-23-14-17-34Z" fill="${fill}"/><path d="M0-42C11-29 12-10 0 3C-12-10-11-29 0-42Z" fill="${fill}"/><path d="M0-42C11-29 12-10 0 3C-12-10-11-29 0-42Z" fill="#fff" opacity=".16"/></g>`;
  const dots = (pts, r, c) => pts.map(([x, y, k = 1]) => `<ellipse cx="${x}" cy="${y}" rx="${r * k}" ry="${r}" fill="${c}"/>`).join('');
  const rim = (x, y, rx, ry, edge, inside) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${edge}"/><ellipse cx="${x}" cy="${y + 1}" rx="${rx - 5}" ry="${ry - 3}" fill="${inside}"/>`;
  const svg = (inner, box = '0 0 200 220') => `<svg viewBox="${box}" aria-hidden="true" focusable="false">${inner}</svg>`;

  // Subuh: gourd vase with a daisy
  const subuh = () => svg(shadow(100, 205, 56)
    + stem('M100 118C98 90 102 70 100 48') + leaf(100, 112, 50, -52) + leaf(101, 104, 46, 50)
    + flower(100, 42, 38, '#fffaf0', '#e3a93c', 8)
    + body('M84 112H116C116 122 120 126 132 129C164 138 164 205 122 205H78C36 205 36 138 68 129C80 126 84 122 84 112Z', '#f8ecd6',
      '<g fill="none" stroke="#b98d6a" stroke-opacity=".42" stroke-width="3"><path d="M88 126C64 146 66 188 84 206M112 126C136 146 134 188 116 206M100 126V206M76 128C40 148 44 188 62 206M124 128C160 148 156 188 138 206"/></g>')
    + rim(100, 112, 18, 5.5, '#fff6e6', '#9c7154'));

  // Zohor: sunny mug
  const zohor = () => svg(shadow(94, 199, 60)
    + '<path d="M140 106C182 96 184 168 138 166" fill="none" stroke="#dc9d33" stroke-width="13" stroke-linecap="round"/><path d="M142 102C176 96 180 140 162 156" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>'
    + body('M40 86H146L139 186C138 196 132 200 122 200H64C54 200 48 196 47 186Z', '#fbf0d9',
      dots([[58, 112, .7], [92, 106], [128, 116, .85], [73, 142, .9], [110, 146], [142, 150, .5], [54, 170, .5], [90, 180], [126, 180, .8]], 12, '#e5a534'))
    + rim(93, 86, 53, 13, '#e5a534', '#a9702a'));

  // Asar: garden cup
  const asar = () => svg(shadow(100, 204, 42)
    + body('M78 160H122L134 196C135 202 130 205 124 205H76C70 205 65 202 66 196Z', '#f9eed9', '<path d="M60 172H140V182H60ZM56 194H144V206H56Z" fill="#2f6b46"/>')
    + body('M42 76H158C158 132 146 166 116 168H84C54 166 42 132 42 76Z', '#f9eed9',
      '<path d="M36 146H164V158H36Z" fill="#d98d97"/>' + flower(66, 116, 21, '#2f6b46', '#e8b04a', 5, 10) + flower(104, 118, 23, '#2f6b46', '#e8b04a') + flower(143, 114, 20, '#2f6b46', '#e8b04a', 5, 30))
    + rim(100, 76, 58, 14, '#2f6b46', '#1d432e'));

  // Maghrib: petal candleholder, lit
  const maghrib = () => svg(shadow(100, 204, 48)
    + '<circle cx="100" cy="34" r="46" fill="url(#gGlow)"/><path d="M100 10C112 27 111 42 100 45C89 42 88 27 100 10Z" fill="#f0a63c"/><path d="M100 24C106 33 105 41 100 43C95 41 94 33 100 24Z" fill="#fff2bf"/><path d="M100 42V54" stroke="#5a2a1c" stroke-width="2.5"/>'
    + body('M89 53Q100 48 111 53V146H89Z', '#e98f86', '<path d="M84 74L116 60M84 96L116 82M84 118L116 104M84 140L116 126" stroke="#fff" stroke-opacity=".35" stroke-width="5"/>')
    + body('M88 158H112C112 178 122 188 142 196C146 202 140 205 134 205H66C60 205 54 202 58 196C78 188 88 178 88 158Z', '#7c2b3c')
    + body('M40 100C62 104 74 118 78 136C80 118 88 110 100 106C112 110 120 118 122 136C126 118 138 104 160 100C166 142 142 170 100 170C58 170 34 142 40 100Z', '#8b3042')
    + '<path d="M78 136C80 150 88 160 100 166C112 160 120 150 122 136" fill="none" stroke="#4f1826" stroke-opacity=".45" stroke-width="3"/>');

  // Isyak: mushroom lamp, glowing
  const isyak = () => svg(shadow(100, 204, 44) + '<circle cx="100" cy="112" r="92" fill="url(#gGlow)"/>'
    + body('M84 118H116C114 148 120 160 134 176C146 194 138 205 122 205H78C62 205 54 194 66 176C80 160 86 148 84 118Z', '#8b3042')
    + body('M26 112C26 64 58 34 100 34C142 34 174 64 174 112C174 126 140 132 100 132C60 132 26 126 26 112Z', '#fdf1d2',
      dots([[70, 62], [108, 52], [142, 74, .85], [48, 92, .75], [88, 90], [124, 98], [160, 104, .55], [66, 118], [104, 124], [144, 124, .9]], 9, '#e5a534'))
    + '<path d="M44 121C76 130 124 130 156 121" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>');

  // Hero: spotted jug of daisies, and a tulip mug
  const jug = () => svg(shadow(104, 292, 62)
    + stem('M104 150C100 110 84 90 72 72', 5) + stem('M108 150C112 110 128 84 142 62', 5)
    + leaf(100, 152, 92, -38) + leaf(110, 152, 96, 36) + leaf(105, 150, 104, -2) + leaf(98, 154, 66, -72) + leaf(116, 154, 66, 70)
    + flower(66, 62, 36, '#fffaf0', '#e3a93c', 5, 12) + flower(148, 52, 30, '#efa7a0', '#8b3042', 5, 30)
    + '<path d="M72 164C22 158 22 232 58 236" fill="none" stroke="#e8a69c" stroke-width="13" stroke-linecap="round"/>'
    + body('M72 146C92 154 118 154 146 138C140 158 138 166 146 184C178 214 168 294 122 294H88C40 294 32 214 66 184C76 168 76 160 72 146Z', '#f6cfc4',
      dots([[84, 176, .8], [118, 172], [66, 212, .8], [100, 208], [136, 212], [160, 236, .6], [54, 246, .6], [84, 246], [120, 250], [150, 268, .8], [68, 278, .8], [102, 284]], 11, '#d4695f')),
    '0 0 200 306');
  const tulipMug = () => svg(shadow(94, 199, 60)
    + '<path d="M140 106C182 96 184 168 138 166" fill="none" stroke="#f3e3c8" stroke-width="13" stroke-linecap="round"/>'
    + body('M40 86H146L139 186C138 196 132 200 122 200H64C54 200 48 196 47 186Z', '#fbf0d9', stem('M94 190V150', 5) + leaf(93, 190, 42, -42) + leaf(95, 190, 42, 42) + tulip(94, 156, 1.05, 0))
    + rim(93, 86, 53, 13, '#fff6e6', '#6f4030')
    + '<path d="M74 66C66 54 82 46 74 32M104 64C96 52 112 44 104 28" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>');

  // Green panel: vase of tulips
  const tulips = () => svg(shadow(100, 272, 50)
    + stem('M96 150C92 110 74 92 62 78', 5) + stem('M102 150V66', 5) + stem('M106 150C112 114 132 100 144 88', 5)
    + leaf(94, 154, 84, -28) + leaf(110, 154, 84, 30) + tulip(60, 80, 1, -24) + tulip(102, 62, 1.1, 2) + tulip(147, 88, .95, 26, 'url(#gOrange)')
    + body('M76 142H126C124 158 124 164 134 174C164 204 158 274 120 274H82C44 274 38 204 68 174C78 164 78 158 76 142Z', '#fbf0d9',
      flower(78, 200, 19, '#2f6b46', '#e8b04a') + flower(122, 212, 21, '#e5a534', '#8b3042', 5, 20) + flower(84, 248, 20, '#e5a534', '#8b3042', 5, 40) + flower(134, 256, 17, '#2f6b46', '#e8b04a') + flower(102, 172, 11, '#d4695f', '#fbf0d9'))
    + rim(101, 142, 25, 6.5, '#fff6e6', '#6f4030'), '0 0 200 284');

  const sprig = (petal, eye) => svg(stem('M30 210C44 150 60 110 84 62', 4) + leaf(42, 168, 62, 48) + leaf(54, 128, 56, -58) + leaf(68, 96, 44, 62) + flower(88, 48, 42, petal, eye, 5, 14), '0 0 140 214');
  const daisy = (petal = '#fffaf0', eye = '#e3a93c') => svg(flower(20, 20, 19, petal, eye), '0 0 40 40');
  const squiggle = '<svg class="squiggle" viewBox="0 0 64 10" aria-hidden="true"><path d="M2 6C8 0 12 0 17 5S27 10 32 5S42 0 47 5S57 10 62 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  return { defs, subuh, zohor, asar, maghrib, isyak, jug, tulipMug, tulips, sprig, daisy, squiggle };
})();
