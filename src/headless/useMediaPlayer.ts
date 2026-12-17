'use client';

// ── useMediaPlayer ───────────────────────────────────────────────────────────
// Headless engine for an <audio> or <video> element: state, actions, a shared
// keyboard model, ARIA slider props, A-B looping, frame stepping, the Media
// Session API and pluggable streaming engines (e.g. hls.js) — with no styles
// and no runtime dependencies. TkxVideoPlayer and TkxAudioPlayer are built on
// it; apps can build fully custom players on the same behaviour.
//
// @example
// const player = useMediaPlayer({ src: '/talk.mp4' });
// return (
//   <div onKeyDown={player.handleKeyDown} tabIndex={0}>
//     <video ref={player.ref} />
//     <button onClick={player.toggle}>{player.state.playing ? 'Pause' : 'Play'}</button>
//     <div {...player.getSeekSliderProps()} />
//   </div>
// );
//
// SSR-safe: nothing reads window, document or navigator during render.
// ─────────────────────────────────────────────────────────────────────────────

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefCallback,
} from 'react';
import { sanitizeHref } from '../engine/security';

// ── URLs ─────────────────────────────────────────────────────────────────────

/** URL schemes a media element may load: web URLs and object URLs. */
export const MEDIA_URL_SCHEMES: readonly string[] = /*#__PURE__*/ Object.freeze(['http:', 'https:', 'blob:']);

/**
 * Allow-list a media URL (`src`, `<source>`, `<track>`, `poster`, artwork).
 * Accepts `http:`, `https:`, `blob:` and relative URLs; returns `null` for
 * anything else (`javascript:`, `data:`, `file:` …).
 */
export function sanitizeMediaUrl(url: unknown): string | null {
  return sanitizeHref(url, { schemes: MEDIA_URL_SCHEMES, allowDataImages: false });
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface MediaSourceItem {
  src: string;
  /** MIME type, e.g. `video/mp4` or `application/vnd.apple.mpegurl`. */
  type?: string;
  /** Shown in a quality / source menu, e.g. `1080p`. */
  label?: string;
}

export type MediaSourceInput = string | MediaSourceItem | readonly MediaSourceItem[];

/**
 * A streaming engine takes over sources the browser cannot play natively,
 * such as HLS outside Safari. See {@link createHlsEngine}.
 */
export interface MediaEngine {
  name: string;
  /** Return true to load this source through the engine. */
  canHandle(source: MediaSourceItem, media: HTMLMediaElement): boolean;
  /** Attach to the element and start loading; return a detach function. */
  attach(media: HTMLMediaElement, source: MediaSourceItem): void | (() => void);
}

export interface MediaSessionArtwork {
  src: string;
  sizes?: string;
  type?: string;
}

/** What the operating system shows on the lock screen, notification or headset. */
export interface MediaSessionInfo {
  title?: string;
  artist?: string;
  album?: string;
  artwork?: MediaSessionArtwork[];
}

export interface MediaTimeRange {
  start: number;
  end: number;
}

export type MediaPlayerErrorCode =
  | 'aborted'
  | 'network'
  | 'decode'
  | 'unsupported'
  | 'blocked-url'
  | 'engine'
  | 'unknown';

export interface MediaPlayerError {
  code: MediaPlayerErrorCode;
  message: string;
}

export interface MediaPlayerState {
  /** Playing and not stalled. */
  playing: boolean;
  paused: boolean;
  ended: boolean;
  /** Stalled waiting for data. */
  waiting: boolean;
  seeking: boolean;
  currentTime: number;
  /** Seconds; 0 before metadata loads, `Infinity` for a live stream. */
  duration: number;
  live: boolean;
  buffered: MediaTimeRange[];
  /** End of the buffered range that contains the current time. */
  bufferedEnd: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  loop: boolean;
  /** HTMLMediaElement.readyState (0–4). */
  readyState: number;
  error: MediaPlayerError | null;
  /** `play()` was refused, usually by the browser's autoplay policy. */
  playBlocked: boolean;
  pictureInPicture: boolean;
  fullscreen: boolean;
}

export type MediaShortcut =
  | 'toggle'
  | 'seekBackward'
  | 'seekForward'
  | 'jumpBackward'
  | 'jumpForward'
  | 'volumeUp'
  | 'volumeDown'
  | 'mute'
  | 'fullscreen'
  | 'pictureInPicture'
  | 'start'
  | 'end'
  | 'previousFrame'
  | 'nextFrame'
  | 'slower'
  | 'faster'
  | 'seekPercent';

/** Key values (`KeyboardEvent.key`) for each action. */
export type MediaKeyMap = Record<MediaShortcut, readonly string[]>;

export const DEFAULT_MEDIA_KEYS: MediaKeyMap = /*#__PURE__*/ Object.freeze({
  toggle: [' ', 'k', 'K'],
  seekBackward: ['ArrowLeft'],
  seekForward: ['ArrowRight'],
  jumpBackward: ['j', 'J'],
  jumpForward: ['l', 'L'],
  volumeUp: ['ArrowUp'],
  volumeDown: ['ArrowDown'],
  mute: ['m', 'M'],
  fullscreen: ['f', 'F'],
  pictureInPicture: ['i', 'I'],
  start: ['Home'],
  end: ['End'],
  previousFrame: [','],
  nextFrame: ['.'],
  slower: ['<'],
  faster: ['>'],
  seekPercent: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
}) as MediaKeyMap;

export interface MediaPlayerLabels {
  seek: string;
  volume: string;
  live: string;
  muted: string;
  /** Spoken time, e.g. "1 minute 23 seconds". */
  formatTime: (seconds: number) => string;
  /** Seek slider value text, e.g. "1 minute 23 seconds of 4 minutes". */
  timeOf: (current: string, duration: string) => string;
}

export const DEFAULT_MEDIA_LABELS: MediaPlayerLabels = {
  seek: 'Seek',
  volume: 'Volume',
  live: 'Live',
  muted: 'Muted',
  formatTime: formatMediaTimeSpoken,
  timeOf: (current, duration) => `${current} of ${duration}`,
};

export const DEFAULT_PLAYBACK_RATES: readonly number[] = /*#__PURE__*/ Object.freeze([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);

export interface UseMediaPlayerOptions {
  /** One URL, one source, or alternatives (formats or qualities) in order of preference. */
  src?: MediaSourceInput;
  /** Index into the sources to load instead of the first playable one. */
  defaultSourceIndex?: number;
  autoPlay?: boolean;
  /** Seconds to start from once metadata loads. */
  startTime?: number;

  volume?: number;
  defaultVolume?: number;
  onVolumeChange?: (volume: number) => void;
  muted?: boolean;
  defaultMuted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  playbackRate?: number;
  defaultPlaybackRate?: number;
  onPlaybackRateChange?: (rate: number) => void;
  loop?: boolean;
  defaultLoop?: boolean;
  onLoopChange?: (loop: boolean) => void;

  /** Rates the `slower` / `faster` shortcuts step through. */
  playbackRates?: readonly number[];
  /** Seconds for ←/→ and the seek slider's arrow keys. Default 5. */
  seekStep?: number;
  /** Seconds for J/L and the slider's Page Up/Down. Default 10. */
  jumpStep?: number;
  /** Volume change per ↑/↓, 0–1. Default 0.05. */
  volumeStep?: number;
  /** For frame stepping. Default 30. */
  frameRate?: number;
  /** `false` turns shortcuts off; an object overrides keys per action. */
  keyboard?: boolean | Partial<MediaKeyMap>;
  /** Element the fullscreen shortcut and `toggleFullscreen()` use. Default: the media element. */
  getFullscreenElement?: () => Element | null;

  /** Lock-screen / notification metadata and controls. `false` leaves the Media Session alone. */
  mediaSession?: MediaSessionInfo | false;
  /** Streaming engines, tried in order before native playback. */
  engines?: readonly MediaEngine[];
  labels?: Partial<MediaPlayerLabels>;

  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onSeeked?: (currentTime: number) => void;
  onLoadedMetadata?: (duration: number) => void;
  onError?: (error: MediaPlayerError) => void;
  onSourceChange?: (source: MediaSourceItem | null, index: number) => void;
}

export interface SliderProps {
  role: 'slider';
  tabIndex: number;
  'aria-label': string;
  'aria-valuemin': number;
  'aria-valuemax': number;
  'aria-valuenow': number;
  'aria-valuetext': string;
  'aria-disabled'?: boolean;
  onKeyDown: (e: ReactKeyboardEvent) => void;
}

export interface MediaPlayer {
  /** Attach to an `<audio>` or `<video>` element. */
  ref: RefCallback<HTMLMediaElement>;
  media: HTMLMediaElement | null;
  state: MediaPlayerState;
  /** Sanitized sources; URLs that failed the allow-list are left out. */
  sources: MediaSourceItem[];
  /** Index into `sources` that is loaded, or -1. */
  sourceIndex: number;
  /** Name of the engine playing the current source, or null for native. */
  engine: string | null;
  loopRange: MediaTimeRange | null;
  playbackRates: readonly number[];

  play: () => Promise<boolean>;
  pause: () => void;
  toggle: () => void;
  stop: () => void;
  seek: (seconds: number) => void;
  seekBy: (seconds: number) => void;
  /** Seek to a fraction (0–1) of the duration, e.g. from a pointer position. */
  seekToRatio: (ratio: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  setLoop: (loop: boolean) => void;
  /** Repeat between two times; `null` clears. */
  setLoopRange: (range: MediaTimeRange | null) => void;
  /** Pause and move by whole frames (negative steps back). */
  stepFrame: (frames?: number) => void;
  /** Load another of `sources` (quality switch), keeping time and play state. */
  selectSource: (index: number) => void;
  /** Reload the current source after an error. */
  retry: () => void;
  togglePictureInPicture: () => Promise<void>;
  toggleFullscreen: (element?: Element | null) => Promise<void>;
  /** Shortcut handler for the player's container. Returns true when it handled the key. */
  handleKeyDown: (e: KeyboardEvent | ReactKeyboardEvent) => boolean;
  getSeekSliderProps: (overrides?: { label?: string }) => SliderProps;
  getVolumeSliderProps: (overrides?: { label?: string }) => SliderProps;
}

// ── Time formatting ──────────────────────────────────────────────────────────

/** `83` → `1:23`, `3723` → `1:02:03`. */
export function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** `83` → `1 minute 23 seconds`: for `aria-valuetext`, which screen readers speak. */
export function formatMediaTimeSpoken(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const parts: string[] = [];
  if (h) parts.push(part(h, 'hour'));
  if (m) parts.push(part(m, 'minute'));
  if (s || parts.length === 0) parts.push(part(s, 'second'));
  return parts.join(' ');
}

// ── Streaming: hls.js adapter ────────────────────────────────────────────────

/** The part of the hls.js API the adapter uses. */
export interface HlsInstanceLike {
  loadSource(url: string): void;
  attachMedia(media: HTMLMediaElement): void;
  destroy(): void;
}

export interface HlsClassLike {
  new (config?: object): HlsInstanceLike;
  isSupported(): boolean;
}

const HLS_TYPES = /^application\/(vnd\.apple\.mpegurl|x-mpegurl)$/i;

/** True for an `.m3u8` URL or an HLS MIME type. */
export function isHlsSource(source: MediaSourceItem): boolean {
  return (source.type ? HLS_TYPES.test(source.type) : false) || /\.m3u8(?:[?#]|$)/i.test(source.src);
}

/**
 * Wrap hls.js as a {@link MediaEngine} without depending on it:
 *
 * ```ts
 * import Hls from 'hls.js';
 * useMediaPlayer({ src: '/live.m3u8', engines: [createHlsEngine(Hls)] });
 * ```
 *
 * Browsers that play HLS natively (Safari, iOS) keep native playback.
 */
export function createHlsEngine(Hls: HlsClassLike, config?: object): MediaEngine {
  return {
    name: 'hls',
    canHandle(source, media) {
      if (!isHlsSource(source)) return false;
      if (media.canPlayType('application/vnd.apple.mpegurl')) return false;
      return Hls.isSupported();
    },
    attach(media, source) {
      const hls = new Hls(config);
      hls.loadSource(source.src);
      hls.attachMedia(media);
      return () => hls.destroy();
    },
  };
}

// ── Internals ────────────────────────────────────────────────────────────────

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function normalizeSources(input: MediaSourceInput | undefined): { list: MediaSourceItem[]; blocked: number } {
  if (input === undefined || input === null || input === '') return { list: [], blocked: 0 };
  const raw: MediaSourceItem[] = typeof input === 'string' ? [{ src: input }] : Array.isArray(input) ? [...input] : [input as MediaSourceItem];
  const list: MediaSourceItem[] = [];
  let blocked = 0;
  for (const s of raw) {
    const src = s && sanitizeMediaUrl(s.src);
    if (src) list.push({ ...s, src });
    else blocked++;
  }
  return { list, blocked };
}

function readRanges(ranges: TimeRanges | null | undefined): MediaTimeRange[] {
  const out: MediaTimeRange[] = [];
  if (!ranges) return out;
  for (let i = 0; i < ranges.length; i++) out.push({ start: ranges.start(i), end: ranges.end(i) });
  return out;
}

const MEDIA_ERRORS: Record<number, MediaPlayerErrorCode> = { 1: 'aborted', 2: 'network', 3: 'decode', 4: 'unsupported' };
const ERROR_TEXT: Record<MediaPlayerErrorCode, string> = {
  aborted: 'Loading was aborted.',
  network: 'A network error stopped the media from loading.',
  decode: 'The media could not be decoded.',
  unsupported: 'This media format is not supported.',
  'blocked-url': 'The media URL was blocked: only http, https, blob and relative URLs are allowed.',
  engine: 'The streaming engine failed to load the media.',
  unknown: 'The media could not be played.',
};

const mediaError = (code: MediaPlayerErrorCode, message?: string): MediaPlayerError => ({ code, message: message || ERROR_TEXT[code] });

const INITIAL: MediaPlayerState = {
  playing: false,
  paused: true,
  ended: false,
  waiting: false,
  seeking: false,
  currentTime: 0,
  duration: 0,
  live: false,
  buffered: [],
  bufferedEnd: 0,
  volume: 1,
  muted: false,
  playbackRate: 1,
  loop: false,
  readyState: 0,
  error: null,
  playBlocked: false,
  pictureInPicture: false,
  fullscreen: false,
};

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'image', 'range'].includes(type);
  }
  return false;
}

const ACTIVATING_ROLES = /^(button|link|menuitem|menuitemradio|menuitemcheckbox|option|checkbox|radio|switch|tab|treeitem)$/;

/** Space and Enter on a button, link or similar control activate that control, not the player. */
function isActivationTarget(target: EventTarget | null, key: string): boolean {
  if (key !== ' ' && key !== 'Enter') return false;
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.tagName === 'BUTTON' || el.tagName === 'SUMMARY' || (el.tagName === 'A' && el.hasAttribute('href'))) return true;
  if (el.tagName === 'INPUT') return true;
  return ACTIVATING_ROLES.test(el.getAttribute('role') ?? '');
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useMediaPlayer(options: UseMediaPlayerOptions = {}): MediaPlayer {
  const opts = useRef(options);
  opts.current = options;

  const [media, setMedia] = useState<HTMLMediaElement | null>(null);
  // A callback ref that changes each render (inline, or merged with another
  // ref) is called with null and then the same element on every commit.
  // Storing both re-renders each time, which loops on React 18. So the
  // element is stored only when it changes, and a detach is confirmed a
  // microtask later, once React has had the chance to re-attach.
  const attached = useRef<HTMLMediaElement | null>(null);
  const stored = useRef<HTMLMediaElement | null>(null);
  const ref = useCallback<RefCallback<HTMLMediaElement>>((el) => {
    attached.current = el;
    if (el) {
      if (stored.current !== el) { stored.current = el; setMedia(el); }
      return;
    }
    queueMicrotask(() => {
      if (attached.current === null && stored.current !== null) { stored.current = null; setMedia(null); }
    });
  }, []);

  const [state, setState] = useState<MediaPlayerState>(() => ({
    ...INITIAL,
    volume: clamp(options.volume ?? options.defaultVolume ?? 1, 0, 1),
    muted: options.muted ?? options.defaultMuted ?? false,
    playbackRate: options.playbackRate ?? options.defaultPlaybackRate ?? 1,
    loop: options.loop ?? options.defaultLoop ?? false,
  }));
  const patch = useCallback((p: Partial<MediaPlayerState>) => setState((s) => ({ ...s, ...p })), []);

  const labels = useMemo(() => ({ ...DEFAULT_MEDIA_LABELS, ...options.labels }), [options.labels]);
  const playbackRates = options.playbackRates ?? DEFAULT_PLAYBACK_RATES;

  // Sources: re-load only when their content changes, not their identity.
  const normalized = useMemo(() => normalizeSources(options.src), [options.src]);
  const sourcesKey = JSON.stringify(normalized.list);
  const sources = useMemo(() => normalized.list, [sourcesKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [forcedIndex, setForcedIndex] = useState<number | null>(options.defaultSourceIndex ?? null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<{ index: number; engine: string | null }>({ index: -1, engine: null });
  const [loopRange, setLoopRangeState] = useState<MediaTimeRange | null>(null);
  const loopRangeRef = useRef<MediaTimeRange | null>(null);
  loopRangeRef.current = loopRange;

  // What to restore after a source switch, and whether the start time is done.
  const resume = useRef<{ time: number; play: boolean } | null>(null);
  const started = useRef(false);
  const reported = useRef({ volume: state.volume, muted: state.muted, rate: state.playbackRate, loop: state.loop });

  const fail = useCallback((err: MediaPlayerError) => {
    patch({ error: err, waiting: false });
    opts.current.onError?.(err);
  }, [patch]);

  const play = useCallback(async (): Promise<boolean> => {
    const m = media;
    if (!m) return false;
    try {
      const p = m.play() as Promise<void> | undefined;
      if (p && typeof p.then === 'function') await p;
      patch({ playBlocked: false });
      return true;
    } catch (e) {
      // NotAllowedError: autoplay policy. AbortError: a later pause()/load() won.
      if ((e as DOMException)?.name === 'NotAllowedError') patch({ playBlocked: true });
      return false;
    }
  }, [media, patch]);

  // ── Load the chosen source (native or engine) ───────────────────────────────
  useEffect(() => {
    if (!media) return;
    const list = sources;
    const engines = opts.current.engines ?? [];
    let detach: void | (() => void);

    const choose = (): { index: number; engine: MediaEngine | null } | null => {
      const consider = (i: number) => {
        const s = list[i];
        const engine = engines.find((e) => { try { return e.canHandle(s, media); } catch { return false; } }) ?? null;
        if (engine) return { index: i, engine };
        if (!s.type || media.canPlayType(s.type) !== '') return { index: i, engine: null };
        return null;
      };
      if (forcedIndex !== null && list[forcedIndex]) return consider(forcedIndex) ?? { index: forcedIndex, engine: null };
      for (let i = 0; i < list.length; i++) {
        const c = consider(i);
        if (c) return c;
      }
      return null;
    };

    patch({ error: null, waiting: false, playBlocked: false });
    // New media (not a quality switch or retry): apply startTime / autoPlay again.
    if (!resume.current) started.current = false;
    const pick = list.length ? choose() : null;
    if (!pick) {
      setLoaded({ index: -1, engine: null });
      if (normalized.blocked > 0 && list.length === 0) fail(mediaError('blocked-url'));
      else if (list.length > 0) fail(mediaError('unsupported'));
      opts.current.onSourceChange?.(null, -1);
      return;
    }

    const source = list[pick.index];
    setLoaded({ index: pick.index, engine: pick.engine?.name ?? null });
    opts.current.onSourceChange?.(source, pick.index);
    if (pick.engine) {
      media.removeAttribute('src');
      try {
        detach = pick.engine.attach(media, source);
      } catch (e) {
        fail(mediaError('engine', e instanceof Error ? e.message : undefined));
      }
    } else {
      media.src = source.src;
      try { media.load(); } catch { /* jsdom and some embedded webviews */ }
    }
    return () => {
      if (typeof detach === 'function') {
        try { detach(); } catch { /* ignore */ }
      }
    };
  }, [media, sources, forcedIndex, reloadKey, normalized.blocked, patch, fail]);

  // ── Apply controlled / default settings to the element ─────────────────────
  useEffect(() => {
    if (!media) return;
    const o = opts.current;
    media.volume = clamp(o.volume ?? o.defaultVolume ?? 1, 0, 1);
    media.muted = o.muted ?? o.defaultMuted ?? false;
    media.defaultMuted = media.muted;
    media.playbackRate = o.playbackRate ?? o.defaultPlaybackRate ?? 1;
    media.loop = o.loop ?? o.defaultLoop ?? false;
  }, [media]);
  useEffect(() => { if (media && options.volume !== undefined) media.volume = clamp(options.volume, 0, 1); }, [media, options.volume]);
  useEffect(() => { if (media && options.muted !== undefined) media.muted = options.muted; }, [media, options.muted]);
  useEffect(() => { if (media && options.playbackRate !== undefined) media.playbackRate = options.playbackRate; }, [media, options.playbackRate]);
  useEffect(() => { if (media && options.loop !== undefined) media.loop = options.loop; }, [media, options.loop]);

  // ── Element events → state ──────────────────────────────────────────────────
  useEffect(() => {
    if (!media) return;
    const m = media;

    const timing = (): Partial<MediaPlayerState> => {
      const buffered = readRanges(m.buffered);
      const t = m.currentTime;
      const containing = buffered.find((r) => t >= r.start - 0.5 && t <= r.end);
      const duration = m.duration === Infinity ? Infinity : Number.isFinite(m.duration) ? m.duration : 0;
      return { currentTime: t, duration, live: duration === Infinity, buffered, bufferedEnd: containing ? containing.end : 0 };
    };
    const playback = (): Partial<MediaPlayerState> => ({
      paused: m.paused,
      ended: m.ended,
      seeking: m.seeking,
      readyState: m.readyState,
    });
    const sync = (extra: Partial<MediaPlayerState> = {}) =>
      setState((s) => {
        const next = { ...s, ...playback(), ...timing(), ...extra };
        next.playing = !next.paused && !next.ended && !next.waiting;
        return next;
      });

    const on: Record<string, () => void> = {
      loadstart: () => sync({ waiting: false }),
      loadedmetadata: () => {
        const r = resume.current;
        if (r) {
          resume.current = null;
          if (r.time > 0 && Number.isFinite(m.duration)) m.currentTime = Math.min(r.time, m.duration);
          if (r.play) void play();
        } else if (!started.current) {
          started.current = true;
          const start = opts.current.startTime;
          if (start && start > 0) m.currentTime = Number.isFinite(m.duration) ? Math.min(start, m.duration) : start;
          if (opts.current.autoPlay) void play();
        }
        sync();
        opts.current.onLoadedMetadata?.(m.duration);
      },
      durationchange: () => sync(),
      progress: () => sync(),
      timeupdate: () => {
        const range = loopRangeRef.current;
        if (range && !m.paused && m.currentTime >= range.end) m.currentTime = range.start;
        sync();
        opts.current.onTimeUpdate?.(m.currentTime, m.duration);
      },
      play: () => { sync({ playBlocked: false, ended: false }); opts.current.onPlay?.(); },
      playing: () => sync({ waiting: false }),
      pause: () => { sync({ waiting: false }); opts.current.onPause?.(); },
      waiting: () => sync({ waiting: true }),
      canplay: () => sync({ waiting: false }),
      seeking: () => sync(),
      seeked: () => { sync(); opts.current.onSeeked?.(m.currentTime); },
      ended: () => {
        const range = loopRangeRef.current;
        if (range) { m.currentTime = range.start; void play(); return; }
        sync();
        opts.current.onEnded?.();
      },
      volumechange: () => {
        sync({ volume: m.volume, muted: m.muted });
        const r = reported.current;
        if (m.volume !== r.volume) { r.volume = m.volume; opts.current.onVolumeChange?.(m.volume); }
        if (m.muted !== r.muted) { r.muted = m.muted; opts.current.onMutedChange?.(m.muted); }
      },
      ratechange: () => {
        sync({ playbackRate: m.playbackRate });
        const r = reported.current;
        if (m.playbackRate !== r.rate) { r.rate = m.playbackRate; opts.current.onPlaybackRateChange?.(m.playbackRate); }
      },
      error: () => {
        const code = MEDIA_ERRORS[m.error?.code ?? 0] ?? 'unknown';
        fail(mediaError(code, m.error?.message || undefined));
      },
      emptied: () => sync({ currentTime: 0, duration: 0, buffered: [], bufferedEnd: 0 }),
      enterpictureinpicture: () => patch({ pictureInPicture: true }),
      leavepictureinpicture: () => patch({ pictureInPicture: false }),
    };

    for (const [name, fn] of Object.entries(on)) m.addEventListener(name, fn);
    const onFullscreen = () => {
      const fs = typeof document !== 'undefined' ? document.fullscreenElement : null;
      patch({ fullscreen: !!fs && (fs === m || fs.contains(m)) });
    };
    if (typeof document !== 'undefined') document.addEventListener('fullscreenchange', onFullscreen);
    sync({ volume: m.volume, muted: m.muted, playbackRate: m.playbackRate, loop: m.loop });
    return () => {
      for (const [name, fn] of Object.entries(on)) m.removeEventListener(name, fn);
      if (typeof document !== 'undefined') document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [media, play, patch, fail]);

  // ── Actions ─────────────────────────────────────────────────────────────────
  const pause = useCallback(() => { media?.pause(); }, [media]);
  const toggle = useCallback(() => {
    if (!media) return;
    if (media.paused || media.ended) void play();
    else media.pause();
  }, [media, play]);
  const seek = useCallback((seconds: number) => {
    if (!media || !Number.isFinite(seconds)) return;
    const max = Number.isFinite(media.duration) ? media.duration : seconds;
    media.currentTime = clamp(seconds, 0, Math.max(0, max));
    setState((s) => ({ ...s, currentTime: media.currentTime }));
  }, [media]);
  const stop = useCallback(() => { if (media) { media.pause(); seek(0); } }, [media, seek]);
  const seekBy = useCallback((delta: number) => { if (media) seek(media.currentTime + delta); }, [media, seek]);
  const seekToRatio = useCallback((ratio: number) => {
    if (media && Number.isFinite(media.duration)) seek(clamp(ratio, 0, 1) * media.duration);
  }, [media, seek]);

  const setMuted = useCallback((next: boolean) => {
    const o = opts.current;
    if (o.muted !== undefined) { reported.current.muted = next; o.onMutedChange?.(next); return; }
    if (media) media.muted = next;
  }, [media]);
  const toggleMute = useCallback(() => { setMuted(!(media?.muted ?? state.muted)); }, [media, setMuted, state.muted]);
  const setVolume = useCallback((v: number) => {
    const next = clamp(v, 0, 1);
    const o = opts.current;
    if (o.volume !== undefined) { reported.current.volume = next; o.onVolumeChange?.(next); }
    else if (media) media.volume = next;
    // Turning the volume up unmutes; down to zero mutes.
    const isMuted = o.muted ?? media?.muted ?? false;
    if (next > 0 && isMuted) setMuted(false);
    else if (next === 0 && !isMuted) setMuted(true);
  }, [media, setMuted]);
  const setPlaybackRate = useCallback((rate: number) => {
    if (!Number.isFinite(rate) || rate <= 0) return;
    const o = opts.current;
    if (o.playbackRate !== undefined) { reported.current.rate = rate; o.onPlaybackRateChange?.(rate); return; }
    if (media) media.playbackRate = rate;
  }, [media]);
  const setLoop = useCallback((loop: boolean) => {
    const o = opts.current;
    if (o.loop === undefined && media) media.loop = loop;
    patch({ loop: o.loop ?? loop });
    if (reported.current.loop !== loop) { reported.current.loop = loop; o.onLoopChange?.(loop); }
  }, [media, patch]);
  useEffect(() => { if (options.loop !== undefined) patch({ loop: options.loop }); }, [options.loop, patch]);

  const setLoopRange = useCallback((range: MediaTimeRange | null) => {
    if (!range) { setLoopRangeState(null); return; }
    const start = Math.max(0, Math.min(range.start, range.end));
    const end = Math.max(range.start, range.end);
    if (end - start < 0.1) return;
    setLoopRangeState({ start, end });
    if (media && (media.currentTime < start || media.currentTime >= end)) seek(start);
  }, [media, seek]);

  const stepFrame = useCallback((frames = 1) => {
    if (!media) return;
    media.pause();
    seekBy(frames / (opts.current.frameRate ?? 30));
  }, [media, seekBy]);

  const selectSource = useCallback((index: number) => {
    if (!sources[index]) return;
    if (media) resume.current = { time: media.currentTime, play: !media.paused && !media.ended };
    setForcedIndex(index);
  }, [media, sources]);

  const retry = useCallback(() => {
    if (media) resume.current = { time: media.currentTime, play: false };
    setReloadKey((k) => k + 1);
  }, [media]);

  const togglePictureInPicture = useCallback(async () => {
    if (typeof document === 'undefined' || !media) return;
    const doc = document as Document & { pictureInPictureElement?: Element | null; exitPictureInPicture?: () => Promise<void> };
    const video = media as HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> };
    try {
      if (doc.pictureInPictureElement) await doc.exitPictureInPicture?.();
      else await video.requestPictureInPicture?.();
    } catch { /* unsupported, or refused without a user gesture */ }
  }, [media]);

  const toggleFullscreen = useCallback(async (element?: Element | null) => {
    if (typeof document === 'undefined') return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        const target = element ?? opts.current.getFullscreenElement?.() ?? media;
        await target?.requestFullscreen?.();
      }
    } catch { /* unsupported, or refused without a user gesture */ }
  }, [media]);

  // ── Keyboard ────────────────────────────────────────────────────────────────
  const keyMap = useMemo<MediaKeyMap | null>(() => {
    const k = options.keyboard;
    if (k === false) return null;
    return k && typeof k === 'object' ? { ...DEFAULT_MEDIA_KEYS, ...k } : DEFAULT_MEDIA_KEYS;
  }, [options.keyboard]);

  const actionFor = useCallback((key: string): MediaShortcut | null => {
    if (!keyMap) return null;
    for (const action of Object.keys(keyMap) as MediaShortcut[]) {
      if (keyMap[action].includes(key)) return action;
    }
    return null;
  }, [keyMap]);

  const stepRate = useCallback((dir: 1 | -1) => {
    const current = media?.playbackRate ?? state.playbackRate;
    const rates = [...playbackRates].sort((a, b) => a - b);
    const next = dir > 0 ? rates.find((r) => r > current + 1e-9) : [...rates].reverse().find((r) => r < current - 1e-9);
    if (next !== undefined) setPlaybackRate(next);
  }, [media, state.playbackRate, playbackRates, setPlaybackRate]);

  const handleKeyDown = useCallback((e: KeyboardEvent | ReactKeyboardEvent): boolean => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return false;
    if (isTypingTarget(e.target) || isActivationTarget(e.target, e.key)) return false;
    const action = actionFor(e.key);
    if (!action || !media) return false;
    const o = opts.current;
    const seekStep = o.seekStep ?? 5;
    const jumpStep = o.jumpStep ?? 10;
    const volumeStep = o.volumeStep ?? 0.05;
    switch (action) {
      case 'toggle': toggle(); break;
      case 'seekBackward': seekBy(-seekStep); break;
      case 'seekForward': seekBy(seekStep); break;
      case 'jumpBackward': seekBy(-jumpStep); break;
      case 'jumpForward': seekBy(jumpStep); break;
      case 'volumeUp': setVolume(media.volume + volumeStep); break;
      case 'volumeDown': setVolume(media.volume - volumeStep); break;
      case 'mute': toggleMute(); break;
      case 'fullscreen': void toggleFullscreen(); break;
      case 'pictureInPicture': void togglePictureInPicture(); break;
      case 'start': seek(0); break;
      case 'end': if (Number.isFinite(media.duration)) seek(media.duration); break;
      case 'previousFrame': stepFrame(-1); break;
      case 'nextFrame': stepFrame(1); break;
      case 'slower': stepRate(-1); break;
      case 'faster': stepRate(1); break;
      case 'seekPercent': seekToRatio(Number(e.key) / 10); break;
    }
    e.preventDefault();
    return true;
  }, [actionFor, media, toggle, seekBy, setVolume, toggleMute, toggleFullscreen, togglePictureInPicture, seek, stepFrame, stepRate, seekToRatio]);

  // ── ARIA sliders ────────────────────────────────────────────────────────────
  const getSeekSliderProps = useCallback((overrides: { label?: string } = {}): SliderProps => {
    const { currentTime, duration, live } = state;
    const known = Number.isFinite(duration) && duration > 0;
    const text = live
      ? labels.live
      : labels.timeOf(labels.formatTime(currentTime), labels.formatTime(known ? duration : 0));
    return {
      role: 'slider',
      tabIndex: 0,
      'aria-label': overrides.label ?? labels.seek,
      'aria-valuemin': 0,
      'aria-valuemax': known ? Math.round(duration) : 0,
      'aria-valuenow': known ? Math.round(Math.min(currentTime, duration)) : 0,
      'aria-valuetext': text,
      ...(known ? {} : { 'aria-disabled': true }),
      onKeyDown: (e) => {
        const o = opts.current;
        const step = o.seekStep ?? 5;
        const jump = o.jumpStep ?? 10;
        const map: Record<string, () => void> = {
          ArrowRight: () => seekBy(step),
          ArrowUp: () => seekBy(step),
          ArrowLeft: () => seekBy(-step),
          ArrowDown: () => seekBy(-step),
          PageUp: () => seekBy(jump),
          PageDown: () => seekBy(-jump),
          Home: () => seek(0),
          End: () => { if (media && Number.isFinite(media.duration)) seek(media.duration); },
        };
        const fn = map[e.key];
        if (!fn) return;
        e.preventDefault();
        e.stopPropagation();
        fn();
      },
    };
  }, [state, labels, media, seek, seekBy]);

  const getVolumeSliderProps = useCallback((overrides: { label?: string } = {}): SliderProps => {
    const pct = Math.round((state.muted ? 0 : state.volume) * 100);
    return {
      role: 'slider',
      tabIndex: 0,
      'aria-label': overrides.label ?? labels.volume,
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': pct,
      'aria-valuetext': state.muted ? labels.muted : `${pct}%`,
      onKeyDown: (e) => {
        const step = opts.current.volumeStep ?? 0.05;
        const v = media?.volume ?? state.volume;
        const map: Record<string, () => void> = {
          ArrowRight: () => setVolume(v + step),
          ArrowUp: () => setVolume(v + step),
          ArrowLeft: () => setVolume(v - step),
          ArrowDown: () => setVolume(v - step),
          PageUp: () => setVolume(v + step * 4),
          PageDown: () => setVolume(v - step * 4),
          Home: () => setVolume(0),
          End: () => setVolume(1),
        };
        const fn = map[e.key];
        if (!fn) return;
        e.preventDefault();
        e.stopPropagation();
        fn();
      },
    };
  }, [state.muted, state.volume, labels, media, setVolume]);

  // ── Media Session ───────────────────────────────────────────────────────────
  const sessionKey = options.mediaSession === false ? '' : JSON.stringify(options.mediaSession ?? null);
  useEffect(() => {
    if (!media || options.mediaSession === false) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => { void play(); }],
      ['pause', () => media.pause()],
      ['stop', () => { media.pause(); seek(0); }],
      ['seekbackward', (d) => seekBy(-(d.seekOffset ?? opts.current.jumpStep ?? 10))],
      ['seekforward', (d) => seekBy(d.seekOffset ?? opts.current.jumpStep ?? 10)],
      ['seekto', (d) => { if (d.seekTime !== undefined) seek(d.seekTime); }],
    ];
    const claim = () => {
      const info = opts.current.mediaSession || {};
      const MM = (globalThis as { MediaMetadata?: typeof MediaMetadata }).MediaMetadata;
      if (MM && (info.title || info.artist || info.album || info.artwork)) {
        const artwork = (info.artwork ?? [])
          .map((a) => ({ ...a, src: sanitizeMediaUrl(a.src) ?? '' }))
          .filter((a) => a.src);
        try {
          session.metadata = new MM({ title: info.title ?? '', artist: info.artist ?? '', album: info.album ?? '', artwork });
        } catch { /* ignore */ }
      }
      for (const [action, handler] of actions) {
        try { session.setActionHandler(action, handler); } catch { /* action not supported */ }
      }
      owned = true;
    };
    let owned = false;
    // The last player to start playing owns the session.
    const onPlay = () => { claim(); session.playbackState = 'playing'; };
    const onPause = () => { if (owned) session.playbackState = 'paused'; };
    media.addEventListener('play', onPlay);
    media.addEventListener('pause', onPause);
    if (!media.paused) onPlay();
    return () => {
      media.removeEventListener('play', onPlay);
      media.removeEventListener('pause', onPause);
      if (owned) {
        for (const [action] of actions) {
          try { session.setActionHandler(action, null); } catch { /* ignore */ }
        }
        session.playbackState = 'none';
      }
    };
  }, [media, sessionKey, play, seek, seekBy]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ref,
    media,
    state,
    sources,
    sourceIndex: loaded.index,
    engine: loaded.engine,
    loopRange,
    playbackRates,
    play,
    pause,
    toggle,
    stop,
    seek,
    seekBy,
    seekToRatio,
    setVolume,
    setMuted,
    toggleMute,
    setPlaybackRate,
    setLoop,
    setLoopRange,
    stepFrame,
    selectSource,
    retry,
    togglePictureInPicture,
    toggleFullscreen,
    handleKeyDown,
    getSeekSliderProps,
    getVolumeSliderProps,
  };
}
