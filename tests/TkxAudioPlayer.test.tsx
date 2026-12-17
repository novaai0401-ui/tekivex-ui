import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createRef, type ReactNode } from 'react';
import { ThemeProvider, quantumDark } from '../src/themes';
import {
  TkxAudioPlayer,
  computePeaks,
  resamplePeaks,
  type TkxAudioPlayerHandle,
  type TkxAudioPlayerProps,
} from '../src/components/TkxAudioPlayer';

// ── Fake media element (as in the video tests) ───────────────────────────────
type Fake = HTMLAudioElement & { _paused?: boolean; _time?: number; _duration?: number };
const proto = HTMLMediaElement.prototype;
const PROPS = ['paused', 'ended', 'seeking', 'readyState', 'duration', 'buffered', 'currentTime'] as const;
const METHODS = ['play', 'pause', 'load', 'canPlayType'] as const;
let saved: Record<string, PropertyDescriptor | undefined> = {};

// ── Fake Web Audio ───────────────────────────────────────────────────────────
class FakeParam { value = 0; }
class FakeNode { connect = vi.fn(); }
class FakeFilter extends FakeNode { type = ''; frequency = new FakeParam(); Q = new FakeParam(); gain = new FakeParam(); }
class FakeAnalyser extends FakeNode { fftSize = 0; frequencyBinCount = 128; getByteFrequencyData() {} getByteTimeDomainData() {} }
let filters: FakeFilter[] = [];
let contexts: FakeCtx[] = [];
class FakeCtx {
  state = 'suspended';
  destination = new FakeNode();
  resume = vi.fn(() => Promise.resolve());
  createMediaElementSource = vi.fn(() => new FakeNode());
  constructor() { contexts.push(this); }
  createBiquadFilter() { const f = new FakeFilter(); filters.push(f); return f; }
  createAnalyser() { return new FakeAnalyser(); }
}

beforeEach(() => {
  saved = {};
  filters = [];
  contexts = [];
  for (const k of [...PROPS, ...METHODS]) saved[k] = Object.getOwnPropertyDescriptor(proto, k);
  const def = (k: string, d: PropertyDescriptor) => Object.defineProperty(proto, k, { configurable: true, ...d });
  def('paused', { get(this: Fake) { return this._paused ?? true; } });
  def('ended', { get: () => false });
  def('seeking', { get: () => false });
  def('readyState', { get: () => 4 });
  def('duration', { get(this: Fake) { return this._duration ?? NaN; } });
  def('buffered', { get: () => ({ length: 0, start: () => 0, end: () => 0 }) });
  def('currentTime', {
    get(this: Fake) { return this._time ?? 0; },
    set(this: Fake, v: number) { this._time = v; this.dispatchEvent(new Event('seeking')); this.dispatchEvent(new Event('seeked')); },
  });
  def('play', { writable: true, value: vi.fn(function (this: Fake) {
    this._paused = false;
    this.dispatchEvent(new Event('play'));
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  }) });
  def('pause', { writable: true, value: vi.fn(function (this: Fake) {
    if (this._paused === false) { this._paused = true; this.dispatchEvent(new Event('pause')); }
  }) });
  def('load', { writable: true, value: vi.fn() });
  def('canPlayType', { writable: true, value: vi.fn(() => 'maybe') });
  (globalThis as { AudioContext?: unknown }).AudioContext = FakeCtx;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (globalThis as { AudioContext?: unknown }).AudioContext;
  for (const [k, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(proto, k, d);
    else delete (proto as unknown as Record<string, unknown>)[k];
  }
});

const W = ({ children }: { children: ReactNode }) => <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;

function setup(props: TkxAudioPlayerProps = { src: '/a.mp3' }) {
  const ref = createRef<TkxAudioPlayerHandle>();
  const utils = render(<TkxAudioPlayer ref={ref} {...props} />, { wrapper: W });
  const audio = () => utils.container.querySelector('audio') as Fake;
  const metadata = (duration = 300) => act(() => {
    audio()._duration = duration;
    audio().dispatchEvent(new Event('loadedmetadata'));
    audio().dispatchEvent(new Event('durationchange'));
  });
  return { ...utils, ref, audio, metadata };
}

const playlist = [
  { src: '/1.mp3', title: 'One', artist: 'A' },
  { src: '/2.mp3', title: 'Two', artist: 'B' },
  { src: '/3.mp3', title: 'Three', artist: 'C' },
];

describe('peaks helpers', () => {
  it('computePeaks takes the loudest sample per bar across channels, scaled to 1', () => {
    const left = [0, 0.1, -0.5, 0.2, 0, 0.25, 0, 0];
    const right = [0, 0, 0, 0, 0, 0, 0, -0.1];
    expect(computePeaks([left, right], 4)).toEqual([0.2, 1, 0.5, 0.2]);
    expect(computePeaks([], 3)).toEqual([0, 0, 0]);
  });

  it('resamplePeaks keeps bucket maxima and ignores junk', () => {
    expect(resamplePeaks([1, 2, 3, 4], 2)).toEqual([0.5, 1]);
    expect(resamplePeaks([NaN, -2, 1], 3)).toEqual([0, 1, 0.5]);
    expect(resamplePeaks([], 2)).toEqual([0, 0]);
  });
});

describe('TkxAudioPlayer: layout and safety', () => {
  it('names the region and shows title, artist and album', () => {
    setup({ src: '/a.mp3', title: 'Episode 12', artist: 'The Show', album: 'Season 2' });
    expect(screen.getByRole('region', { name: 'Episode 12' })).toHaveAttribute('data-layout', 'full');
    expect(screen.getByText('Episode 12')).toBeInTheDocument();
    expect(screen.getByText('The Show · Season 2')).toBeInTheDocument();
  });

  it('has a compact single-row layout', () => {
    setup({ src: '/a.mp3', title: 'T', layout: 'compact', peaks: [1, 2, 3], playlist: undefined });
    const region = screen.getByRole('region', { name: 'T' });
    expect(region).toHaveAttribute('data-layout', 'compact');
    // No waveform in compact: the seek bar is a plain slider.
    expect(screen.getByRole('slider', { name: 'Seek' }).querySelector('svg')).toBeNull();
  });

  it('drops unsafe sources and artwork, keeps raster data artwork', () => {
    const { container, audio } = setup({ src: 'javascript:alert(1)', artwork: 'javascript:alert(2)' });
    expect(audio().getAttribute('src')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('This audio address is not allowed.');
    cleanup();
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const ok = setup({ src: '/a.mp3', artwork: png });
    expect(ok.container.querySelector('img')).toHaveAttribute('src', png);
  });

  it('renders on the server', () => {
    expect(() => renderToString(<W><TkxAudioPlayer playlist={playlist} equalizer visualizer sleepTimer waveform /></W>)).not.toThrow();
  });
});

describe('TkxAudioPlayer: controls', () => {
  it('plays, pauses and skips by the podcast steps', async () => {
    const { audio, metadata } = setup({ src: '/a.mp3' });
    metadata();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
    expect(audio().play).toHaveBeenCalled();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Skip forward 30 seconds' })); });
    expect(audio().currentTime).toBe(30);
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Skip back 15 seconds' })); });
    expect(audio().currentTime).toBe(15);
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Pause' })); });
    expect(audio().paused).toBe(true);
  });

  it('speed menu goes up to 3×', () => {
    const { audio } = setup({ src: '/a.mp3' });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Playback speed 1×' })); });
    act(() => { fireEvent.click(screen.getByRole('menuitemradio', { name: '3×' })); });
    expect(audio().playbackRate).toBe(3);
  });

  it('chapters list seeks and marks the current chapter', () => {
    const { audio, metadata } = setup({ src: '/a.mp3', chapters: [{ time: 120, label: 'Interview' }, { time: 0, label: 'Intro' }] });
    metadata();
    const nav = screen.getByRole('navigation', { name: 'Chapters' });
    expect(within(nav).getByRole('button', { name: '0:00 Intro' })).toHaveAttribute('aria-current', 'true');
    act(() => { fireEvent.click(within(nav).getByRole('button', { name: '2:00 Interview' })); });
    expect(audio().currentTime).toBe(120);
    expect(within(nav).getByRole('button', { name: '2:00 Interview' })).toHaveAttribute('aria-current', 'true');
  });

  it('translates labels', () => {
    setup({ src: '/a.mp3', labels: { play: 'Reproducir', skipForward: (s) => `Adelantar ${s} s` } });
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adelantar 30 s' })).toBeInTheDocument();
  });
});

describe('TkxAudioPlayer: playlist', () => {
  it('shows the list in the full layout and moves with next', () => {
    const onPlaylistIndexChange = vi.fn();
    const { audio } = setup({ playlist, onPlaylistIndexChange });
    const nav = screen.getByRole('navigation', { name: 'Playlist' });
    expect(within(nav).getByRole('button', { name: '1. One · A' })).toHaveAttribute('aria-current', 'true');
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Next track' })); });
    expect(audio().getAttribute('src')).toBe('/2.mp3');
    expect(onPlaylistIndexChange).toHaveBeenCalledWith(1);
  });

  it('previous restarts the track after 3 seconds, then goes back', () => {
    const { audio, metadata } = setup({ playlist, defaultPlaylistIndex: 1 });
    metadata();
    act(() => { audio().currentTime = 40; });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Previous track' })); });
    expect(audio().currentTime).toBe(0);
    expect(audio().getAttribute('src')).toBe('/2.mp3');
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Previous track' })); });
    expect(audio().getAttribute('src')).toBe('/1.mp3');
  });

  it('repeat cycles off → all → one, wraps and loops', () => {
    const onRepeatChange = vi.fn();
    const { audio, metadata } = setup({ playlist, defaultPlaylistIndex: 2, onRepeatChange });
    metadata();
    expect(screen.getByRole('button', { name: 'Next track' })).toBeDisabled();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Repeat: off' })); });
    expect(onRepeatChange).toHaveBeenLastCalledWith('all');
    act(() => { audio().dispatchEvent(new Event('ended')); });
    expect(audio().getAttribute('src')).toBe('/1.mp3');
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Repeat: all tracks' })); });
    expect(audio().loop).toBe(true);
    expect(screen.getByRole('button', { name: 'Repeat: this track' })).toBeInTheDocument();
  });

  it('stops at the end without repeat', () => {
    const { audio, metadata } = setup({ playlist, defaultPlaylistIndex: 2 });
    metadata();
    act(() => { audio().dispatchEvent(new Event('ended')); });
    expect(audio().getAttribute('src')).toBe('/3.mp3');
  });

  it('shuffle plays the others in a random order', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const { audio } = setup({ playlist });
    const shuffleBtn = screen.getByRole('button', { name: 'Shuffle' });
    expect(shuffleBtn).toHaveAttribute('aria-pressed', 'false');
    act(() => { fireEvent.click(shuffleBtn); });
    expect(shuffleBtn).toHaveAttribute('aria-pressed', 'true');
    // Fisher–Yates with random() = 0 turns [1, 2] into [2, 1].
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Next track' })); });
    expect(audio().getAttribute('src')).toBe('/3.mp3');
    random.mockRestore();
  });

  it('sets the OS next and previous track buttons while playing', async () => {
    const handlers = new Map<string, unknown>();
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), {
      mediaSession: { metadata: null, playbackState: 'none', setActionHandler: (a: string, h: unknown) => { if (h) handlers.set(a, h); else handlers.delete(a); } },
    }));
    const { audio, metadata, unmount } = setup({ playlist });
    metadata();
    await act(async () => { await audio().play(); });
    expect(handlers.has('nexttrack')).toBe(true);
    act(() => (handlers.get('nexttrack') as () => void)());
    expect(audio().getAttribute('src')).toBe('/2.mp3');
    unmount();
    expect(handlers.has('nexttrack')).toBe(false);
  });
});

describe('TkxAudioPlayer: waveform', () => {
  it('draws precomputed peaks as the seek bar', () => {
    const { metadata } = setup({ src: '/a.mp3', peaks: [0.1, 0.5, 1, 0.5], waveformBars: 4 });
    metadata(100);
    const seek = screen.getByRole('slider', { name: 'Seek' });
    const paths = seek.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths[0].getAttribute('d')).toContain('M2.15 0h0.7v100');
    expect(seek.querySelector('clipPath rect')).toHaveAttribute('width', '0');
  });

  it('decodes the file when asked and no peaks are given', async () => {
    const decodeAudioData = vi.fn(async () => ({ numberOfChannels: 1, getChannelData: () => new Float32Array([0, 1, 0, 0.5]) }));
    vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = decodeAudioData; });
    const fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    vi.stubGlobal('fetch', fetchMock);
    setup({ src: '/a.mp3', waveform: true, waveformBars: 2 });
    await waitFor(() => expect(screen.getByRole('slider', { name: 'Seek' }).querySelectorAll('path')).toHaveLength(2));
    expect(fetchMock).toHaveBeenCalledWith('/a.mp3', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });
});

describe('TkxAudioPlayer: equalizer', () => {
  it('routes through Web Audio only when asked, with CORS', () => {
    const plain = setup({ src: '/a.mp3' });
    expect(plain.audio().getAttribute('crossorigin')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Equalizer' })).toBeNull();
    cleanup();
    const { audio } = setup({ src: '/a.mp3', equalizer: true });
    expect(audio().getAttribute('crossorigin')).toBe('anonymous');
    expect(contexts).toHaveLength(0);
  });

  it('opens a panel of labelled band sliders that set filter gains', () => {
    const onEqChange = vi.fn();
    setup({ src: '/a.mp3', equalizer: true, onEqChange });
    const toggle = screen.getByRole('button', { name: 'Equalizer' });
    act(() => { fireEvent.click(toggle); });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(contexts).toHaveLength(1);
    expect(filters.map((f) => [f.type, f.frequency.value])).toEqual([
      ['lowshelf', 60], ['peaking', 230], ['peaking', 910], ['peaking', 3600], ['highshelf', 14000],
    ]);
    const group = screen.getByRole('group', { name: 'Equalizer' });
    const bass = within(group).getByRole('slider', { name: '60 Hz' });
    expect(bass).toHaveAttribute('aria-valuetext', '0 dB');
    act(() => { fireEvent.change(bass, { target: { value: '6' } }); });
    expect(onEqChange).toHaveBeenLastCalledWith([6, 0, 0, 0, 0]);
    expect(filters[0].gain.value).toBe(6);
    expect(within(group).getByRole('slider', { name: '60 Hz' })).toHaveAttribute('aria-valuetext', '+6 dB');
  });

  it('presets and reset', () => {
    setup({ src: '/a.mp3', equalizer: true });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Equalizer' })); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Preset' })); });
    act(() => { fireEvent.click(screen.getByRole('menuitemradio', { name: 'Treble boost' })); });
    expect(filters.map((f) => f.gain.value)).toEqual([0, 0, 0, 4, 6]);
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Reset' })); });
    expect(filters.map((f) => f.gain.value)).toEqual([0, 0, 0, 0, 0]);
  });

  it('arrow keys on a band slider do not change the volume', () => {
    const { audio } = setup({ src: '/a.mp3', equalizer: true, defaultVolume: 0.5 });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Equalizer' })); });
    act(() => { fireEvent.keyDown(screen.getByRole('slider', { name: '60 Hz' }), { key: 'ArrowUp' }); });
    expect(audio().volume).toBe(0.5);
  });

  it('starts the graph on play for the visualizer', async () => {
    const { audio, metadata } = setup({ src: '/a.mp3', visualizer: 'wave' });
    metadata();
    expect(contexts).toHaveLength(0);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
    expect(contexts).toHaveLength(1);
    expect(contexts[0].resume).toHaveBeenCalled();
    expect(contexts[0].createMediaElementSource).toHaveBeenCalledWith(audio());
  });
});

describe('TkxAudioPlayer: sleep timer', () => {
  it('pauses after the chosen minutes and shows the time left', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const onSleep = vi.fn();
    const { audio, metadata } = setup({ src: '/a.mp3', sleepTimer: true, onSleep });
    metadata();
    await act(async () => { await audio().play(); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Sleep timer' })); });
    act(() => { fireEvent.click(screen.getByRole('menuitemradio', { name: '5 minutes' })); });
    expect(screen.getByRole('button', { name: 'Sleep timer 5:00' })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByRole('button', { name: 'Sleep timer 4:00' })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(4 * 60_000); });
    expect(audio().paused).toBe(true);
    expect(onSleep).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Sleep timer' })).toBeInTheDocument();
  });

  it('"End of track" stops instead of advancing', () => {
    const onSleep = vi.fn();
    const { audio, ref, metadata } = setup({ playlist, sleepTimer: true, onSleep });
    metadata();
    act(() => ref.current!.setSleepTimer('end'));
    expect(screen.getByRole('button', { name: 'Sleep timer End of track' })).toBeInTheDocument();
    act(() => { audio().dispatchEvent(new Event('ended')); });
    expect(audio().getAttribute('src')).toBe('/1.mp3');
    expect(onSleep).toHaveBeenCalledTimes(1);
  });
});

describe('TkxAudioPlayer: ref', () => {
  it('exposes actions and state', async () => {
    const { ref, audio, metadata } = setup({ playlist, equalizer: true });
    metadata();
    await act(async () => { await ref.current!.play(); });
    expect(ref.current!.getState().playing).toBe(true);
    act(() => ref.current!.seek(42));
    expect(audio().currentTime).toBe(42);
    act(() => ref.current!.next());
    expect(audio().getAttribute('src')).toBe('/2.mp3');
    act(() => ref.current!.setEqGains([3, 3, 3, 3, 3]));
    expect(filters.map((f) => f.gain.value)).toEqual([3, 3, 3, 3, 3]);
    expect(ref.current!.getAnalyser()).toBeInstanceOf(FakeAnalyser);
    expect(ref.current!.getAudioElement()).toBe(audio());
  });
});
