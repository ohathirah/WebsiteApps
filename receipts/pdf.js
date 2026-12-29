// Photo -> JPEG -> PDF, all in the browser. No outside library.
const MAX_SIDE = 2000;

async function decodeImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img; // the browser already applies EXIF orientation
  } catch {
    throw new Error(`"${file.name}" could not be read as an image.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// rotate: 0/90/180/270. scan: greyscale with high contrast, to make faded thermal receipts readable.
function drawPage(img, { rotate = 0, scan = false }, maxSide = MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  const side = rotate % 180 !== 0;
  canvas.width = side ? h : w;
  canvas.height = side ? w : h;
  const ctx = canvas.getContext('2d', { willReadFrequently: scan });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rotate * Math.PI / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  if (scan) enhance(ctx, canvas.width, canvas.height);
  return canvas;
}

// Stretch brightness between the 2nd and 80th percentiles.
function enhance(ctx, w, h) {
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    d[i] = y;
    hist[y]++;
  }
  const at = p => {
    let sum = 0;
    for (let v = 0; v < 256; v++) { sum += hist[v]; if (sum >= w * h * p) return v; }
    return 255;
  };
  const lo = at(0.02);
  const range = Math.max(24, at(0.8) - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, (d[i] - lo) * 255 / range));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
}

function canvasToJpeg(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(async b => {
    if (!b) return reject(new Error('The image could not be converted.'));
    resolve({ bytes: new Uint8Array(await b.arrayBuffer()), width: canvas.width, height: canvas.height });
  }, 'image/jpeg', 0.82));
}

// One page per JPEG. Pages are A4 wide but as tall as the photo needs,
// so long receipts are not shrunk until unreadable.
function buildPdf(jpegs) {
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); length += b.length; };
  const obj = (n, body) => { offsets[n] = length; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  jpegs.forEach((j, i) => {
    const n = 3 + i * 3;
    const pw = 595;
    const ph = +(pw * j.height / j.width).toFixed(2);
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(n, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`));
    obj(n + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(n + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${j.width} /Height ${j.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.bytes.length} >>\nstream\n`);
      push(j.bytes);
      push('\nendstream');
    });
  });
  const xref = length;
  const count = offsets.length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
