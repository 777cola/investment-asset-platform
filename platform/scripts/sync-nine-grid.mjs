import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const platformDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(platformDir, '..');
const pyScriptPath = path.join(__dirname, 'sync-nine-grid.py');

const PYTHON_CANDIDATES = [
  process.env.NINE_GRID_PYTHON,
  '/opt/anaconda3/bin/python3',
  '/Users/qjh/anaconda3/bin/python3',
  '/Users/qjh/miniconda3/bin/python3',
  '/opt/homebrew/bin/python3',
  'python3',
].filter(Boolean);

export function resolveNineGridPython() {
  for (const candidate of PYTHON_CANDIDATES) {
    if (candidate === 'python3') return candidate;
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'python3';
}

function parseMarkerJson(stdout, prefix) {
  const line = String(stdout || '')
    .split(/\r?\n/)
    .reverse()
    .find((l) => l.startsWith(prefix));
  if (!line) {
    throw new Error(`未在 sync-nine-grid.py 输出中找到 ${prefix}`);
  }
  return JSON.parse(line.slice(prefix.length));
}

/**
 * 调用 sync-nine-grid.py 同步九宫格演示数据（自动清空 PYTHONPATH 规避 anaconda/py3.14 冲突）。
 */
export function runNineGridSync(options = {}) {
  const {
    dryRun = false,
    date = null,
    source = null,
    retries = null,
    selfTest = false,
    timeoutMs = 180_000,
    echoOutput = true,
  } = options;

  const pyBin = resolveNineGridPython();
  const args = [pyScriptPath];
  if (selfTest) args.push('--self-test');
  if (dryRun) args.push('--dry-run');
  if (date) args.push('--date', String(date));
  if (source) args.push('--source', String(source));
  if (retries != null) args.push('--retries', String(retries));

  const cleanEnv = { ...process.env };
  // 必须清空 PYTHONPATH：避免本机 py3.14 venv 干扰 anaconda (py3.13) 的 numpy/pandas
  delete cleanEnv.PYTHONPATH;
  cleanEnv.TQDM_DISABLE = '1';
  cleanEnv.PYTHONUNBUFFERED = '1';
  cleanEnv.PYTHONIOENCODING = 'utf-8';

  const stdout = execFileSync(pyBin, args, {
    cwd: repoRoot,
    encoding: 'utf-8',
    timeout: timeoutMs,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: cleanEnv,
  });

  if (echoOutput && stdout) {
    process.stdout.write(stdout);
  }

  if (selfTest) {
    return { ok: true, selfTest: true };
  }

  return parseMarkerJson(stdout, 'NINE_GRID_SUMMARY_JSON=');
}

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : null;
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    runNineGridSync({
      dryRun: process.argv.includes('--dry-run'),
      selfTest: process.argv.includes('--self-test'),
      date: getArgValue('--date'),
      source: getArgValue('--source'),
      retries: getArgValue('--retries'),
      echoOutput: true,
    });
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).trim() : '';
    console.error('[sync:nine-grid] Execution failed:', stderr || err?.message || err);
    process.exit(1);
  }
}
