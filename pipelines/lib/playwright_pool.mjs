/**
 * Sales Autonomy — Persistent Pooled Playwright Worker Manager (Node.js)
 *
 * Replaces cold per-URL `python3` Chromium spawns with a small pool of long-lived
 * `playwright_fetch.py --worker` processes reusing a single Chromium binary via
 * isolated `browser.new_context()` sessions (5-10x faster, <500MB RAM).
 */

import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_SCRIPT = path.join(__dirname, 'playwright_fetch.py');

class PooledPlaywrightWorker {
  constructor() {
    this.proc = null;
    this.rl = null;
    this.busy = false;
    this.currentReqId = null;
    this.currentResolve = null;
    this.currentTimer = null;
    this.nextId = 1;
  }

  finishPending(result) {
    const cb = this.currentResolve;
    this.currentResolve = null;
    this.currentReqId = null;
    if (this.currentTimer) {
      clearTimeout(this.currentTimer);
      this.currentTimer = null;
    }
    if (cb) cb(result);
  }

  ensureStarted() {
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) return;
    // Ignore stderr so Chromium warnings never fill the 64KB OS pipe buffer and deadlock the worker
    this.proc = spawn('python3', [WORKER_SCRIPT, '--worker'], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: process.env,
    });
    if (this.proc.stdin) {
      this.proc.stdin.on('error', () => {
        // Prevent unhandled EPIPE crash if worker exits mid-write
      });
    }
    this.proc.on('error', (err) => {
      this.finishPending({
        ok: false,
        status: 0,
        text: '',
        discovered_links: {},
        error: `worker_spawn_err:${err.message}`,
      });
      this.proc = null;
      this.rl = null;
    });
    this.rl = readline.createInterface({ input: this.proc.stdout });
    this.rl.on('line', (line) => {
      if (!this.currentResolve) return;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        // Ignore stray non-JSON stdout lines without desynchronizing the NDJSON stream
        return;
      }
      if (parsed && this.currentReqId && parsed.id && parsed.id !== this.currentReqId) {
        return;
      }
      this.finishPending(parsed);
    });
    this.proc.on('exit', () => {
      this.finishPending({
        ok: false,
        status: 0,
        text: '',
        discovered_links: {},
        error: 'worker_exited',
      });
      this.proc = null;
      this.rl = null;
    });
  }

  fetch(url, timeoutMs = 16000) {
    return new Promise((resolve) => {
      this.busy = true;
      try {
        this.ensureStarted();
      } catch (err) {
        this.busy = false;
        resolve({ ok: false, status: 0, final_url: url, text: '', discovered_links: {}, error: err.message });
        return;
      }

      const reqId = `pw_${this.nextId++}`;
      const done = (result) => {
        this.busy = false;
        resolve(result);
      };

      this.currentReqId = reqId;
      this.currentResolve = done;
      this.currentTimer = setTimeout(() => {
        if (this.currentResolve === done) {
          this.currentResolve = null;
          this.currentReqId = null;
          this.kill();
          done({
            ok: false,
            status: 0,
            final_url: url,
            text: '',
            discovered_links: {},
            error: `playwright_timeout_${timeoutMs}ms`,
          });
        }
      }, timeoutMs + 5000);

      try {
        this.proc.stdin.write(`${JSON.stringify({ id: reqId, url, timeout_ms: timeoutMs })}\n`);
      } catch (err) {
        if (this.currentTimer) clearTimeout(this.currentTimer);
        this.currentResolve = null;
        this.currentReqId = null;
        this.kill();
        done({ ok: false, status: 0, final_url: url, text: '', discovered_links: {}, error: err.message });
      }
    });
  }

  kill() {
    if (this.currentTimer) {
      clearTimeout(this.currentTimer);
      this.currentTimer = null;
    }
    this.currentReqId = null;
    if (this.rl) {
      try {
        this.rl.close();
      } catch {
        // ignore
      }
      this.rl = null;
    }
    if (this.proc) {
      const child = this.proc;
      this.proc = null;
      try {
        child.stdin?.write(`${JSON.stringify({ cmd: 'shutdown' })}\n`);
      } catch {
        // ignore
      }
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      const killTimer = setTimeout(() => {
        try {
          if (child.exitCode === null) child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 2000);
      if (typeof killTimer.unref === 'function') killTimer.unref();
    }
    this.busy = false;
  }
}

class PlaywrightWorkerPool {
  constructor(maxWorkers = 2) {
    this.maxWorkers = Math.max(1, Math.min(4, maxWorkers));
    this.workers = [];
    this.queue = [];
  }

  async fetch(url, timeoutMs = 15000) {
    return new Promise((resolve) => {
      this.queue.push({ url, timeoutMs, resolve });
      this.drain();
    });
  }

  drain() {
    if (this.queue.length === 0) return;

    let worker = this.workers.find((w) => !w.busy);
    if (!worker && this.workers.length < this.maxWorkers) {
      worker = new PooledPlaywrightWorker();
      this.workers.push(worker);
    }
    if (!worker) return;

    const job = this.queue.shift();
    worker.fetch(job.url, job.timeoutMs).then((res) => {
      job.resolve(res);
      this.drain();
    });
  }

  close() {
    for (const w of this.workers) w.kill();
    this.workers = [];
    while (this.queue.length > 0) {
      const job = this.queue.shift();
      job.resolve({ ok: false, status: 0, final_url: job.url, text: '', discovered_links: {}, error: 'pool_closed' });
    }
  }
}

let sharedPool = null;

export function getPlaywrightPool(size = Number(process.env.SA_PLAYWRIGHT_POOL_SIZE || 2)) {
  if (!sharedPool) {
    sharedPool = new PlaywrightWorkerPool(size);
  }
  return sharedPool;
}

export async function fetchWithPooledPlaywright(url, timeoutMs = 15000) {
  return getPlaywrightPool().fetch(url, timeoutMs);
}

export function closePlaywrightPool() {
  if (sharedPool) {
    sharedPool.close();
    sharedPool = null;
  }
}

process.on('exit', () => {
  closePlaywrightPool();
});
