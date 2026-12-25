// One request at a time. Stopping capture terminates the worker, releases
// pending work and prevents a late reply from entering a different take.
export class Tracker {
  constructor(lite, mode = "body") {
    this.lite = lite;
    this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    this.worker.onmessage = ({ data }) => {
      if (data.type === "failure") this.pending?.reject(Error(data.message));
      else this.pending?.resolve(data);
    };
    this.worker.onerror = e => this.pending?.reject(Error(e.message || "Unable to start local pose tracking."));
    this.ready = this.request({ type: "init", lite, mode });
  }

  request(message, transfer = []) {
    if (!this.worker) return Promise.reject(new DOMException("Stopped", "AbortError"));
    if (this.pending) return Promise.reject(Error("Pose tracker busy"));
    const promise = new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this.worker.postMessage(message, transfer);
    });
    const timer = setTimeout(() => this.pending?.reject(Error("Tracking timed out. Try the lite studio.")), 20000);
    return promise.finally(() => { clearTimeout(timer); this.pending = null; });
  }

  async frame(source, seconds) {
    const w = source.videoWidth || source.width, h = source.videoHeight || source.height;
    const scale = Math.min(1, (this.lite ? 512 : 768) / Math.max(w, h));
    const bitmap = await createImageBitmap(source, {
      resizeWidth: Math.round(w * scale), resizeHeight: Math.round(h * scale), resizeQuality: "low",
    });
    if (!this.worker) {
      bitmap.close();
      throw new DOMException("Stopped", "AbortError");
    }
    return this.request({ type: "detect", seconds, bitmap }, [bitmap]);
  }

  close() {
    this.worker?.terminate();
    this.worker = null;
    this.pending?.reject(new DOMException("Stopped", "AbortError"));
  }
}
