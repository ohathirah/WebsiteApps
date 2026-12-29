// Shared by both Drive connections: bring the device's list in line with what Drive holds.
const GRACE = 2 * 60 * 1000; // fresh changes may take a moment to show up in Drive's listings
const recent = x => Date.now() - (x?.syncedAt || 0) < GRACE;
const trashedIds = new Set();

// folders: [{id, name}]; files: [{id, name, parentId, date, merchant, amount, createdAt}]
async function mergeRemote(remoteFolders, remoteFiles) {
  remoteFolders = remoteFolders.filter(f => !trashedIds.has(f.id));
  const local = await store.all('folders');
  const receipts = await store.all('receipts');
  const same = n => n.trim().toLowerCase();

  for (const rf of remoteFolders) {
    const m = local.find(f => f.driveId === rf.id) || local.find(f => !f.synced && same(f.name) === same(rf.name));
    if (m?.synced && recent(m)) continue;
    const next = { id: m?.id || crypto.randomUUID(), createdAt: m?.createdAt || Date.now(), name: rf.name, driveId: rf.id, synced: true };
    if (m) Object.assign(m, next); else local.push(next);
    await store.put('folders', next);
  }
  for (const f of local) {
    if (!f.synced || recent(f) || remoteFolders.some(rf => rf.id === f.driveId)) continue;
    // Deleted in Drive. Keep it if it still holds receipts that were never uploaded.
    if (receipts.some(r => r.folderId === f.id && !r.synced)) await store.put('folders', { ...f, driveId: null, synced: false });
    else await store.del('folders', f.id);
  }

  const byDrive = new Map((await store.all('folders')).filter(f => f.driveId).map(f => [f.driveId, f.id]));
  const files = remoteFiles.filter(x => byDrive.has(x.parentId) && !trashedIds.has(x.id));
  for (const x of files) {
    const m = receipts.find(r => r.driveId === x.id);
    if (m?.synced && recent(m)) continue;
    await store.put('receipts', {
      id: m?.id || crypto.randomUUID(), folderId: byDrive.get(x.parentId), name: x.name,
      date: x.date, merchant: x.merchant, amount: x.amount, createdAt: x.createdAt, driveId: x.id, synced: true,
    });
  }
  for (const r of receipts) {
    if (r.synced && !recent(r) && !files.some(x => x.id === r.driveId)) await store.del('receipts', r.id);
  }
}

// "2026-12-27_Petronas_RM50.00.pdf" -> details. Other names keep their title as the shop name.
function parseName(name, createdTime) {
  const m = name.match(/^(\d{4}-\d{2}-\d{2})_([^_]+)(?:_RM(\d+(?:\.\d+)?))?(?:_\d+)?\.pdf$/i);
  const ok = m && !Number.isNaN(Date.parse(m[1]));
  return {
    date: ok ? m[1] : createdTime.slice(0, 10),
    merchant: ok ? (m[2] === 'Receipt' ? '' : m[2]) : name.replace(/\.pdf$/i, ''),
    amount: ok && m[3] ? Number(m[3]) : null,
  };
}
