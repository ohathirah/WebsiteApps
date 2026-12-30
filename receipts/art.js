// Drawings and lettering for the page.
const SUN = `<svg class="sun" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="11" fill="#f2cf4f"/><g stroke="#f2cf4f" stroke-width="5" stroke-linecap="round">${
  [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M30 11V5" transform="rotate(${a} 30 30)"/>`).join('')}</g></svg>`;
const SPARK = `<svg class="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c1.2 7.5 4.5 10.8 12 12-7.5 1.2-10.8 4.5-12 12C10.8 16.5 7.5 13.2 0 12 7.5 10.8 10.8 7.5 12 0z" fill="#f2cf4f"/></svg>`;
const HEART = 'M0 6C-9-3-3-11 0-5 3-11 9-3 0 6z';

// One word per line, a few letters in pink. Screen readers get the plain name.
function lettering(name) {
  let n = 0;
  const words = name.split(/\s+/).filter(Boolean).map(w =>
    `<span>${[...w].map(c => ++n % 5 === 2 ? `<i>${esc(c)}</i>` : esc(c)).join('')}</span>`).join(' ');
  const long = Math.max(...name.split(/\s+/).map(w => [...w].length));
  return `<h1 aria-label="${esc(name)}" data-n="${Math.max(8, long)}"><span class="letters" aria-hidden="true">${words}</span></h1>`;
}

// A little receipt shop: striped awning, shelves of folders, receipts pinned to the wall.
const SCENE = (() => {
  const stripes = Array.from({ length: 10 }, (_, i) => {
    const x = i * 40, c = i % 2 ? '#fdf6e3' : '#eebf4a';
    return `<path d="M${x} 0h40v78a20 20 0 0 1-40 0z" fill="${c}"/>`;
  }).join('');
  const folder = (x, y, c, h = 46) => `<path d="M${x} ${y - h}h14l5 6h15v${h - 6}h-34z" fill="${c}"/>`;
  const slip = (x, y, h, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0h54v${h}l-6.75-7-6.75 7-6.75-7-6.75 7-6.75-7-6.75 7-6.75-7-6.75 7z" fill="#fffdf7"/>
    <g stroke="#70671c" stroke-width="3.5" stroke-linecap="round"><path d="M10 34h34M10 46h34M10 58h20"/><path d="M10 ${h - 22}h34" stroke-width="6"/></g>
    <path d="${HEART}" transform="translate(27 17) scale(1.3)" fill="#d48f88"/><circle cx="27" r="4" fill="#a58435"/></g>`;
  const heart = (x, y, s, c) => `<path d="${HEART}" transform="translate(${x} ${y}) scale(${s})" fill="${c}"/>`;
  return `<svg class="scene" viewBox="0 0 360 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="360" height="440" fill="#f8d9c4"/>
    ${heart(40, 150, 2, '#d48f88')}${heart(318, 262, 1.6, '#e9a24a')}${heart(28, 255, 1.3, '#f2cf4f')}${heart(182, 128, 1.5, '#d48f88')}
    <path d="M230 270V176a46 46 0 0 1 92 0v94z" fill="#70671c"/><path d="M240 270v-92a36 36 0 0 1 72 0v92z" fill="#fdf0c8"/>
    <path d="M240 222h72" stroke="#a58435" stroke-width="6"/>
    ${folder(246, 219, '#d48f88', 34)}${folder(279, 219, '#f2cf4f', 28)}${folder(246, 270, '#70671c', 36)}${folder(279, 270, '#f4b7b4', 40)}
    ${slip(66, 128, 124, -5)}${slip(138, 146, 100, 6)}
    <rect y="320" width="360" height="120" fill="#d48f88"/>
    <rect x="22" y="300" width="316" height="18" rx="9" fill="#a58435"/><path d="M58 318l-12 122M302 318l12 122" stroke="#a58435" stroke-width="11"/>
    ${folder(60, 300, '#70671c', 52)}${folder(98, 300, '#f2cf4f', 60)}${folder(136, 300, '#f4b7b4', 48)}
    <path d="M214 268h44v18a14 14 0 0 1-14 14h-16a14 14 0 0 1-14-14z" fill="#fffdf7"/><path d="M258 273h6a8 8 0 0 1 0 16h-7" fill="none" stroke="#fffdf7" stroke-width="5"/>${heart(236, 284, 1.1, '#d48f88')}
    ${stripes}<path d="M0 0h360v10H0z" fill="#a58435"/></svg>`;
})();
