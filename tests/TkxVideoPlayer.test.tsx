import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createRef, type ReactNode } from 'react';
import { ThemeProvider, quantumDark } from '../src/themes';
import { TkxVideoPlayer, type TkxVideoPlayerHandle, type TkxVideoPlayerProps } from '../src/components/TkxVideoPlayer';

// jsdom has no media pipeline. These prototype stubs give every <video> just
// enough of one: play/pause dispatch events, currentTime dispatches seeked.
type Fake = HTMLVideoElement & { _paused?: boolean; _time?: number; _duration?: number };
const proto = HTMLMediaElement.prototype;
const PROPS = ['paused', 'ended', 'seeking', 'readyState', 'duration', 'buffered', 'currentTime'] as const;
const METHODS = ['play', 'pause', 'load', 'canPlayType'] as const;
let saved: Record<string, PropertyDescriptor | undefined> = {};

beforeEach(() => {
  saved = {};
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
});

afterEach(() => {
  cleanup();
  for (const [k, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(proto, k, d);
    else delete (proto as unknown as Record<string, unknown>)[k];
  }
});

const W = ({ children }: { children: ReactNode }) => <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;

function setup(props: TkxVideoPlayerProps = { src: '/a.mp4' }) {
  const ref = createRef<TkxVideoPlayerHandle>();
  const utils = render(<TkxVideoPlayer ref={ref} {...props} />, { wrapper: W });
  const video = () => utils.container.querySelector('video') as Fake;
  const metadata = (duration = 120) => act(() => {
    video()._duration = duration;
    video().dispatchEvent(new Event('loadedmetadata'));
    video().dispatchEvent(new Event('durationchange'));
  });
  return { ...utils, ref, video, metadata };
}

describe('TkxVideoPlayer: compatibility', () => {
  it('names the player region after the title and shows the title', () => {
    setup({ src: '/a.mp4', title: 'Keynote' });
    expect(screen.getByRole('region', { name: 'Keynote' })).toBeInTheDocument();
    expect(screen.getByText('Keynote')).toBeInTheDocument();
  });

  it('keeps the old props working: string src, muted, loop, startTime', () => {
    const { video, metadata } = setup({ src: '/a.mp4', muted: true, loop: true, startTime: 12 });
    expect(video().getAttribute('src')).toBe('/a.mp4');
    expect(video().muted).toBe(true);
    expect(video().loop).toBe(true);
    metadata();
    expect(video().currentTime).toBe(12);
  });

  it('accepts the old { src, type }[] form', () => {
    const { video } = setup({ src: [{ src: '/a.webm', type: 'video/webm' }, { src: '/a.mp4', type: 'video/mp4' }] });
    expect(video().getAttribute('src')).toBe('/a.webm');
  });

  it('renders on the server', () => {
    expect(() => renderToString(<W><TkxVideoPlayer src="/a.mp4" title="T" playlist={[{ src: '/b.mp4' }]} showPlaylist /></W>)).not.toThrow();
  });
});

describe('TkxVideoPlayer: security', () => {
  it('drops unsafe poster, track and source URLs', () => {
    const { container, video } = setup({
      src: 'javascript:alert(1)',
      poster: 'javascript:alert(2)',
      subtitles: [{ label: 'EN', src: 'javascript:alert(3)', lang: 'en' }, { label: 'FR', src: '/fr.vtt', lang: 'fr' }],
      allowDownload: true,
    });
    expect(video().getAttribute('poster')).toBeNull();
    expect(video().getAttribute('src')).toBeNull();
    const tracks = container.querySelectorAll('track');
    expect(tracks).toHaveLength(1);
    expect(tracks[0].getAttribute('src')).toBe('/fr.vtt');
    expect(container.querySelector('a[download]')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('This video address is not allowed.');
  });

  it('accepts raster data: posters but not SVG ones', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const a = setup({ src: '/a.mp4', poster: png });
    expect(a.video().getAttribute('poster')).toBe(png);
    cleanup();
    const b = setup({ src: '/a.mp4', poster: 'data:image/svg+xml,<svg onload="alert(1)"/>' });
    expect(b.video().getAttribute('poster')).toBeNull();
  });

  it('only lets plain CSS values into caption styles', () => {
    const { container } = setup({
      src: '/a.mp4',
      captionStyle: { fontSize: '1.5rem', color: 'red;}</style><script>x</script>', background: 'rgba(0,0,0,0.8)' },
    });
    const css = container.querySelector('style')!.textContent!;
    expect(css).toMatch(/video::cue\{font-size:1\.5rem;background:rgba\(0,0,0,0\.8\)\}/);
    expect(css).not.toContain('script');
  });
});

describe('TkxVideoPlayer: controls', () => {
  it('plays and pauses from the button, and the big play button goes once started', async () => {
    const onPlay = vi.fn();
    const { video, metadata } = setup({ src: '/a.mp4', onPlay });
    metadata();
    const play = screen.getAllByRole('button', { name: 'Play' });
    expect(play).toHaveLength(2);
    await act(async () => { fireEvent.click(play[1]); });
    expect(video().play).toHaveBeenCalled();
    expect(onPlay).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Pause' })); });
    expect(video().paused).toBe(true);
  });

  it('the seek slider speaks the position', () => {
    const { metadata, ref } = setup({ src: '/a.mp4' });
    metadata(296);
    act(() => ref.current!.seek(83));
    const slider = screen.getByRole('slider', { name: 'Seek' });
    expect(slider).toHaveAttribute('aria-valuetext', '1 minute 23 seconds of 4 minutes 56 seconds');
    act(() => { fireEvent.keyDown(slider, { key: 'ArrowRight' }); });
    expect(slider).toHaveAttribute('aria-valuenow', '93');
  });

  it('skip buttons and keys use seekStep', () => {
    const { metadata, video } = setup({ src: '/a.mp4', seekStep: 15 });
    metadata();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Skip forward 15 seconds' })); });
    expect(video().currentTime).toBe(15);
    act(() => { fireEvent.keyDown(screen.getByRole('region'), { key: 'ArrowLeft' }); });
    expect(video().currentTime).toBe(0);
  });

  it('Space on a control activates it and does not toggle playback', () => {
    const { video, metadata } = setup({ src: '/a.mp4' });
    metadata();
    const mute = screen.getByRole('button', { name: 'Mute' });
    act(() => { fireEvent.keyDown(mute, { key: ' ' }); });
    expect(video().play).not.toHaveBeenCalled();
    act(() => { fireEvent.keyDown(mute, { key: 'm' }); });
    expect(video().muted).toBe(true);
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeInTheDocument();
  });

  it('the volume slider reports and changes the volume', () => {
    const onVolumeChange = vi.fn();
    const { video } = setup({ src: '/a.mp4', defaultVolume: 0.5, onVolumeChange });
    const vol = screen.getByRole('slider', { name: 'Volume' });
    expect(vol).toHaveAttribute('aria-valuetext', '50%');
    act(() => { fireEvent.keyDown(vol, { key: 'ArrowUp' }); });
    expect(video().volume).toBeCloseTo(0.6);
    expect(onVolumeChange).toHaveBeenLastCalledWith(expect.closeTo(0.6, 5));
  });

  it('M mutes and unmutes', () => {
    const { video } = setup({ src: '/a.mp4' });
    const region = screen.getByRole('region');
    act(() => { fireEvent.keyDown(region, { key: 'm' }); });
    expect(video().muted).toBe(true);
    act(() => { fireEvent.keyDown(region, { key: 'm' }); });
    expect(video().muted).toBe(false);
  });

  it('can turn shortcuts off', () => {
    const { video } = setup({ src: '/a.mp4', keyboard: false });
    act(() => { fireEvent.keyDown(screen.getByRole('region'), { key: 'm' }); });
    expect(video().muted).toBe(false);
  });

  it('shows live streams as LIVE without skip buttons', () => {
    const { metadata } = setup({ src: '/live.m3u8' });
    metadata(Infinity);
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Skip/ })).toBeNull();
    expect(screen.getByRole('slider', { name: 'Seek' })).toHaveAttribute('aria-valuetext', 'Live');
  });

  it('shows an error with Retry, which reloads', () => {
    const onError = vi.fn();
    const { video } = setup({ src: '/a.mp4', onError });
    Object.defineProperty(video(), 'error', { configurable: true, get: () => ({ code: 2, message: '' }) });
    act(() => { video().dispatchEvent(new Event('error')); });
    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'network' }));
    const loads = (video().load as ReturnType<typeof vi.fn>).mock.calls.length;
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect((video().load as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(loads);
  });
});

describe('TkxVideoPlayer: menus', () => {
  it('speed menu: keyboard opens, moves, selects and returns focus', () => {
    const onPlaybackRateChange = vi.fn();
    const { video } = setup({ src: '/a.mp4', onPlaybackRateChange });
    const button = screen.getByRole('button', { name: 'Playback speed 1×' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    act(() => { fireEvent.keyDown(button, { key: 'ArrowDown' }); });
    const menu = screen.getByRole('menu', { name: 'Playback speed 1×' });
    const normal = within(menu).getByRole('menuitemradio', { name: 'Normal' });
    expect(normal).toHaveAttribute('aria-checked', 'true');
    expect(document.activeElement).toBe(normal);
    act(() => { fireEvent.keyDown(normal, { key: 'ArrowDown' }); });
    const faster = within(menu).getByRole('menuitemradio', { name: '1.25×' });
    expect(document.activeElement).toBe(faster);
    act(() => { fireEvent.keyDown(faster, { key: 'Enter' }); });
    expect(video().playbackRate).toBe(1.25);
    expect(onPlaybackRateChange).toHaveBeenCalledWith(1.25);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Playback speed 1.25×' }));
  });

  it('Escape closes a menu, and arrow keys in it do not change the volume', () => {
    const { video } = setup({ src: '/a.mp4', defaultVolume: 0.5 });
    act(() => { fireEvent.click(screen.getByRole('button', { name: /Playback speed/ })); });
    const item = screen.getAllByRole('menuitemradio')[0];
    act(() => { fireEvent.keyDown(item, { key: 'ArrowUp' }); });
    expect(video().volume).toBe(0.5);
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('quality menu switches source', () => {
    const onSourceChange = vi.fn();
    const { video } = setup({
      src: [{ src: '/720.mp4', label: '720p' }, { src: '/1080.mp4', label: '1080p' }],
      onSourceChange,
    });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Quality 720p' })); });
    act(() => { fireEvent.click(screen.getByRole('menuitemradio', { name: '1080p' })); });
    expect(video().getAttribute('src')).toBe('/1080.mp4');
    expect(screen.getByRole('button', { name: 'Quality 1080p' })).toBeInTheDocument();
    expect(onSourceChange).toHaveBeenLastCalledWith(expect.objectContaining({ label: '1080p' }), 1);
  });

  it('subtitles menu starts on the default track', () => {
    setup({ src: '/a.mp4', subtitles: [{ label: 'English', src: '/en.vtt', lang: 'en' }, { label: 'Français', src: '/fr.vtt', lang: 'fr', default: true }] });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Subtitles' })); });
    expect(screen.getByRole('menuitemradio', { name: 'Français' })).toHaveAttribute('aria-checked', 'true');
    act(() => { fireEvent.click(screen.getByRole('menuitemradio', { name: 'Off' })); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Subtitles' })); });
    expect(screen.getByRole('menuitemradio', { name: 'Off' })).toHaveAttribute('aria-checked', 'true');
  });
});

describe('TkxVideoPlayer: playlist', () => {
  const playlist = [
    { src: '/one.mp4', title: 'One' },
    { src: '/two.mp4', title: 'Two' },
    { src: '/three.mp4', title: 'Three' },
  ];

  it('next and previous move through the list', () => {
    const onPlaylistIndexChange = vi.fn();
    const { video } = setup({ playlist, onPlaylistIndexChange, showPlaylist: true });
    expect(screen.getByRole('button', { name: 'Previous video' })).toBeDisabled();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Next video' })); });
    expect(video().getAttribute('src')).toBe('/two.mp4');
    expect(screen.getByRole('region', { name: 'Two' })).toBeInTheDocument();
    expect(onPlaylistIndexChange).toHaveBeenCalledWith(1);
    const nav = screen.getByRole('navigation', { name: 'Playlist' });
    expect(within(nav).getByRole('button', { name: '2. Two' })).toHaveAttribute('aria-current', 'true');
    act(() => { fireEvent.click(within(nav).getByRole('button', { name: '3. Three' })); });
    expect(video().getAttribute('src')).toBe('/three.mp4');
    expect(screen.getByRole('button', { name: 'Next video' })).toBeDisabled();
  });

  it('advances and keeps playing when an item ends', async () => {
    const { video, metadata } = setup({ playlist });
    metadata();
    await act(async () => { await video().play(); });
    act(() => { video()._paused = true; video().dispatchEvent(new Event('ended')); });
    expect(video().getAttribute('src')).toBe('/two.mp4');
    const plays = (video().play as ReturnType<typeof vi.fn>).mock.calls.length;
    metadata();
    expect((video().play as ReturnType<typeof vi.fn>).mock.calls.length).toBe(plays + 1);
  });

  it('autoAdvance={false} stays on the item', () => {
    const { video, metadata } = setup({ playlist, autoAdvance: false });
    metadata();
    act(() => { video().dispatchEvent(new Event('ended')); });
    expect(video().getAttribute('src')).toBe('/one.mp4');
  });

  it('can be controlled', () => {
    const { video, rerender } = setup({ playlist, playlistIndex: 2 });
    expect(video().getAttribute('src')).toBe('/three.mp4');
    rerender(<TkxVideoPlayer playlist={playlist} playlistIndex={0} />);
    expect(video().getAttribute('src')).toBe('/one.mp4');
  });
});

describe('TkxVideoPlayer: features', () => {
  it('exposes actions and state through the ref', async () => {
    const { ref, video, metadata } = setup({ src: '/a.mp4' });
    metadata();
    await act(async () => { await ref.current!.play(); });
    expect(ref.current!.getState().playing).toBe(true);
    act(() => ref.current!.seek(30));
    act(() => ref.current!.setVolume(0.25));
    act(() => ref.current!.setPlaybackRate(1.5));
    expect(video().currentTime).toBe(30);
    expect(video().volume).toBeCloseTo(0.25);
    expect(video().playbackRate).toBe(1.5);
    expect(ref.current!.getVideoElement()).toBe(video());
    act(() => ref.current!.stepFrame(1));
    expect(video().paused).toBe(true);
  });

  it('A-B repeat: set start, set end, clear', () => {
    const { ref, metadata } = setup({ src: '/a.mp4', allowLoopRange: true });
    metadata();
    act(() => ref.current!.seek(10));
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Repeat from here' })); });
    act(() => ref.current!.seek(20));
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Repeat to here' })); });
    expect(screen.getByRole('button', { name: 'Stop repeating' })).toBeInTheDocument();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Stop repeating' })); });
    expect(screen.getByRole('button', { name: 'Repeat from here' })).toBeInTheDocument();
  });

  it('theater mode toggles and reports', () => {
    const onTheaterChange = vi.fn();
    const { container } = setup({ src: '/a.mp4', allowTheater: true, onTheaterChange });
    const btn = screen.getByRole('button', { name: 'Theater mode' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    act(() => { fireEvent.click(btn); });
    expect(onTheaterChange).toHaveBeenCalledWith(true);
    expect(container.querySelector('[data-theater]')).toHaveAttribute('data-theater', 'true');
    expect(screen.getByRole('button', { name: 'Exit theater mode' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows a scrub preview from a thumbnail function, with a safe URL only', () => {
    const thumbnails = vi.fn((t: number) => (t < 60 ? `/thumbs/${Math.floor(t)}.jpg` : 'javascript:alert(1)'));
    const { container, metadata } = setup({ src: '/a.mp4', thumbnails });
    metadata(120);
    const seek = screen.getByRole('slider', { name: 'Seek' });
    seek.getBoundingClientRect = () => ({ left: 0, width: 100, top: 0, height: 6, right: 100, bottom: 6, x: 0, y: 0, toJSON: () => ({}) });
    act(() => { fireEvent.pointerMove(seek, { clientX: 25 }); });
    expect(container.querySelector('img')).toHaveAttribute('src', '/thumbs/30.jpg');
    act(() => { fireEvent.pointerMove(seek, { clientX: 75 }); });
    expect(container.querySelector('img')).toBeNull();
    expect(seek).toHaveTextContent('1:30');
  });

  it('positions a sprite-sheet preview', () => {
    const { metadata } = setup({ src: '/a.mp4', thumbnails: { sprite: '/sprite.jpg', width: 160, height: 90, columns: 5, interval: 10 } });
    metadata(120);
    const seek = screen.getByRole('slider', { name: 'Seek' });
    seek.getBoundingClientRect = () => ({ left: 0, width: 120, top: 0, height: 6, right: 120, bottom: 6, x: 0, y: 0, toJSON: () => ({}) });
    act(() => { fireEvent.pointerMove(seek, { clientX: 72 }); });
    const frame = seek.querySelector<HTMLElement>('[style*="sprite.jpg"]')!;
    expect(frame.style.backgroundPosition).toBe('-320px -90px');
  });

  it('translates labels and renders slots', () => {
    setup({
      src: '/a.mp4',
      labels: { play: 'Abspielen', mute: 'Stumm', seek: 'Suchen' },
      controlsEnd: (p) => <button type="button" onClick={() => p.seek(0)}>Custom</button>,
      overlay: <span>Watermark</span>,
    });
    expect(screen.getAllByRole('button', { name: 'Abspielen' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Stumm' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Suchen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Custom' })).toBeInTheDocument();
    expect(screen.getByText('Watermark')).toBeInTheDocument();
  });

  it('hides fullscreen and its shortcut when not allowed', () => {
    setup({ src: '/a.mp4', allowFullscreen: false });
    expect(screen.queryByRole('button', { name: 'Fullscreen' })).toBeNull();
  });
});
