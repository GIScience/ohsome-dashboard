import type Plotly from 'plotly.js-dist-min';

// plotly is large (~4.7 MB): it is a separate lazy chunk instead of part of the initial bundle
let plotlyPromise: Promise<typeof Plotly> | undefined;

/**
 * Loads plotly once and returns the same module on every later call.
 * A failed load (e.g. offline) is not cached, so the next call tries again.
 */
export function loadPlotly(): Promise<typeof Plotly> {
  plotlyPromise ??= import('plotly.js-dist-min')
    .then(module => module.default)
    .catch(error => {
      plotlyPromise = undefined;
      throw error;
    });
  return plotlyPromise;
}

/**
 * Starts loading plotly in the background when the browser is idle,
 * so the first chart does not have to wait for the download.
 */
export function prefetchPlotly(): void {
  const whenIdle = window.requestIdleCallback ?? ((callback: () => void) => setTimeout(callback, 1000));
  whenIdle(() => {
    loadPlotly().catch(error => console.warn('Prefetching plotly failed, it will be loaded on first use.', error));
  });
}
