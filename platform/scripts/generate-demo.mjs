import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const localBackupPath = path.join(repoRoot, 'platform', '.local', 'latest.backup.json');
const legacyPath = path.join(repoRoot, 'data', 'latest.json');
const srcPath = fs.existsSync(localBackupPath) ? localBackupPath : legacyPath;
const outPath = path.join(repoRoot, 'data', 'demo.json');

if (!fs.existsSync(srcPath)) {
  console.error('Neither platform/.local/latest.backup.json nor data/latest.json found.');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(srcPath, 'utf-8'));
const demoInv = (raw.investors || []).find((i) => i.demo === true);
if (!demoInv) {
  console.error('No demo investor found in data/latest.json.');
  process.exit(1);
}

const demoProducts = (raw.products || [])
  .filter((p) => p.demo === true)
  .map((p) => {
    const id = String(p.id);
    let category = 'other';
    if (['NINE-01', 'NINE-02', 'NINE-03'].includes(id)) category = 'equity';
    else if (['NINE-04', 'NINE-05', 'NINE-06'].includes(id)) category = 'bond';
    else if (['NINE-07', 'NINE-08'].includes(id)) category = 'commodity';
    else if (id === 'NINE-09') category = 'reit';
    const vh = [...(p.valueHistory || [])]
      .map((h) => ({ date: String(h.date), value: Number(h.value) || 0 }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return {
      id,
      name: String(p.name || ''),
      code: String(p.code || ''),
      platform: String(p.platform || ''),
      category,
      notes: String(p.notes || ''),
      createdAt: String(p.createdAt || '2024-01-01'),
      demo: true,
      excludeFromRiskTotal: false,
      benchmarkId: 'hs300',
      phases: [],
      transactions: (p.transactions || []).map((tx, idx) => ({
        id: String(tx.id || `TX-${id}-${idx + 1}`),
        date: String(tx.date || '2024-01-01'),
        type: tx.type === 'withdrawal' ? 'withdrawal' : 'deposit',
        amount: Number(tx.amount) || 0,
        note: String(tx.note || ''),
      })),
      valueHistory: vh,
    };
  });

const prodById = new Map(demoProducts.map((p) => [p.id, p]));
const positionLots = (demoInv.allocations || [])
  .filter((a) => a.productId && Number(a.amount) > 0)
  .map((a, idx) => {
    const prod = prodById.get(a.productId);
    const amount = Number(a.amount);
    return {
      id: String(a.id || `LOT-DEMO-${idx + 1}`),
      productId: String(a.productId),
      date: prod?.valueHistory?.[0]?.date || '2024-01-02',
      type: 'subscribe',
      amount,
      unitNav: 1.0,
      shares: amount,
      note: '九宫格等权建仓',
    };
  });

const demoSlice = {
  schemaVersion: 2,
  platformName: String(raw.platformName || '恺皓资本资产平台'),
  snapshotDate: String(demoInv.lastReview || raw.snapshotDate || '2026-12-25'),
  investor: {
    id: String(demoInv.id),
    name: String(demoInv.name),
    usernames: Array.isArray(demoInv.usernames) ? demoInv.usernames : [],
    legacyPasswordHash: '',
    vault: null,
    joinedAt: String(demoInv.joinedAt || '2024-01-01'),
    lastReview: String(demoInv.lastReview || '2026-12-25'),
    fixedRate: null,
    rateUpdatedAt: null,
    demo: true,
    fundFlow: (demoInv.fundFlow || []).map((ff, idx) => ({
      id: String(ff.id || `FF-DEMO-${idx + 1}`),
      date: String(ff.date || '2024-01-01'),
      type: ff.type === 'withdrawal' ? 'withdrawal' : 'deposit',
      amount: Number(ff.amount) || 0,
      note: String(ff.note || ''),
    })),
    positionLots,
    notices: (demoInv.notices || []).map((n, idx) => ({
      id: String(n.id || `NTC-DEMO-${idx + 1}`),
      date: String(n.date || '2026-12-25'),
      title: String(n.title || ''),
      detail: String(n.detail || ''),
    })),
  },
  products: demoProducts,
  interestRecords: [],
  profitRecords: [],
  benchmarks: { csi1000: [], cta: [], citicComposite: [], zhongtaiComposite: [] },
};

fs.writeFileSync(outPath, JSON.stringify(demoSlice));
console.log(`Generated ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
