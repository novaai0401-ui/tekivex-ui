import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, fireEvent, cleanup } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useEffect } from 'react';
import {
  useMediaPlayer,
  createHlsEngine,
  isHlsSource,
  sanitizeMediaUrl,
  formatMediaTime,
  formatMediaTimeSpoken,
  type MediaPlayer,
  type UseMediaPlayerOptions,
  type MediaEngine,
} from '../src/headless';

// jsdom has no media pipeline: give the element just enough of one. Setting
// currentTime and the play/pause calls dispatch the events a browser would.
type Fake = HTMLMediaElement & { emit: (type: string) => void; _paused: boolean; _time: number; _duration: number };

function fake(el: HTMLMediaElement, opts: { duration?: number; canPlay?: (type: string) => string; playRejects?: string } = {}): Fake {
  const f = el as Fake;
  f._paused = true;
  f._time = 0;
  f._duration = opts.duration ?? 120;
  f.emit = (type) => f.dispatchEvent(new Event(type));
  Object.defineProperties(f, {
    paused: { configurable: true, get: () => f._paused },
    ended: { configurable: true, get: () => false },
    seeking: { configurable: true, get: () => false },
    readyState: { configurable: true, get: () => 4 },
    duration: { configurable: true, get: () => f._duration },
    buffered: { configurable: true, get: () => ({ length: 1, start: () => 0, end: () => 30 }) },
    currentTime: {
      configurable: true,
      get: () => f._time,
      set: (v: number) => { f._time = v; f.emit('seeking'); f.emit('seeked'); },
    },
  });
  f.canPlayType = vi.fn((type: string) => (opts.canPlay ? opts.canPlay(type) : /^(video|audio)\/(mp4|mpeg|webm|ogg)$/.test(type) ? 'maybe' : '')) as typeof f.canPlayType;
  f.load = vi.fn();
  f.play = vi.fn(() => {
    if (opts.playRejects) return Promise.reject(Object.assign(new Error('blocked'), { name: opts.playRejects }));
    f._paused = false;
    f.emit('play');
    f.emit('playing');
    return Promise.resolve();
  });
  f.pause = vi.fn(() => {
    if (f._paused) return;
    f._paused = true;
    f.emit('pause');
  });
  return f;
}

type FakeOpts = Parameters<typeof fake>[1];

function setup(options: UseMediaPlayerOptions = {}, fakeOpts: FakeOpts = {}) {
  const box: { player: MediaPlayer | null; el: Fake | null } = { player: null, el: null };
  function Harness(props: UseMediaPlayerOptions) {
    const player = useMediaPlayer(props);
    box.player = player;
    useEffect(() => { /* keep latest */ });
    return (
      <div data-testid="box" tabIndex={0} onKeyDown={player.handleKeyDown}>
        <video
          data-testid="video"
          ref={(el) => {
            if (el && !box.el) box.el = fake(el, fakeOpts);
            player.ref(el);
          }}
        />
        <input data-testid="text" />
        <div data-testid="seek" {...player.getSeekSliderProps()} />
        <div data-testid="vol" {...player.getVolumeSliderProps()} />
      </div>
    );
  }
  const utils = render(<Harness {...options} />);
  const p = () => box.player as MediaPlayer;
  const el = () => box.el as Fake;
  const metadata = () => act(() => { el().emit('loadedmetadata'); });
  return { ...utils, p, el, metadata, rerenderWith: (o: UseMediaPlayerOptions) => utils.rerender(<Harness {...o} />), Harness };
}

afterEach(() => cleanup());

describe('helpers', () => {
  it('formats times for display and for screen readers', () => {
    expect(formatMediaTime(83)).toBe('1:23');
    expect(formatMediaTime(3723)).toBe('1:02:03');
    expect(formatMediaTime(NaN)).toBe('0:00');
    expect(formatMediaTimeSpoken(83)).toBe('1 minute 23 seconds');
    expect(formatMediaTimeSpoken(3601)).toBe('1 hour 1 second');
    expect(formatMediaTimeSpoken(0)).toBe('0 seconds');
  });

  it('allows only http, https, blob and relative media URLs', () => {
    expect(sanitizeMediaUrl('https://cdn.example/a.mp4')).toBe('https://cdn.example/a.mp4');
    expect(sanitizeMediaUrl('/media/a.mp4')).toBe('/media/a.mp4');
    expect(sanitizeMediaUrl('blob:https://app.example/1234')).toBe('blob:https://app.example/1234');
    expect(sanitizeMediaUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeMediaUrl('data:video/mp4;base64,AAAA')).toBeNull();
    expect(sanitizeMediaUrl('file:///etc/passwd')).toBeNull();
  });

  it('recognises HLS sources by extension or type', () => {
    expect(isHlsSource({ src: '/live/master.m3u8?token=1' })).toBe(true);
    expect(isHlsSource({ src: '/stream', type: 'application/x-mpegURL' })).toBe(true);
    expect(isHlsSource({ src: '/a.mp4' })).toBe(false);
  });

  it('renders on the server without touching browser globals', () => {
    function Server() {
      const p = useMediaPlayer({ src: '/a.mp4', mediaSession: { title: 'T' } });
      return <video ref={p.ref} />;
    }
    expect(() => renderToString(<Server />)).not.toThrow();
  });
});

describe('sources', () => {
  it('loads the first source the element can play', () => {
    const { el, p } = setup({ src: [{ src: '/a.mkv', type: 'video/x-matroska' }, { src: '/a.mp4', type: 'video/mp4' }] });
    expect(el().getAttribute('src')).toBe('/a.mp4');
    expect(p().sourceIndex).toBe(1);
    expect(p().engine).toBeNull();
  });

  it('drops blocked URLs and reports when nothing is left', () => {
    const onError = vi.fn();
    const { p, el } = setup({ src: 'javascript:alert(1)', onError });
    expect(el().getAttribute('src')).toBeNull();
    expect(p().state.error?.code).toBe('blocked-url');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'blocked-url' }));
  });

  it('reports unsupported when no source can play', () => {
    const { p } = setup({ src: [{ src: '/a.mkv', type: 'video/x-matroska' }] });
    expect(p().state.error?.code).toBe('unsupported');
  });

  it('switches quality keeping the time and play state', async () => {
    const { p, el, metadata } = setup({ src: [{ src: '/720.mp4', label: '720p' }, { src: '/1080.mp4', label: '1080p' }] });
    metadata();
    await act(async () => { await p().play(); });
    act(() => p().seek(42));
    act(() => p().selectSource(1));
    expect(el().getAttribute('src')).toBe('/1080.mp4');
    el()._paused = true;
    metadata();
    expect(el()._time).toBe(42);
    expect(el().play).toHaveBeenCalledTimes(2);
    expect(p().sourceIndex).toBe(1);
  });

  it('applies startTime and autoPlay once metadata loads', () => {
    const { el, metadata } = setup({ src: '/a.mp4', startTime: 30, autoPlay: true });
    metadata();
    expect(el()._time).toBe(30);
    expect(el().play).toHaveBeenCalled();
  });

  it('marks play as blocked when the autoplay policy refuses', async () => {
    const { p } = setup({ src: '/a.mp4' }, { playRejects: 'NotAllowedError' });
    let ok = true;
    await act(async () => { ok = await p().play(); });
    expect(ok).toBe(false);
    expect(p().state.playBlocked).toBe(true);
  });

  it('maps media errors to codes', () => {
    const onError = vi.fn();
    const { el, p } = setup({ src: '/a.mp4', onError });
    Object.defineProperty(el(), 'error', { configurable: true, get: () => ({ code: 2, message: '' }) });
    act(() => el().emit('error'));
    expect(p().state.error?.code).toBe('network');
    act(() => p().retry());
    expect(p().state.error).toBeNull();
  });
});

describe('streaming engines', () => {
  it('lets an engine claim a source, and detaches on unmount', () => {
    const detach = vi.fn();
    const engine: MediaEngine = { name: 'test', canHandle: (s) => s.src.endsWith('.m3u8'), attach: vi.fn(() => detach) };
    const { p, el, unmount } = setup({ src: '/live.m3u8', engines: [engine] });
    expect(engine.attach).toHaveBeenCalledWith(el(), expect.objectContaining({ src: '/live.m3u8' }));
    expect(p().engine).toBe('test');
    unmount();
    expect(detach).toHaveBeenCalled();
  });

  it('createHlsEngine drives an hls.js-like class', () => {
    const instance = { loadSource: vi.fn(), attachMedia: vi.fn(), destroy: vi.fn() };
    const Hls = Object.assign(vi.fn(function () { return instance; }), { isSupported: () => true });
    const { el, unmount } = setup({ src: '/live.m3u8', engines: [createHlsEngine(Hls as never, { lowLatencyMode: true })] });
    expect(Hls).toHaveBeenCalledWith({ lowLatencyMode: true });
    expect(instance.loadSource).toHaveBeenCalledWith('/live.m3u8');
    expect(instance.attachMedia).toHaveBeenCalledWith(el());
    unmount();
    expect(instance.destroy).toHaveBeenCalled();
  });

  it('createHlsEngine leaves native HLS (Safari) alone', () => {
    const Hls = Object.assign(vi.fn(), { isSupported: () => true });
    const { el, p } = setup(
      { src: '/live.m3u8', engines: [createHlsEngine(Hls as never)] },
      { canPlay: (t) => (t === 'application/vnd.apple.mpegurl' ? 'maybe' : '') },
    );
    expect(Hls).not.toHaveBeenCalled();
    expect(el().getAttribute('src')).toBe('/live.m3u8');
    expect(p().engine).toBeNull();
  });
});

describe('playback actions', () => {
  it('plays, pauses and toggles, with callbacks', async () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    const { p, metadata } = setup({ src: '/a.mp4', onPlay, onPause });
    metadata();
    await act(async () => { p().toggle(); });
    expect(p().state.playing).toBe(true);
    expect(onPlay).toHaveBeenCalled();
    act(() => p().toggle());
    expect(p().state.paused).toBe(true);
    expect(onPause).toHaveBeenCalled();
  });

  it('clamps seeks to the duration', () => {
    const { p, el, metadata } = setup({ src: '/a.mp4' }, { duration: 100 });
    metadata();
    act(() => p().seek(500));
    expect(el()._time).toBe(100);
    act(() => p().seekBy(-1000));
    expect(el()._time).toBe(0);
    act(() => p().seekToRatio(0.25));
    expect(el()._time).toBe(25);
  });

  it('steps frames: pauses, then moves by 1/frameRate', async () => {
    const { p, el, metadata } = setup({ src: '/a.mp4', frameRate: 25 });
    metadata();
    await act(async () => { await p().play(); });
    act(() => p().seek(10));
    act(() => p().stepFrame(1));
    expect(el()._paused).toBe(true);
    expect(el()._time).toBeCloseTo(10.04, 5);
    act(() => p().stepFrame(-2));
    expect(el()._time).toBeCloseTo(9.96, 5);
  });

  it('repeats an A-B loop range', async () => {
    const { p, el, metadata } = setup({ src: '/a.mp4' });
    metadata();
    act(() => p().setLoopRange({ start: 20, end: 10 }));
    expect(p().loopRange).toEqual({ start: 10, end: 20 });
    expect(el()._time).toBe(10);
    await act(async () => { await p().play(); });
    el()._time = 20.2;
    act(() => el().emit('timeupdate'));
    expect(el()._time).toBe(10);
    act(() => p().setLoopRange(null));
    expect(p().loopRange).toBeNull();
  });

  it('turning the volume up unmutes, and down to zero mutes', () => {
    const { p, el } = setup({ src: '/a.mp4', defaultMuted: true });
    expect(el().muted).toBe(true);
    act(() => p().setVolume(0.4));
    expect(el().volume).toBeCloseTo(0.4);
    expect(el().muted).toBe(false);
    act(() => p().setVolume(0));
    expect(el().muted).toBe(true);
  });

  it('controlled volume: reports changes and follows the prop', () => {
    const onVolumeChange = vi.fn();
    const { p, el, rerenderWith } = setup({ src: '/a.mp4', volume: 0.5, onVolumeChange });
    expect(el().volume).toBe(0.5);
    act(() => p().setVolume(0.8));
    expect(onVolumeChange).toHaveBeenCalledWith(0.8);
    expect(el().volume).toBe(0.5);
    rerenderWith({ src: '/a.mp4', volume: 0.8, onVolumeChange });
    expect(el().volume).toBe(0.8);
    expect(onVolumeChange).toHaveBeenCalledTimes(1);
  });

  it('steps the playback rate through the list', () => {
    const onPlaybackRateChange = vi.fn();
    const { p, el } = setup({ src: '/a.mp4', playbackRates: [0.5, 1, 2], onPlaybackRateChange });
    act(() => { p().handleKeyDown(new KeyboardEvent('keydown', { key: '>' })); });
    expect(el().playbackRate).toBe(2);
    act(() => { p().handleKeyDown(new KeyboardEvent('keydown', { key: '>' })); });
    expect(el().playbackRate).toBe(2);
    act(() => { p().handleKeyDown(new KeyboardEvent('keydown', { key: '<' })); });
    act(() => { p().handleKeyDown(new KeyboardEvent('keydown', { key: '<' })); });
    expect(el().playbackRate).toBe(0.5);
  });
});

describe('keyboard', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup({ src: '/a.mp4' }, { duration: 100 });
    s.metadata();
  });

  it('Space toggles, arrows seek, J/L jump, digits seek to a percentage', async () => {
    const box = s.getByTestId('box');
    await act(async () => { fireEvent.keyDown(box, { key: ' ' }); });
    expect(s.el()._paused).toBe(false);
    act(() => { fireEvent.keyDown(box, { key: 'ArrowRight' }); });
    expect(s.el()._time).toBe(5);
    act(() => { fireEvent.keyDown(box, { key: 'l' }); });
    expect(s.el()._time).toBe(15);
    act(() => { fireEvent.keyDown(box, { key: '7' }); });
    expect(s.el()._time).toBe(70);
    act(() => { fireEvent.keyDown(box, { key: 'End' }); });
    expect(s.el()._time).toBe(100);
    act(() => { fireEvent.keyDown(box, { key: 'm' }); });
    expect(s.el().muted).toBe(true);
  });

  it('leaves keys alone while typing, and with modifier keys', () => {
    act(() => { fireEvent.keyDown(s.getByTestId('text'), { key: 'k' }); });
    expect(s.el().play).not.toHaveBeenCalled();
    act(() => { fireEvent.keyDown(s.getByTestId('box'), { key: 'k', ctrlKey: true }); });
    expect(s.el().play).not.toHaveBeenCalled();
  });

  it('leaves Space and Enter to the button, link or menu item that has focus', () => {
    const box = s.getByTestId('box');
    const button = document.createElement('button');
    const item = document.createElement('div');
    item.setAttribute('role', 'menuitemradio');
    box.append(button, item);
    for (const target of [button, item]) {
      act(() => { fireEvent.keyDown(target, { key: ' ' }); });
      act(() => { fireEvent.keyDown(target, { key: 'Enter' }); });
    }
    expect(s.el().play).not.toHaveBeenCalled();
    // Other shortcuts still work from a focused button.
    act(() => { fireEvent.keyDown(button, { key: 'm' }); });
    expect(s.el().muted).toBe(true);
  });

  it('can be turned off or remapped', () => {
    cleanup();
    const off = setup({ src: '/a.mp4', keyboard: false });
    act(() => { fireEvent.keyDown(off.getByTestId('box'), { key: ' ' }); });
    expect(off.el().play).not.toHaveBeenCalled();
    cleanup();
    const remapped = setup({ src: '/a.mp4', keyboard: { mute: ['x'] } });
    act(() => { fireEvent.keyDown(remapped.getByTestId('box'), { key: 'm' }); });
    expect(remapped.el().muted).toBe(false);
    act(() => { fireEvent.keyDown(remapped.getByTestId('box'), { key: 'x' }); });
    expect(remapped.el().muted).toBe(true);
  });
});

describe('ARIA sliders', () => {
  it('the seek slider speaks the time and handles its own keys', () => {
    const s = setup({ src: '/a.mp4' }, { duration: 296 });
    s.metadata();
    act(() => s.p().seek(83));
    const seek = s.getByTestId('seek');
    expect(seek.getAttribute('role')).toBe('slider');
    expect(seek.getAttribute('aria-valuemax')).toBe('296');
    expect(seek.getAttribute('aria-valuenow')).toBe('83');
    expect(seek.getAttribute('aria-valuetext')).toBe('1 minute 23 seconds of 4 minutes 56 seconds');
    act(() => { fireEvent.keyDown(seek, { key: 'PageUp' }); });
    expect(s.el()._time).toBe(93);
    act(() => { fireEvent.keyDown(seek, { key: 'Home' }); });
    expect(s.el()._time).toBe(0);
  });

  it('is disabled before metadata and says Live for a live stream', () => {
    const s = setup({ src: '/a.mp4' }, { duration: NaN });
    expect(s.getByTestId('seek').getAttribute('aria-disabled')).toBe('true');
    s.el()._duration = Infinity;
    s.metadata();
    expect(s.getByTestId('seek').getAttribute('aria-valuetext')).toBe('Live');
  });

  it('labels are translatable', () => {
    const s = setup({ src: '/a.mp4', labels: { seek: 'Suchen', volume: 'Lautstärke', timeOf: (a, b) => `${a} von ${b}` } }, { duration: 60 });
    s.metadata();
    expect(s.getByTestId('seek').getAttribute('aria-label')).toBe('Suchen');
    expect(s.getByTestId('vol').getAttribute('aria-label')).toBe('Lautstärke');
    expect(s.getByTestId('seek').getAttribute('aria-valuetext')).toBe('0 seconds von 1 minute');
  });

  it('the volume slider reports a percentage or Muted', () => {
    const s = setup({ src: '/a.mp4', defaultVolume: 0.5 });
    const vol = s.getByTestId('vol');
    expect(vol.getAttribute('aria-valuetext')).toBe('50%');
    act(() => { fireEvent.keyDown(vol, { key: 'ArrowUp' }); });
    expect(s.el().volume).toBeCloseTo(0.55);
    act(() => { fireEvent.keyDown(vol, { key: 'Home' }); });
    expect(s.getByTestId('vol').getAttribute('aria-valuetext')).toBe('Muted');
  });
});

describe('Media Session', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'mediaSession');
  const handlers = new Map<string, unknown>();
  beforeEach(() => {
    handlers.clear();
    const session = {
      metadata: null as unknown,
      playbackState: 'none',
      setActionHandler: (a: string, h: unknown) => { if (h) handlers.set(a, h); else handlers.delete(a); },
    };
    Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session });
    (globalThis as { MediaMetadata?: unknown }).MediaMetadata = class { constructor(init: object) { Object.assign(this, init); } };
  });
  afterEach(() => {
    if (original) Object.defineProperty(navigator, 'mediaSession', original);
    else delete (navigator as { mediaSession?: unknown }).mediaSession;
    delete (globalThis as { MediaMetadata?: unknown }).MediaMetadata;
  });

  it('claims the session on play and releases it on unmount', async () => {
    const s = setup({
      src: '/a.mp3',
      mediaSession: { title: 'Episode 1', artist: 'Host', artwork: [{ src: 'javascript:x' }, { src: '/cover.png', sizes: '512x512' }] },
    });
    s.metadata();
    expect(handlers.size).toBe(0);
    await act(async () => { await s.p().play(); });
    const session = navigator.mediaSession as unknown as { metadata: { title: string; artwork: { src: string }[] }; playbackState: string };
    expect(session.metadata.title).toBe('Episode 1');
    expect(session.metadata.artwork.map((a) => a.src)).toEqual(['/cover.png']);
    expect(session.playbackState).toBe('playing');
    expect([...handlers.keys()]).toEqual(expect.arrayContaining(['play', 'pause', 'seekto', 'seekforward', 'seekbackward']));
    act(() => (handlers.get('seekto') as (d: { seekTime: number }) => void)({ seekTime: 12 }));
    expect(s.el()._time).toBe(12);
    s.unmount();
    expect(handlers.size).toBe(0);
  });

  it('mediaSession: false leaves the session alone', async () => {
    const s = setup({ src: '/a.mp3', mediaSession: false });
    s.metadata();
    await act(async () => { await s.p().play(); });
    expect(handlers.size).toBe(0);
  });
});
