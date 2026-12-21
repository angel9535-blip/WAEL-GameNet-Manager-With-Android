/**
 * Inline Web Worker ticker.
 * Browsers heavily throttle setInterval/setTimeout in background tabs.
 * A Web Worker runs on an independent thread and never throttles.
 */

export function createBackgroundTicker(onTick: () => void): () => void {
  const workerBlob = new Blob(
    [
      `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data === 'start') {
          if (!timer) {
            timer = setInterval(function() {
              self.postMessage('tick');
            }, 1000);
          }
        } else if (e.data === 'stop') {
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
        }
      };
    `,
    ],
    { type: 'application/javascript' }
  );

  const workerUrl = URL.createObjectURL(workerBlob);
  let worker: Worker | null = null;
  let fallbackInterval: number | null = null;

  try {
    worker = new Worker(workerUrl);
    worker.onmessage = (e) => {
      if (e.data === 'tick') {
        onTick();
      }
    };
    worker.postMessage('start');
  } catch (err) {
    console.warn('Web Worker creation failed, using fallback interval:', err);
    fallbackInterval = window.setInterval(onTick, 1000);
  }

  // Return cleanup function
  return () => {
    if (worker) {
      worker.postMessage('stop');
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    }
    if (fallbackInterval) {
      clearInterval(fallbackInterval);
    }
  };
}
