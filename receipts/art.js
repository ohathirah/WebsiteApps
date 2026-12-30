// Lettering for the page.
const SPARK = `<svg class="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c1.2 7.5 4.5 10.8 12 12-7.5 1.2-10.8 4.5-12 12C10.8 16.5 7.5 13.2 0 12 7.5 10.8 10.8 7.5 12 0z" fill="#f2cf4f"/></svg>`;

// One word per line, a few letters in pink. Screen readers get the plain name.
function lettering(name) {
  let n = 0;
  const words = name.split(/\s+/).filter(Boolean).map(w =>
    `<span>${[...w].map(c => ++n % 5 === 2 ? `<i>${esc(c)}</i>` : esc(c)).join('')}</span>`).join(' ');
  const long = Math.max(...name.split(/\s+/).map(w => [...w].length));
  return `<h1 aria-label="${esc(name)}" data-n="${Math.max(8, long)}"><span class="letters" aria-hidden="true">${words}</span></h1>`;
}
