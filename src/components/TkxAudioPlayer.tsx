'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { useTheme } from '../themes';
import { sanitizeString } from '../engine/security';
import { useReducedMotion } from '../hooks';
import { useControllable } from '../headless/useControllable';
import {
  useMediaPlayer,
  formatMediaTime,
  DEFAULT_MEDIA_LABELS,
  type MediaEngine,
  type MediaKeyMap,
  type MediaPlayer,
  type MediaPlayerError,
  type MediaPlayerErrorCode,
  type MediaPlayerLabels,
  type MediaPlayerState,
  type MediaSessionInfo,
  type MediaSourceInput,
  type MediaSourceItem,
  type MediaTimeRange,
} from '../headless/useMediaPlayer';
import { CtrlBtn, MEDIA_ICONS, MenuButton, SvgIcon, sanitizeImageUrl } from './media/controls';
import {
  DEFAULT_EQ_BANDS,
  DEFAULT_EQ_PRESETS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  decodeAudioPeaks,
  formatFrequency,
  getAudioGraph,
  resamplePeaks,
  type AudioGraph,
} from './media/audio';

export {
  DEFAULT_EQ_BANDS,
  DEFAULT_EQ_PRESETS,
  computePeaks,
  decodeAudioPeaks,
  resamplePeaks,
} from './media/audio';

// ── Types ────────────────────────────────────────────────────────────────────

export interface AudioChapter {
  /** Start time in seconds. */
  time: number;
  label: string;
}

export interface AudioTrack {
  src: MediaSourceInput;
  title?: string;
  artist?: string;
  album?: string;
  /** Cover image URL. */
  artwork?: string;
  chapters?: AudioChapter[];
  /** Precomputed waveform peaks (any length; resampled to the bar count). */
  peaks?: readonly number[];
}

export type AudioRepeatMode = 'off' | 'all' | 'one';

/** Minutes until playback pauses, `'end'` for the end of the current track, or `null` for off. */
export type AudioSleepTimer = number | 'end' | null;

/** Content for a slot: a node, or a function that gets the player's state and actions. */
export type AudioSlot = ReactNode | ((player: MediaPlayer) => ReactNode);

export interface AudioPlayerLabels extends MediaPlayerLabels {
  /** Name of the player region when there is no title. */
  player: string;
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  skipBack: (seconds: number) => string;
  skipForward: (seconds: number) => string;
  previous: string;
  next: string;
  speed: string;
  normalSpeed: string;
  repeat: string;
  repeatModes: Record<AudioRepeatMode, string>;
  shuffle: string;
  loopStart: string;
  loopEnd: string;
  loopClear: string;
  sleepTimer: string;
  sleepOff: string;
  sleepMinutes: (minutes: number) => string;
  sleepEndOfTrack: string;
  equalizer: string;
  equalizerPreset: string;
  equalizerReset: string;
  /** Spoken value of an equalizer slider, e.g. "+3 dB". */
  decibels: (db: number) => string;
  chapters: string;
  playlist: string;
  /** Name of a playlist item that has no title. */
  track: (index: number) => string;
  download: string;
  retry: string;
  loading: string;
  errors: Record<MediaPlayerErrorCode, string>;
}

export const DEFAULT_AUDIO_LABELS: AudioPlayerLabels = {
  ...DEFAULT_MEDIA_LABELS,
  player: 'Audio player',
  play: 'Play',
  pause: 'Pause',
  mute: 'Mute',
  unmute: 'Unmute',
  skipBack: (s) => `Skip back ${s} seconds`,
  skipForward: (s) => `Skip forward ${s} seconds`,
  previous: 'Previous track',
  next: 'Next track',
  speed: 'Playback speed',
  normalSpeed: 'Normal',
  repeat: 'Repeat',
  repeatModes: { off: 'off', all: 'all tracks', one: 'this track' },
  shuffle: 'Shuffle',
  loopStart: 'Repeat from here',
  loopEnd: 'Repeat to here',
  loopClear: 'Stop repeating',
  sleepTimer: 'Sleep timer',
  sleepOff: 'Off',
  sleepMinutes: (m) => `${m} minutes`,
  sleepEndOfTrack: 'End of track',
  equalizer: 'Equalizer',
  equalizerPreset: 'Preset',
  equalizerReset: 'Reset',
  decibels: (db) => `${db > 0 ? '+' : ''}${db} dB`,
  chapters: 'Chapters',
  playlist: 'Playlist',
  track: (i) => `Track ${i + 1}`,
  download: 'Download',
  retry: 'Retry',
  loading: 'Loading',
  errors: {
    aborted: 'Loading was stopped.',
    network: 'The audio could not be loaded. Check your connection.',
    decode: 'The audio could not be decoded.',
    // Browsers report an unreachable URL this way too.
    unsupported: 'This audio could not be played. The address may be wrong, or the format is not supported.',
    'blocked-url': 'This audio address is not allowed.',
    engine: 'The audio stream failed.',
    unknown: 'The audio could not be played.',
  },
};

/** Actions available through the component's `ref`. */
export interface TkxAudioPlayerHandle {
  play: () => Promise<boolean>;
  pause: () => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  seekBy: (seconds: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setLoopRange: (range: MediaTimeRange | null) => void;
  /** Switch source or quality, keeping time and play state. */
  selectSource: (index: number) => void;
  /** Go to a playlist item. */
  selectTrack: (index: number) => void;
  next: () => void;
  previous: () => void;
  setSleepTimer: (timer: AudioSleepTimer) => void;
  setEqGains: (gains: readonly number[]) => void;
  getState: () => MediaPlayerState;
  /** The underlying `<audio>` element. */
  getAudioElement: () => HTMLAudioElement | null;
  /** The Web Audio analyser, once the equalizer or visualizer has started; for custom visuals. */
  getAnalyser: () => AnalyserNode | null;
}

export interface TkxAudioPlayerProps {
  /** One URL, one source, or alternatives. Ignored when `playlist` is set. */
  src?: MediaSourceInput;
  title?: string;
  artist?: string;
  album?: string;
  artwork?: string;
  chapters?: AudioChapter[];
  peaks?: readonly number[];

  /** `full` (default) or `compact`, a single row. */
  layout?: 'full' | 'compact';
  width?: string | number;

  // Playlist
  playlist?: AudioTrack[];
  playlistIndex?: number;
  defaultPlaylistIndex?: number;
  onPlaylistIndexChange?: (index: number) => void;
  /** Play the next track when one ends. Default true. */
  autoAdvance?: boolean;
  /** Show the track list. Default: in the full layout when there is more than one track. */
  showPlaylist?: boolean;
  repeat?: AudioRepeatMode;
  defaultRepeat?: AudioRepeatMode;
  onRepeatChange?: (mode: AudioRepeatMode) => void;
  shuffle?: boolean;
  defaultShuffle?: boolean;
  onShuffleChange?: (shuffle: boolean) => void;

  // Waveform
  /** Draw a waveform as the seek bar. With no `peaks`, the file is downloaded and decoded (needs CORS). Default: on when `peaks` are given. */
  waveform?: boolean;
  /** Number of waveform bars. Default 120. */
  waveformBars?: number;
  /** Pixels. Default 56. */
  waveformHeight?: number;

  // Web Audio (off unless asked for)
  /** Show an equalizer. Routes audio through Web Audio: cross-origin files need CORS. */
  equalizer?: boolean;
  /** Centre frequencies in Hz. Default 60, 230, 910, 3600 and 14000. */
  equalizerBands?: readonly number[];
  /** Named gain sets for the bands. Default presets exist for the default bands. */
  equalizerPresets?: Readonly<Record<string, readonly number[]>>;
  eqGains?: readonly number[];
  defaultEqGains?: readonly number[];
  onEqChange?: (gains: number[]) => void;
  /** A live spectrum (`bars`) or oscilloscope (`wave`). Uses Web Audio like the equalizer. Off with reduced motion. */
  visualizer?: boolean | 'bars' | 'wave';

  // Sleep timer
  /** Show the sleep-timer menu. */
  sleepTimer?: boolean;
  /** Minutes offered. Default 5, 15, 30, 45 and 60. */
  sleepTimerOptions?: readonly number[];
  /** Called when the sleep timer pauses playback. */
  onSleep?: () => void;

  // Playback
  autoPlay?: boolean;
  muted?: boolean;
  startTime?: number;
  preload?: 'none' | 'metadata' | 'auto';
  crossOrigin?: 'anonymous' | 'use-credentials';
  defaultSourceIndex?: number;
  engines?: readonly MediaEngine[];
  allowDownload?: boolean;
  allowLoopRange?: boolean;
  /** List the chapters below the player (full layout). Default true when there are chapters. */
  showChapters?: boolean;

  // Controlled values
  volume?: number;
  defaultVolume?: number;
  onVolumeChange?: (volume: number) => void;
  onMutedChange?: (muted: boolean) => void;
  playbackRate?: number;
  defaultPlaybackRate?: number;
  onPlaybackRateChange?: (rate: number) => void;

  // Behaviour
  playbackRates?: readonly number[];
  /** Seconds for the skip-back button. Default 15. */
  skipBackStep?: number;
  /** Seconds for the skip-forward button. Default 30. */
  skipForwardStep?: number;
  keyboard?: boolean | Partial<MediaKeyMap>;
  /** OS media controls. Default: built from the title, artist, album and artwork. `false` leaves them alone. */
  mediaSession?: MediaSessionInfo | false;

  // Customization
  controlsStart?: AudioSlot;
  controlsEnd?: AudioSlot;
  labels?: Partial<AudioPlayerLabels>;

  // Events
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onSeeked?: (currentTime: number) => void;
  onLoadedMetadata?: (duration: number) => void;
  onError?: (error: MediaPlayerError) => void;
  onSourceChange?: (source: MediaSourceItem | null, index: number) => void;

  className?: string;
  style?: CSSProperties;
}

// ── Utilities ────────────────────────────────────────────────────────────────

const AUDIO_RATES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SLEEP_OPTIONS: readonly number[] = [5, 15, 30, 45, 60];
const EMPTY: never[] = [];
const REPEAT_ORDER: AudioRepeatMode[] = ['off', 'all', 'one'];

const renderSlot = (slot: AudioSlot, player: MediaPlayer) => (typeof slot === 'function' ? slot(player) : slot);
const rateLabel = (rate: number) => `${rate}×`;

function chapterAt(chapters: AudioChapter[], t: number): AudioChapter | null {
  let found: AudioChapter | null = null;
  for (const c of chapters) if (t >= c.time) found = c;
  return found;
}

function shuffled(count: number, first: number): number[] {
  const rest = Array.from({ length: count }, (_, i) => i).filter((i) => i !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [first, ...rest];
}

/** One SVG path of centred bars, `peaks` 0–1, in a `bars` × 100 box. */
function barsPath(peaks: number[]): string {
  let d = '';
  peaks.forEach((p, i) => {
    const h = Math.max(4, p * 100);
    d += `M${i + 0.15} ${(100 - h) / 2}h0.7v${h}h-0.7z`;
  });
  return d;
}

// ── Component ────────────────────────────────────────────────────────────────

type MenuName = 'speed' | 'sleep' | 'preset';

export const TkxAudioPlayer = forwardRef<TkxAudioPlayerHandle, TkxAudioPlayerProps>(function TkxAudioPlayer(
  {
    src,
    title,
    artist,
    album,
    artwork,
    chapters,
    peaks,
    layout = 'full',
    width = '100%',
    playlist,
    playlistIndex,
    defaultPlaylistIndex = 0,
    onPlaylistIndexChange,
    autoAdvance = true,
    showPlaylist,
    repeat,
    defaultRepeat = 'off',
    onRepeatChange,
    shuffle,
    defaultShuffle = false,
    onShuffleChange,
    waveform,
    waveformBars = 120,
    waveformHeight = 56,
    equalizer = false,
    equalizerBands = DEFAULT_EQ_BANDS,
    equalizerPresets,
    eqGains,
    defaultEqGains,
    onEqChange,
    visualizer = false,
    sleepTimer = false,
    sleepTimerOptions = SLEEP_OPTIONS,
    onSleep,
    autoPlay = false,
    muted = false,
    startTime,
    preload = 'metadata',
    crossOrigin,
    defaultSourceIndex,
    engines,
    allowDownload = false,
    allowLoopRange = false,
    showChapters,
    volume,
    defaultVolume,
    onVolumeChange,
    onMutedChange,
    playbackRate,
    defaultPlaybackRate,
    onPlaybackRateChange,
    playbackRates = AUDIO_RATES,
    skipBackStep = 15,
    skipForwardStep = 30,
    keyboard = true,
    mediaSession,
    controlsStart,
    controlsEnd,
    labels: labelOverrides,
    onPlay,
    onPause,
    onEnded,
    onTimeUpdate,
    onSeeked,
    onLoadedMetadata,
    onError,
    onSourceChange,
    className,
    style,
  },
  ref,
) {
  const theme = useTheme();
  const { primary, text, textMuted, border, surface, surfaceAlt } = theme.css;
  const reducedMotion = useReducedMotion();
  const scope = useId().replace(/[^\w-]/g, '');
  const labels = useMemo<AudioPlayerLabels>(() => ({
    ...DEFAULT_AUDIO_LABELS,
    ...labelOverrides,
    repeatModes: { ...DEFAULT_AUDIO_LABELS.repeatModes, ...labelOverrides?.repeatModes },
    errors: { ...DEFAULT_AUDIO_LABELS.errors, ...labelOverrides?.errors },
  }), [labelOverrides]);
  const compact = layout === 'compact';

  // ── Playlist ──────────────────────────────────────────────────────────────
  const tracks = playlist && playlist.length > 0 ? playlist : null;
  const [rawIndex, setIndex] = useControllable({ value: playlistIndex, onChange: onPlaylistIndexChange, defaultValue: defaultPlaylistIndex });
  const index = tracks ? Math.min(Math.max(0, rawIndex), tracks.length - 1) : 0;
  const track = tracks?.[index];
  const firstIndex = useRef(index);
  const [continuePlaying, setContinuePlaying] = useState(false);
  const [repeatMode, setRepeat] = useControllable<AudioRepeatMode>({ value: repeat, onChange: onRepeatChange, defaultValue: defaultRepeat });
  const [shuffleOn, setShuffle] = useControllable({ value: shuffle, onChange: onShuffleChange, defaultValue: defaultShuffle });
  const [order, setOrder] = useState<number[] | null>(null);

  const info = {
    title: track ? track.title : title,
    artist: track ? track.artist : artist,
    album: track ? track.album : album,
  };
  const cover = sanitizeImageUrl(track ? track.artwork : artwork) ?? undefined;
  const currentChapters = useMemo(
    () => [...((track ? track.chapters : chapters) ?? EMPTY)].sort((a, b) => a.time - b.time),
    [track, chapters],
  );
  const currentPeaks = track ? track.peaks : peaks;

  const live = useRef<{ tracks: AudioTrack[] | null; index: number; order: number[] | null; repeat: AudioRepeatMode }>({ tracks, index, order, repeat: repeatMode });
  live.current = { tracks, index, order, repeat: repeatMode };

  // Shuffle: a random order that starts from the current track.
  useEffect(() => {
    setOrder(shuffleOn && tracks ? shuffled(tracks.length, live.current.index) : null);
  }, [shuffleOn, tracks?.length]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The index `step` places away in play order, or -1 past either end. */
  const neighbour = useCallback((step: 1 | -1, wrap: boolean) => {
    const { tracks: list, index: at, order: ord } = live.current;
    if (!list) return -1;
    const seq = ord ?? list.map((_, i) => i);
    let pos = seq.indexOf(at) + step;
    if (pos < 0 || pos >= seq.length) {
      if (!wrap) return -1;
      pos = (pos + seq.length) % seq.length;
    }
    return seq[pos];
  }, []);

  // ── Web Audio ─────────────────────────────────────────────────────────────
  const webAudio = equalizer || !!visualizer;
  const [graph, setGraph] = useState<AudioGraph | null>(null);
  const zeroGains = useMemo(() => equalizerBands.map(() => 0), [equalizerBands]);
  const [gains, setGains] = useControllable<readonly number[]>({ value: eqGains, onChange: onEqChange as ((g: readonly number[]) => void) | undefined, defaultValue: defaultEqGains ?? zeroGains });
  const presets = equalizerPresets ?? (equalizerBands === DEFAULT_EQ_BANDS ? DEFAULT_EQ_PRESETS : null);

  // ── Sleep timer ───────────────────────────────────────────────────────────
  const [sleep, setSleep] = useState<{ at: number; minutes: number } | 'end' | null>(null);
  const [now, setNow] = useState(0);
  const sleepRef = useRef(sleep);
  sleepRef.current = sleep;

  // ── UI state ──────────────────────────────────────────────────────────────
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const seekRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [eqOpen, setEqOpen] = useState(false);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [decoded, setDecoded] = useState<{ url: string; peaks: number[] } | null>(null);

  // ── Engine ────────────────────────────────────────────────────────────────
  const keyMap = useMemo(() => {
    if (keyboard === false) return false;
    return {
      fullscreen: [],
      pictureInPicture: [],
      previousFrame: [],
      nextFrame: [],
      ...(typeof keyboard === 'object' ? keyboard : null),
    };
  }, [keyboard]);

  const session = useMemo<MediaSessionInfo | false>(() => {
    if (mediaSession !== undefined) return mediaSession;
    return { ...info, artwork: cover ? [{ src: cover }] : undefined };
  }, [mediaSession, info.title, info.artist, info.album, cover]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleEnded = useCallback(() => {
    onEnded?.();
    if (sleepRef.current === 'end') {
      setSleep(null);
      onSleep?.();
      return;
    }
    const { tracks: list, repeat: mode } = live.current;
    const next = list && autoAdvance ? neighbour(1, mode === 'all') : -1;
    if (next >= 0) {
      setContinuePlaying(true);
      setIndex(next);
    }
  }, [onEnded, onSleep, autoAdvance, neighbour, setIndex]);

  const ensureGraph = useCallback(() => {
    const media = audioRef.current;
    if (!webAudio || !media) return;
    const g = getAudioGraph(media, equalizerBands);
    if (g) {
      g.resume();
      setGraph(g);
    }
  }, [webAudio, equalizerBands]);

  const player = useMediaPlayer({
    src: track ? track.src : src,
    defaultSourceIndex,
    autoPlay: autoPlay || continuePlaying,
    startTime: index === firstIndex.current ? startTime : undefined,
    volume,
    defaultVolume,
    onVolumeChange,
    defaultMuted: muted,
    onMutedChange,
    playbackRate,
    defaultPlaybackRate,
    onPlaybackRateChange,
    loop: repeatMode === 'one',
    playbackRates,
    jumpStep: skipForwardStep,
    keyboard: keyMap,
    mediaSession: session,
    engines,
    labels,
    onPlay: () => { ensureGraph(); onPlay?.(); },
    onPause,
    onEnded: handleEnded,
    onTimeUpdate,
    onSeeked,
    onLoadedMetadata,
    onError,
    onSourceChange,
  });
  const { state } = player;
  const playerRef = useRef(player);
  playerRef.current = player;

  const setAudio = useCallback((el: HTMLAudioElement | null) => {
    audioRef.current = el;
    playerRef.current.ref(el);
  }, []);

  // ── Navigation ────────────────────────────────────────────────────────────
  const goTo = useCallback((i: number) => {
    const list = live.current.tracks;
    if (!list || i < 0 || i >= list.length || i === live.current.index) return;
    const m = playerRef.current.media;
    setContinuePlaying(!!m && !m.paused && !m.ended);
    setLoopStart(null);
    playerRef.current.setLoopRange(null);
    setIndex(i);
  }, [setIndex]);
  const goNext = useCallback(() => goTo(neighbour(1, live.current.repeat === 'all')), [goTo, neighbour]);
  const goPrevious = useCallback(() => {
    // Like most players: restart the track first, then go back.
    const m = playerRef.current.media;
    if (m && m.currentTime > 3) playerRef.current.seek(0);
    else goTo(neighbour(-1, live.current.repeat === 'all'));
  }, [goTo, neighbour]);

  const setSleepTimer = useCallback((timer: AudioSleepTimer) => {
    if (timer === 'end') setSleep('end');
    else if (typeof timer === 'number' && timer > 0) {
      const t = Date.now();
      setNow(t);
      setSleep({ at: t + timer * 60_000, minutes: timer });
    } else setSleep(null);
  }, []);

  // ── Imperative handle ─────────────────────────────────────────────────────
  useImperativeHandle(ref, () => ({
    play: () => { ensureGraph(); return playerRef.current.play(); },
    pause: () => playerRef.current.pause(),
    toggle: () => { ensureGraph(); playerRef.current.toggle(); },
    seek: (s) => playerRef.current.seek(s),
    seekBy: (s) => playerRef.current.seekBy(s),
    setVolume: (v) => playerRef.current.setVolume(v),
    setMuted: (m) => playerRef.current.setMuted(m),
    setPlaybackRate: (r) => playerRef.current.setPlaybackRate(r),
    setLoopRange: (r) => playerRef.current.setLoopRange(r),
    selectSource: (i) => playerRef.current.selectSource(i),
    selectTrack: goTo,
    next: goNext,
    previous: goPrevious,
    setSleepTimer,
    setEqGains: (g) => setGains([...g]),
    getState: () => playerRef.current.state,
    getAudioElement: () => audioRef.current,
    getAnalyser: () => (audioRef.current ? getAudioGraph(audioRef.current, equalizerBands)?.analyser ?? null : null),
  }), [ensureGraph, goTo, goNext, goPrevious, setSleepTimer, setGains, equalizerBands]);

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => {
    graph?.setGains(gains);
  }, [graph, gains]);

  // Sleep timer countdown.
  useEffect(() => {
    if (!sleep || sleep === 'end') return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= sleep.at) {
        playerRef.current.pause();
        setSleep(null);
        onSleep?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [sleep, onSleep]);

  // OS next / previous track buttons for playlists.
  useEffect(() => {
    const media = player.media;
    if (!media || !tracks || tracks.length < 2 || mediaSession === false) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const s = navigator.mediaSession;
    const set = (on: boolean) => {
      try {
        s.setActionHandler('nexttrack', on ? goNext : null);
        s.setActionHandler('previoustrack', on ? goPrevious : null);
      } catch { /* not supported */ }
    };
    const onPlayEvt = () => set(true);
    media.addEventListener('play', onPlayEvt);
    if (!media.paused) set(true);
    return () => {
      media.removeEventListener('play', onPlayEvt);
      set(false);
    };
  }, [player.media, tracks, mediaSession, goNext, goPrevious]);

  // Waveform decoding, when asked for and no peaks were given.
  const decodeUrl = waveform && !currentPeaks && player.engine === null ? player.sources[player.sourceIndex]?.src : undefined;
  useEffect(() => {
    if (!decodeUrl) return;
    const ctrl = new AbortController();
    decodeAudioPeaks(decodeUrl, { bars: Math.max(waveformBars, 200), signal: ctrl.signal })
      .then((p) => setDecoded({ url: decodeUrl, peaks: p }))
      .catch(() => { /* no waveform: the plain seek bar stays */ });
    return () => ctrl.abort();
  }, [decodeUrl, waveformBars]);

  // Visualizer.
  const vizMode = visualizer === true ? 'bars' : visualizer || null;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!vizMode || !graph || !canvas || reducedMotion || !state.playing) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const analyser = graph.analyser;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const colour = getComputedStyle(canvas).color || '#888';
    let raf = 0;
    const draw = () => {
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = colour;
      ctx.strokeStyle = colour;
      if (vizMode === 'wave') {
        analyser.getByteTimeDomainData(data);
        ctx.beginPath();
        data.forEach((v, i) => {
          const x = (i / (data.length - 1)) * w;
          const y = (v / 255) * h;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        analyser.getByteFrequencyData(data);
        const n = 48;
        const bw = w / n;
        for (let i = 0; i < n; i++) {
          const v = data[Math.floor((i / n) * data.length * 0.75)] / 255;
          ctx.fillRect(i * bw + 1, h - v * h, bw - 2, v * h);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [vizMode, graph, reducedMotion, state.playing]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const togglePlay = () => {
    ensureGraph();
    player.toggle();
  };

  const onLoopClick = () => {
    if (player.loopRange) {
      player.setLoopRange(null);
      setLoopStart(null);
    } else if (loopStart === null) {
      setLoopStart(state.currentTime);
    } else {
      if (Math.abs(state.currentTime - loopStart) >= 0.5) player.setLoopRange({ start: loopStart, end: state.currentTime });
      setLoopStart(null);
    }
  };

  const known = Number.isFinite(state.duration) && state.duration > 0;
  const ratioAt = (clientX: number) => {
    const rect = seekRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
  };
  const onSeekDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!known) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    player.seekToRatio(ratioAt(e.clientX));
  };
  const onSeekMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!known) return;
    const r = ratioAt(e.clientX);
    const rect = seekRef.current?.getBoundingClientRect();
    setHover({ time: r * state.duration, x: rect ? e.clientX - rect.left : 0 });
    if (dragging.current) player.seekToRatio(r);
  };
  const endDrag = () => { dragging.current = false; };

  const menuHandlers = useMemo(() => {
    const make = (name: MenuName) => (open: boolean) => setOpenMenu(open ? name : null);
    return { speed: make('speed'), sleep: make('sleep'), preset: make('preset') };
  }, []);

  const setGain = (i: number, db: number) => {
    const next = equalizerBands.map((_, j) => (j === i ? db : gains[j] ?? 0));
    setGains(next);
  };

  // Keys on equalizer sliders adjust the slider, not the player.
  const stopKeys = (e: ReactKeyboardEvent) => e.stopPropagation();

  // ── Derived ───────────────────────────────────────────────────────────────
  const pct = (t: number) => (known ? Math.min(100, (t / state.duration) * 100) : 0);
  const progress = pct(state.currentTime);
  const currentChapter = chapterAt(currentChapters, state.currentTime);
  const downloadSrc = (player.sources[player.sourceIndex] ?? player.sources[0])?.src;
  const sourcePeaks = currentPeaks ?? (decoded && decoded.url === decodeUrl ? decoded.peaks : null);
  const showWave = !compact && (waveform ?? !!currentPeaks) && !!sourcePeaks && !state.live;
  const bars = useMemo(() => (showWave && sourcePeaks ? barsPath(resamplePeaks(sourcePeaks, waveformBars)) : ''), [showWave, sourcePeaks, waveformBars]);
  const effectiveVolume = state.muted ? 0 : state.volume;
  const volumeIcon = effectiveVolume === 0 ? MEDIA_ICONS.volumeMute : effectiveVolume < 0.5 ? MEDIA_ICONS.volumeDown : MEDIA_ICONS.volumeUp;
  const loopLabel = player.loopRange ? labels.loopClear : loopStart !== null ? labels.loopEnd : labels.loopStart;
  const speedText = rateLabel(state.playbackRate);
  const sleepLeft = sleep && sleep !== 'end' ? Math.max(0, Math.ceil((sleep.at - now) / 1000)) : null;
  const sleepText = sleep === 'end' ? labels.sleepEndOfTrack : sleepLeft !== null ? formatMediaTime(sleepLeft) : '';
  const regionLabel = info.title ? sanitizeString(info.title) : labels.player;
  const listTracks = tracks && (showPlaylist ?? (!compact && tracks.length > 1));
  const listChapters = !compact && currentChapters.length > 0 && (showChapters ?? true);
  const hasPrevious = !!tracks && tracks.length > 1;
  const subtitle = [info.artist, info.album].filter(Boolean).map((s) => sanitizeString(s!)).join(' · ');
  const iconColor = text;

  const btn = (props: { onClick: () => void; label: string; path: string; size?: number; active?: boolean; pressed?: boolean; disabled?: boolean }) => (
    <CtrlBtn onClick={props.onClick} label={props.label} active={props.active} pressed={props.pressed} disabled={props.disabled} primary={primary} color={iconColor}>
      <SvgIcon path={props.path} size={props.size ?? 20} />
    </CtrlBtn>
  );

  // ── Pieces ────────────────────────────────────────────────────────────────
  const seekBar = (
    <div
      ref={seekRef}
      {...player.getSeekSliderProps()}
      onPointerDown={onSeekDown}
      onPointerMove={onSeekMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => setHover(null)}
      className="tkxap-seek"
      style={{
        position: 'relative',
        flex: compact ? 1 : undefined,
        height: showWave ? waveformHeight : 6,
        borderRadius: 3,
        background: showWave ? 'transparent' : border,
        cursor: known ? 'pointer' : 'default',
        touchAction: 'none',
        margin: showWave ? '4px 0' : '10px 0',
      }}
    >
      {showWave ? (
        <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${waveformBars} 100`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}>
          <defs>
            <clipPath id={`${scope}-played`}>
              <rect x="0" y="0" width={(progress / 100) * waveformBars} height="100" />
            </clipPath>
          </defs>
          <path d={bars} style={{ fill: textMuted, opacity: 0.45 }} />
          <path d={bars} clipPath={`url(#${scope}-played)`} style={{ fill: primary }} />
        </svg>
      ) : (
        <>
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, width: `${pct(state.bufferedEnd)}%`, background: textMuted, opacity: 0.35, borderRadius: 3 }} />
          <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${progress}%`, background: primary, borderRadius: 3 }} />
          <div aria-hidden="true" style={{ position: 'absolute', top: '50%', left: `${progress}%`, transform: 'translate(-50%, -50%)', width: 12, height: 12, borderRadius: '50%', background: primary }} />
        </>
      )}
      {player.loopRange && (
        <div aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(player.loopRange.start)}%`, width: `${pct(player.loopRange.end) - pct(player.loopRange.start)}%`, background: 'rgba(250,204,21,0.3)', pointerEvents: 'none' }} />
      )}
      {loopStart !== null && (
        <div aria-hidden="true" style={{ position: 'absolute', top: -2, bottom: -2, left: `${pct(loopStart)}%`, width: 2, background: '#ca8a04', pointerEvents: 'none' }} />
      )}
      {known && currentChapters.map((ch, i) => (
        <div key={i} aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(ch.time)}%`, width: 2, background: surface, pointerEvents: 'none' }} />
      ))}
      {hover && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            bottom: '100%',
            marginBottom: 6,
            left: hover.x,
            transform: 'translateX(-50%)',
            background: 'rgba(0,0,0,0.85)',
            color: '#fff',
            fontSize: '0.72rem',
            padding: '2px 6px',
            borderRadius: 4,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            textAlign: 'center',
            zIndex: 5,
          }}
        >
          {formatMediaTime(hover.time)}
          {chapterAt(currentChapters, hover.time) && (
            <span style={{ display: 'block', fontSize: '0.65rem' }}>{sanitizeString(chapterAt(currentChapters, hover.time)!.label)}</span>
          )}
        </div>
      )}
    </div>
  );

  const time = state.live ? (
    <span style={{ padding: '1px 6px', borderRadius: 4, background: '#b91c1c', color: '#fff', fontSize: '0.7rem', fontWeight: 700 }}>{labels.live}</span>
  ) : (
    <span style={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums', color: textMuted, whiteSpace: 'nowrap' }}>
      {formatMediaTime(state.currentTime)} / {formatMediaTime(known ? state.duration : 0)}
    </span>
  );

  const playButton = (
    <button
      type="button"
      onClick={togglePlay}
      aria-label={state.paused ? labels.play : labels.pause}
      title={state.paused ? labels.play : labels.pause}
      style={{
        width: compact ? 36 : 48,
        height: compact ? 36 : 48,
        borderRadius: '50%',
        border: 'none',
        background: primary,
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      <SvgIcon path={state.paused ? MEDIA_ICONS.play : MEDIA_ICONS.pause} size={compact ? 20 : 26} />
    </button>
  );

  const muteButton = btn({ onClick: player.toggleMute, label: state.muted ? labels.unmute : labels.mute, path: volumeIcon });

  const speedMenu = !state.live && playbackRates.length > 1 && (
    <MenuButton
      id={`${scope}-speed`}
      label={`${labels.speed} ${speedText}`}
      display={speedText}
      options={playbackRates.map((r) => ({ value: String(r), label: r === 1 ? labels.normalSpeed : rateLabel(r) }))}
      value={String(state.playbackRate)}
      open={openMenu === 'speed'}
      onOpenChange={menuHandlers.speed}
      onSelect={(v) => player.setPlaybackRate(Number(v))}
      active={state.playbackRate !== 1}
      primary={primary}
      color={iconColor}
    />
  );

  const status = (
    <>
      {state.waiting && !state.error && <span role="status" className="tkxap-sr">{labels.loading}</span>}
      {state.error && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', color: text, fontSize: '0.85rem', marginTop: compact ? 0 : 8 }}>
          <span style={{ color: '#dc2626', display: 'flex' }}><SvgIcon path={MEDIA_ICONS.error} size={18} /></span>
          {labels.errors[state.error.code]}
          {state.error.code !== 'blocked-url' && (
            <button type="button" onClick={player.retry} style={{ border: `1px solid ${border}`, background: surfaceAlt, color: text, borderRadius: 6, padding: '2px 10px', cursor: 'pointer', fontSize: '0.8rem' }}>
              {labels.retry}
            </button>
          )}
        </div>
      )}
    </>
  );

  const audio = (
    <audio
      ref={setAudio}
      preload={preload}
      crossOrigin={crossOrigin ?? (webAudio ? 'anonymous' : undefined)}
      style={{ display: 'none' }}
    />
  );

  const css = (
    <style>{`
.tkxap button:focus-visible,.tkxap a:focus-visible,.tkxap input:focus-visible,.tkxap [role="menuitemradio"]:focus-visible,.tkxap .tkxap-seek:focus-visible{outline:2px solid ${primary};outline-offset:2px}
.tkxap:focus-visible{outline:2px solid ${primary};outline-offset:2px}
.tkxap-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}`}</style>
  );

  const regionProps = {
    role: 'region' as const,
    'aria-label': regionLabel,
    className: ['tkxap', className].filter(Boolean).join(' '),
    tabIndex: 0,
    onKeyDown: (e: ReactKeyboardEvent) => { player.handleKeyDown(e); },
  };

  // ── Compact layout ────────────────────────────────────────────────────────
  if (compact) {
    return (
      <div
        {...regionProps}
        data-layout="compact"
        style={{ display: 'flex', alignItems: 'center', gap: 10, width, padding: '8px 12px', background: surface, color: text, border: `1px solid ${border}`, borderRadius: 999, ...style }}
      >
        {audio}
        {playButton}
        {(info.title || info.artist) && (
          <div style={{ minWidth: 0, maxWidth: '35%', fontSize: '0.85rem', lineHeight: 1.2 }}>
            {info.title && <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sanitizeString(info.title)}</div>}
            {info.artist && <div style={{ color: textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.75rem' }}>{sanitizeString(info.artist)}</div>}
          </div>
        )}
        {seekBar}
        {time}
        {muteButton}
        {speedMenu}
        {controlsEnd !== undefined && renderSlot(controlsEnd, player)}
        {status}
        {css}
      </div>
    );
  }

  // ── Full layout ───────────────────────────────────────────────────────────
  return (
    <div
      {...regionProps}
      data-layout="full"
      style={{ width, padding: 16, background: surface, color: text, border: `1px solid ${border}`, borderRadius: 12, ...style }}
    >
      {audio}

      {/* Header */}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <div
          aria-hidden="true"
          style={{
            width: 72,
            height: 72,
            borderRadius: 8,
            flexShrink: 0,
            overflow: 'hidden',
            background: surfaceAlt,
            color: textMuted,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {cover ? <img src={cover} alt="" width={72} height={72} style={{ objectFit: 'cover', display: 'block' }} /> : <SvgIcon path={MEDIA_ICONS.music} size={32} />}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          {info.title && <div style={{ fontWeight: 700, fontSize: '1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sanitizeString(info.title)}</div>}
          {subtitle && <div style={{ color: textMuted, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subtitle}</div>}
          {currentChapter && <div style={{ color: textMuted, fontSize: '0.78rem', marginTop: 2 }}>{sanitizeString(currentChapter.label)}</div>}
        </div>
      </div>

      {vizMode && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          width={480}
          height={64}
          style={{ display: 'block', width: '100%', height: 64, marginTop: 12, color: primary, opacity: state.playing && !reducedMotion ? 1 : 0.3 }}
        />
      )}

      {/* Seek */}
      <div style={{ marginTop: 12 }}>{seekBar}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>{time}</div>

      {/* Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
        {hasPrevious && btn({ onClick: goPrevious, label: labels.previous, path: MEDIA_ICONS.previous })}
        {!state.live && btn({ onClick: () => player.seekBy(-skipBackStep), label: labels.skipBack(skipBackStep), path: MEDIA_ICONS.replay, size: 22 })}
        {playButton}
        {!state.live && btn({ onClick: () => player.seekBy(skipForwardStep), label: labels.skipForward(skipForwardStep), path: MEDIA_ICONS.forward, size: 22 })}
        {hasPrevious && btn({ onClick: goNext, label: labels.next, path: MEDIA_ICONS.next, disabled: neighbour(1, repeatMode === 'all') < 0 })}

        {controlsStart !== undefined && renderSlot(controlsStart, player)}
        <div style={{ flex: 1 }} />

        {muteButton}
        <div style={{ width: 72, padding: '8px 4px' }}>
          <div
            {...player.getVolumeSliderProps()}
            className="tkxap-seek"
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width > 0) player.setVolume((e.clientX - rect.left) / rect.width);
            }}
            style={{ position: 'relative', height: 4, borderRadius: 2, background: border, cursor: 'pointer' }}
          >
            <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${effectiveVolume * 100}%`, background: primary, borderRadius: 2 }} />
            <div aria-hidden="true" style={{ position: 'absolute', top: '50%', left: `${effectiveVolume * 100}%`, transform: 'translate(-50%, -50%)', width: 10, height: 10, borderRadius: '50%', background: primary }} />
          </div>
        </div>
        {speedMenu}
        {allowLoopRange && !state.live && btn({ onClick: onLoopClick, label: loopLabel, path: MEDIA_ICONS.repeat, active: !!player.loopRange || loopStart !== null })}
        {tracks && btn({
          onClick: () => setRepeat(REPEAT_ORDER[(REPEAT_ORDER.indexOf(repeatMode) + 1) % REPEAT_ORDER.length]),
          label: `${labels.repeat}: ${labels.repeatModes[repeatMode]}`,
          path: repeatMode === 'one' ? MEDIA_ICONS.repeatOne : MEDIA_ICONS.repeat,
          active: repeatMode !== 'off',
        })}
        {tracks && tracks.length > 2 && btn({ onClick: () => setShuffle(!shuffleOn), label: labels.shuffle, path: MEDIA_ICONS.shuffle, active: shuffleOn, pressed: shuffleOn })}
        {sleepTimer && (
          <MenuButton
            id={`${scope}-sleep`}
            label={sleepText ? `${labels.sleepTimer} ${sleepText}` : labels.sleepTimer}
            display={
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <SvgIcon path={MEDIA_ICONS.timer} size={20} />
                {sleepText && <span style={{ fontVariantNumeric: 'tabular-nums' }}>{sleepText}</span>}
              </span>
            }
            options={[
              { value: 'off', label: labels.sleepOff },
              ...sleepTimerOptions.map((m) => ({ value: String(m), label: labels.sleepMinutes(m) })),
              { value: 'end', label: labels.sleepEndOfTrack },
            ]}
            value={sleep === null ? 'off' : sleep === 'end' ? 'end' : String(sleep.minutes)}
            open={openMenu === 'sleep'}
            onOpenChange={menuHandlers.sleep}
            onSelect={(v) => setSleepTimer(v === 'off' ? null : v === 'end' ? 'end' : Number(v))}
            active={sleep !== null}
            primary={primary}
            color={iconColor}
          />
        )}
        {equalizer && (
          <button
            type="button"
            aria-label={labels.equalizer}
            title={labels.equalizer}
            aria-expanded={eqOpen}
            aria-controls={`${scope}-eq`}
            onClick={() => { ensureGraph(); setEqOpen((o) => !o); }}
            style={{ background: 'none', border: 'none', padding: 6, cursor: 'pointer', color: eqOpen || gains.some((g) => g !== 0) ? primary : iconColor, display: 'flex', borderRadius: 4 }}
          >
            <SvgIcon path={MEDIA_ICONS.equalizer} size={20} />
          </button>
        )}
        {allowDownload && downloadSrc && (
          <a href={downloadSrc} download title={labels.download} aria-label={labels.download} style={{ color: iconColor, display: 'flex', padding: 6 }}>
            <SvgIcon path={MEDIA_ICONS.download} size={20} />
          </a>
        )}
        {controlsEnd !== undefined && renderSlot(controlsEnd, player)}
      </div>

      {status}

      {/* Equalizer */}
      {equalizer && eqOpen && (
        <div id={`${scope}-eq`} role="group" aria-label={labels.equalizer} style={{ marginTop: 12, padding: 12, border: `1px solid ${border}`, borderRadius: 8, background: surfaceAlt }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {equalizerBands.map((hz, i) => {
              const db = gains[i] ?? 0;
              const id = `${scope}-eq-${i}`;
              return (
                <div key={hz} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 64 }}>
                  <span style={{ fontSize: '0.75rem', color: text, fontVariantNumeric: 'tabular-nums' }}>{labels.decibels(db)}</span>
                  <input
                    id={id}
                    type="range"
                    min={EQ_MIN_DB}
                    max={EQ_MAX_DB}
                    step={1}
                    value={db}
                    aria-valuetext={labels.decibels(db)}
                    onChange={(e) => setGain(i, Number(e.target.value))}
                    onKeyDown={stopKeys}
                    style={{ width: 80, accentColor: primary }}
                  />
                  <label htmlFor={id} style={{ fontSize: '0.75rem', color: textMuted }}>{formatFrequency(hz)}</label>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
            {presets && (
              <div style={{ border: `1px solid ${border}`, borderRadius: 6 }}>
                <MenuButton
                  id={`${scope}-preset`}
                  label={labels.equalizerPreset}
                  display={labels.equalizerPreset}
                  options={Object.keys(presets).map((name) => ({ value: name, label: name }))}
                  value={Object.keys(presets).find((name) => presets[name].every((g, i) => g === (gains[i] ?? 0))) ?? ''}
                  open={openMenu === 'preset'}
                  onOpenChange={menuHandlers.preset}
                  onSelect={(name) => setGains([...presets[name]])}
                  primary={primary}
                  color={text}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => setGains(zeroGains)}
              style={{ border: `1px solid ${border}`, background: surface, color: text, borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: '0.8rem' }}
            >
              {labels.equalizerReset}
            </button>
          </div>
        </div>
      )}

      {/* Chapters */}
      {listChapters && (
        <nav aria-label={labels.chapters} style={{ marginTop: 12 }}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {currentChapters.map((ch, i) => {
              const current = ch === currentChapter;
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => player.seek(ch.time)}
                    style={{ width: '100%', display: 'flex', gap: 10, textAlign: 'left', padding: '6px 8px', border: 'none', borderRadius: 6, background: current ? surfaceAlt : 'transparent', color: text, fontWeight: current ? 600 : 400, cursor: 'pointer', fontSize: '0.85rem' }}
                  >
                    <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>{formatMediaTime(ch.time)}</span>{' '}
                    {sanitizeString(ch.label)}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {/* Playlist */}
      {listTracks && tracks && (
        <nav aria-label={labels.playlist} style={{ marginTop: 12 }}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {tracks.map((t, i) => {
              const current = i === index;
              return (
                <li key={i}>
                  <button
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => goTo(i)}
                    style={{ width: '100%', textAlign: 'left', padding: '8px 10px', border: `1px solid ${current ? primary : 'transparent'}`, borderRadius: 6, background: current ? surfaceAlt : 'transparent', color: text, fontWeight: current ? 600 : 400, cursor: 'pointer', fontSize: '0.85rem' }}
                  >
                    {i + 1}. {t.title ? sanitizeString(t.title) : labels.track(i)}
                    {t.artist && <>{' '}<span style={{ color: textMuted, fontWeight: 400 }}>· {sanitizeString(t.artist)}</span></>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {css}
    </div>
  );
});

TkxAudioPlayer.displayName = 'TkxAudioPlayer';
