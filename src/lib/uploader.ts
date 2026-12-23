import { ApiError, send } from './client';

/** Tries again when the connection drops, and waits while the device is offline. */
export async function steady<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try { return await work(); }
    catch (cause) {
      if (cause instanceof ApiError || attempt > 5) throw cause;
      if (!navigator.onLine) await new Promise(resolve => window.addEventListener('online', resolve, { once: true }));
      else await new Promise(resolve => setTimeout(resolve, 600 * 2 ** attempt));
    }
  }
}

/** Sends a file in parts, three at a time. Finished parts are skipped after an interruption. */
export class PartUpload {
  private running = new Map<number, XMLHttpRequest>();
  private sent = new Map<number, number>();
  private urls: (string | null)[] = [];
  private chunk = 0;
  private paused = false;
  private stopped = false;
  private wake: (() => void)[] = [];
  private refreshing: Promise<void> | null = null;

  constructor(private id: string, private file: File, private onProgress: (bytes: number) => void) {}

  pause() { this.paused = true; this.running.forEach(request => request.abort()); }
  resume() { this.paused = false; this.wake.splice(0).forEach(go => go()); }
  stop() { this.stopped = true; this.running.forEach(request => request.abort()); this.wake.splice(0).forEach(go => go()); }

  async run() {
    await this.refresh();
    const waiting = this.urls.map((_, i) => i).filter(i => this.urls[i]);
    this.urls.forEach((url, i) => { if (!url) this.sent.set(i, this.size(i)); });
    this.report();
    const worker = async () => {
      for (let part = waiting.shift(); part !== undefined; part = waiting.shift()) await this.part(part);
    };
    try { await Promise.all([worker(), worker(), worker()]); }
    catch (cause) { this.stop(); throw cause; }
  }

  private size(i: number) { return Math.min(this.chunk, this.file.size - i * this.chunk); }
  private report() { this.onProgress([...this.sent.values()].reduce((a, b) => a + b, 0)); }
  private refresh() {
    return this.refreshing ??= steady(() => send(`/api/videos/${this.id}/parts`, 'POST'))
      .then(({ chunk, urls }) => { this.chunk = chunk; this.urls = urls; }).finally(() => { this.refreshing = null; });
  }

  private async part(i: number) {
    for (let failures = 0; ;) {
      while (this.paused && !this.stopped) await new Promise<void>(resolve => this.wake.push(resolve));
      if (this.stopped) throw new Error('Upload stopped.');
      const url = this.urls[i];
      if (!url) return;
      const status = await this.put(i, url);
      if (status >= 200 && status < 300) { this.sent.set(i, this.size(i)); this.report(); return; }
      this.sent.delete(i); this.report();
      if (this.paused || this.stopped) continue;
      if (++failures > 5) throw new ApiError('The connection kept failing.', status);
      if (!navigator.onLine) await new Promise(resolve => window.addEventListener('online', resolve, { once: true }));
      else await new Promise(resolve => setTimeout(resolve, 800 * 2 ** failures));
      // Links last a limited time, so a refused one is replaced.
      if (status === 403) await this.refresh();
    }
  }

  private put(i: number, url: string) {
    return new Promise<number>(resolve => {
      const request = new XMLHttpRequest();
      this.running.set(i, request);
      request.upload.onprogress = event => { this.sent.set(i, Math.min(event.loaded, this.size(i))); this.report(); };
      request.onloadend = () => { this.running.delete(i); resolve(request.status); };
      request.open('PUT', url);
      request.send(this.file.slice(i * this.chunk, (i + 1) * this.chunk));
    });
  }
}
