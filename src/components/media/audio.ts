'use client';

// Web Audio helpers for TkxAudioPlayer: waveform peaks, and an equalizer and
// analyser chain. Nothing here runs until it is called, and nothing runs on
// the server.

import { sanitizeMediaUrl } from '../../headless/useMediaPlayer';

/** Centre frequencies (Hz) of the default 5-band equalizer. */
export const DEFAULT_EQ_BANDS: readonly number[] = /*#__PURE__*/ Object.freeze([60, 230, 910, 3600, 14000]);

/** Gains in dB for the default bands. */
export const DEFAULT_EQ_PRESETS: Readonly<Record<string, readonly number[]>> = /*#__PURE__*/ Object.freeze({
  Flat: [0, 0, 0, 0, 0],
  'Bass boost': [6, 4, 0, 0, 0],
  Voice: [-3, -1, 3, 4, 1],
  'Treble boost': [0, 0, 0, 4, 6],
});

/** Gain range of each band, in dB. */
export const EQ_MIN_DB = -12;
export const EQ_MAX_DB = 12;

/**
 * Peaks for a waveform: the loudest absolute sample of each of `bars`
 * buckets, across all channels, scaled so the loudest bar is 1.
 */
export function computePeaks(channels: readonly ArrayLike<number>[], bars: number): number[] {
  const length = channels[0]?.length ?? 0;
  const count = Math.max(1, Math.floor(bars));
  if (!length) return new Array<number>(count).fill(0);
  const out = new Array<number>(count).fill(0);
  const size = length / count;
  for (const data of channels) {
    for (let b = 0; b < count; b++) {
      const start = Math.floor(b * size);
      const end = Math.min(length, Math.max(start + 1, Math.floor((b + 1) * size)));
      let max = out[b];
      for (let i = start; i < end; i++) {
        const v = Math.abs(data[i]);
        if (v > max) max = v;
      }
      out[b] = max;
    }
  }
  return normalize(out);
}

/** Resample peaks to `bars` values (the maximum of each bucket), scaled to 0–1. */
export function resamplePeaks(peaks: readonly number[], bars: number): number[] {
  const count = Math.max(1, Math.floor(bars));
  if (!peaks.length) return new Array<number>(count).fill(0);
  const clean = peaks.map((p) => (Number.isFinite(p) ? Math.abs(p) : 0));
  if (clean.length === count) return normalize(clean);
  const out = new Array<number>(count).fill(0);
  const size = clean.length / count;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * size);
    const end = Math.min(clean.length, Math.max(start + 1, Math.floor((b + 1) * size)));
    let max = 0;
    for (let i = start; i < end; i++) if (clean[i] > max) max = clean[i];
    out[b] = max;
  }
  return normalize(out);
}

function normalize(values: number[]): number[] {
  let max = 0;
  for (const v of values) if (v > max) max = v;
  return max > 0 ? values.map((v) => v / max) : values;
}

/**
 * Download and decode an audio file, then compute its waveform peaks. The URL
 * must pass the media allow-list, and a cross-origin file needs CORS. Large
 * files are fetched in full, so pass precomputed `peaks` for long recordings.
 */
export async function decodeAudioPeaks(
  url: string,
  { bars = 200, signal }: { bars?: number; signal?: AbortSignal } = {},
): Promise<number[]> {
  const safe = sanitizeMediaUrl(url);
  if (!safe) throw new Error('Audio URL is not allowed');
  const Offline = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
  if (!Offline || typeof fetch !== 'function') throw new Error('Web Audio is not available');
  const res = await fetch(safe, { signal });
  if (!res.ok) throw new Error(`Audio request failed (${res.status})`);
  const data = await res.arrayBuffer();
  const ctx = new Offline(1, 1, 44100);
  const buffer = await ctx.decodeAudioData(data);
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
  return computePeaks(channels, bars);
}

/** The Web Audio chain behind one media element: source → equalizer → analyser → speakers. */
export interface AudioGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  /** Set the gain of each band, in dB. */
  setGains: (gains: readonly number[]) => void;
  /** Resume the context (it starts suspended until a user gesture). */
  resume: () => void;
}

// A media element can be connected to Web Audio only once, so the graph is
// kept for the element's lifetime.
const graphs = new WeakMap<HTMLMediaElement, AudioGraph>();

/**
 * Route a media element through an equalizer and analyser. Returns null when
 * Web Audio is unavailable. Cross-origin media needs CORS (and
 * `crossOrigin="anonymous"`); otherwise the browser outputs silence.
 */
export function getAudioGraph(media: HTMLMediaElement, bands: readonly number[] = DEFAULT_EQ_BANDS): AudioGraph | null {
  const existing = graphs.get(media);
  if (existing) return existing;
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctx = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctx) return null;
  let context: AudioContext;
  try {
    context = new Ctx();
  } catch {
    return null;
  }
  const source = context.createMediaElementSource(media);
  const filters = bands.map((frequency, i) => {
    const f = context.createBiquadFilter();
    f.type = bands.length === 1 ? 'peaking' : i === 0 ? 'lowshelf' : i === bands.length - 1 ? 'highshelf' : 'peaking';
    f.frequency.value = frequency;
    f.Q.value = 1;
    f.gain.value = 0;
    return f;
  });
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  const chain: AudioNode[] = [source, ...filters, analyser, context.destination];
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
  const graph: AudioGraph = {
    context,
    analyser,
    setGains: (gains) => {
      filters.forEach((f, i) => {
        const db = gains[i] ?? 0;
        f.gain.value = Math.min(EQ_MAX_DB, Math.max(EQ_MIN_DB, Number.isFinite(db) ? db : 0));
      });
    },
    resume: () => {
      if (context.state === 'suspended') void context.resume().catch(() => {});
    },
  };
  graphs.set(media, graph);
  return graph;
}

/** `60` → `60 Hz`, `3600` → `3.6 kHz`. */
export function formatFrequency(hz: number): string {
  return hz >= 1000 ? `${Number((hz / 1000).toFixed(1))} kHz` : `${Math.round(hz)} Hz`;
}
