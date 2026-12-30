// Getting PDFs out of the app: names, ZIP files, downloads and the phone's share sheet.
const DEFAULT_ROOT = '2027 Receipts'; // the main folder inside the ZIP
const cleanName = s => s.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'Folder';

// Two receipts can share a date, shop and amount: the second becomes "name (2).pdf".
function uniquePath(path, used) {
  let p = path;
  for (let n = 2; used.has(p.toLowerCase()); n++) p = path.replace(/(\.pdf)?$/, ` (${n})$1`);
  used.add(p.toLowerCase());
  return p;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Plain ZIP without compression: the photos inside the PDFs are already compressed.
// entries: [{path, date, load: async () => ArrayBuffer}], read one at a time to spare memory.
async function buildZip(entries) {
  const parts = [], central = [];
  let offset = 0, centralSize = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.path);
    const data = new Uint8Array(await e.load());
    const [y, m, d] = e.date.split('-').map(Number);
    const fields = new DataView(new ArrayBuffer(26)); // shared by both headers
    fields.setUint16(0, 20, true); // version
    fields.setUint16(2, 0x0800, true); // names are UTF-8
    fields.setUint16(6, 12 << 11, true); // noon
    fields.setUint16(8, (Math.max(0, Math.min(127, y - 1980)) << 9) | (m << 5) | d, true);
    fields.setUint32(10, crc32(data), true);
    fields.setUint32(14, data.length, true);
    fields.setUint32(18, data.length, true);
    fields.setUint16(22, name.length, true);
    const tail = new DataView(new ArrayBuffer(14)); // comment, disk, attributes, then offset
    tail.setUint32(10, offset, true);
    parts.push(new Uint8Array([0x50, 0x4b, 3, 4]), fields.buffer, name, new Blob([data]));
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), fields.buffer, tail.buffer, name);
    offset += 30 + name.length + data.length;
    centralSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

const isApple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isPhone = isApple || matchMedia('(pointer: coarse)').matches;
const canShare = files => isPhone && !!navigator.canShare?.({ files });

function download(file) {
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
