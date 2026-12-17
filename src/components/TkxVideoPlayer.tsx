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
import { sanitizeHref, sanitizeString } from '../engine/security';
import { useReducedMotion } from '../hooks';
import { useControllable } from '../headless/useControllable';
import {
  useMediaPlayer,
  sanitizeMediaUrl,
  formatMediaTime,
  MEDIA_URL_SCHEMES,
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

// ── Types ────────────────────────────────────────────────────────────────────

export interface VideoChapter {
  /** Start time in seconds. */
  time: number;
  label: string;
}

export interface VideoSubtitle {
  label: string;
  src: string;
  lang: string;
  default?: boolean;
  /** Default `subtitles`. Use `captions` for tracks that also describe sounds. */
  kind?: 'subtitles' | 'captions' | 'descriptions';
}

/** A sprite sheet of preview frames, `interval` seconds apart, read left to right then down. */
export interface VideoThumbnailSprite {
  sprite: string;
  /** Size of one frame in the sheet, in pixels. */
  width: number;
  height: number;
  columns: number;
  interval: number;
}

/** Scrub-bar previews: a sprite sheet, or a function that returns an image URL for a time. */
export type VideoThumbnails = VideoThumbnailSprite | ((time: number) => string | null | undefined);

export interface VideoPlaylistItem {
  src: MediaSourceInput;
  title?: string;
  poster?: string;
  subtitles?: VideoSubtitle[];
  chapters?: VideoChapter[];
  thumbnails?: VideoThumbnails;
}

/** Styling for subtitle and caption cues. Values are plain CSS, e.g. `1.4rem` or `rgba(0,0,0,0.8)`. */
export interface VideoCaptionStyle {
  fontSize?: string;
  fontFamily?: string;
  color?: string;
  background?: string;
}

/** Content for a slot: a node, or a function that gets the player's state and actions. */
export type VideoSlot = ReactNode | ((player: MediaPlayer) => ReactNode);

export interface VideoPlayerLabels extends MediaPlayerLabels {
  /** Name of the player region when there is no `title`. */
  player: string;
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  skipBack: (seconds: number) => string;
  skipForward: (seconds: number) => string;
  previous: string;
  next: string;
  subtitles: string;
  subtitlesOff: string;
  speed: string;
  normalSpeed: string;
  quality: string;
  pictureInPicture: string;
  fullscreen: string;
  exitFullscreen: string;
  theater: string;
  exitTheater: string;
  loopStart: string;
  loopEnd: string;
  loopClear: string;
  download: string;
  retry: string;
  loading: string;
  playlist: string;
  /** Name of a playlist item that has no title. */
  item: (index: number) => string;
  closeMiniPlayer: string;
  errors: Record<MediaPlayerErrorCode, string>;
}

export const DEFAULT_VIDEO_LABELS: VideoPlayerLabels = {
  ...DEFAULT_MEDIA_LABELS,
  player: 'Video player',
  play: 'Play',
  pause: 'Pause',
  mute: 'Mute',
  unmute: 'Unmute',
  skipBack: (s) => `Skip back ${s} seconds`,
  skipForward: (s) => `Skip forward ${s} seconds`,
  previous: 'Previous video',
  next: 'Next video',
  subtitles: 'Subtitles',
  subtitlesOff: 'Off',
  speed: 'Playback speed',
  normalSpeed: 'Normal',
  quality: 'Quality',
  pictureInPicture: 'Picture-in-picture',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit fullscreen',
  theater: 'Theater mode',
  exitTheater: 'Exit theater mode',
  loopStart: 'Repeat from here',
  loopEnd: 'Repeat to here',
  loopClear: 'Stop repeating',
  download: 'Download',
  retry: 'Retry',
  loading: 'Loading',
  playlist: 'Playlist',
  item: (i) => `Video ${i + 1}`,
  closeMiniPlayer: 'Close mini player',
  errors: {
    aborted: 'Loading was stopped.',
    network: 'The video could not be loaded. Check your connection.',
    decode: 'The video could not be decoded.',
    // Browsers report an unreachable URL this way too.
    unsupported: 'This video could not be played. The address may be wrong, or the format is not supported.',
    'blocked-url': 'This video address is not allowed.',
    engine: 'The video stream failed.',
    unknown: 'The video could not be played.',
  },
};

/** Actions available through the component's `ref`. */
export interface TkxVideoPlayerHandle {
  play: () => Promise<boolean>;
  pause: () => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  seekBy: (seconds: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setLoopRange: (range: MediaTimeRange | null) => void;
  stepFrame: (frames?: number) => void;
  /** Switch quality or source, keeping time and play state. */
  selectSource: (index: number) => void;
  /** Go to a playlist item. */
  selectItem: (index: number) => void;
  next: () => void;
  previous: () => void;
  toggleFullscreen: () => Promise<void>;
  togglePictureInPicture: () => Promise<void>;
  getState: () => MediaPlayerState;
  /** The underlying `<video>` element. */
  getVideoElement: () => HTMLVideoElement | null;
}

export interface TkxVideoPlayerProps {
  /** One URL, one source, or alternatives (formats or qualities, with `label`). Ignored when `playlist` is set. */
  src?: MediaSourceInput;
  poster?: string;
  title?: string;
  width?: string | number;
  height?: string | number;
  autoPlay?: boolean;
  /** Initial loop setting. */
  loop?: boolean;
  /** Initial mute setting. */
  muted?: boolean;
  controls?: boolean;
  showTitle?: boolean;
  allowFullscreen?: boolean;
  allowPiP?: boolean;
  allowDownload?: boolean;
  chapters?: VideoChapter[];
  subtitles?: VideoSubtitle[];
  /** Seconds to start from (first playlist item only). */
  startTime?: number;
  preload?: 'none' | 'metadata' | 'auto';
  crossOrigin?: 'anonymous' | 'use-credentials';

  // Sources and streaming
  /** Source to start with, e.g. the index of `720p`. */
  defaultSourceIndex?: number;
  /** Streaming engines such as `createHlsEngine(Hls)`. */
  engines?: readonly MediaEngine[];

  // Playlist
  playlist?: VideoPlaylistItem[];
  playlistIndex?: number;
  defaultPlaylistIndex?: number;
  onPlaylistIndexChange?: (index: number) => void;
  /** Play the next item when one ends. Default true. */
  autoAdvance?: boolean;
  /** Show the playlist below the player. */
  showPlaylist?: boolean;

  // Controlled values
  volume?: number;
  defaultVolume?: number;
  onVolumeChange?: (volume: number) => void;
  onMutedChange?: (muted: boolean) => void;
  playbackRate?: number;
  defaultPlaybackRate?: number;
  onPlaybackRateChange?: (rate: number) => void;
  onLoopChange?: (loop: boolean) => void;

  // Behaviour
  playbackRates?: readonly number[];
  /** Seconds for the skip buttons and arrow keys. Default 10. */
  seekStep?: number;
  /** Volume change per ↑/↓. Default 0.1. */
  volumeStep?: number;
  /** For frame stepping with `,` and `.`. Default 30. */
  frameRate?: number;
  /** `false` turns keyboard shortcuts off; an object remaps them. */
  keyboard?: boolean | Partial<MediaKeyMap>;
  /** Milliseconds before controls hide while playing. Default 3000. */
  autoHideControls?: number;
  /** OS media controls. Default: built from `title` and `poster`. `false` leaves them alone. */
  mediaSession?: MediaSessionInfo | false;

  // Features
  thumbnails?: VideoThumbnails;
  /** Show the A-B repeat button. */
  allowLoopRange?: boolean;
  /** Show the theater-mode button. */
  allowTheater?: boolean;
  theater?: boolean;
  defaultTheater?: boolean;
  onTheaterChange?: (theater: boolean) => void;
  /** Keep playing in a small corner player when scrolled out of view. */
  miniPlayer?: boolean;
  captionStyle?: VideoCaptionStyle;

  // Customization
  /** Rendered after the time display in the control bar. */
  controlsStart?: VideoSlot;
  /** Rendered before the fullscreen button. */
  controlsEnd?: VideoSlot;
  /** Rendered over the video, under the controls. */
  overlay?: VideoSlot;
  labels?: Partial<VideoPlayerLabels>;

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

const VIDEO_RATES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];
const EMPTY: never[] = [];

// Values end up in a <style> element, so only plain CSS value characters pass.
const SAFE_CSS_VALUE = /^[\w\s#(),.%+-]{1,80}$/;
const cssValue = (v: string | undefined) => (v && SAFE_CSS_VALUE.test(v) ? v : null);

function captionCss(scope: string, style: VideoCaptionStyle | undefined): string {
  if (!style) return '';
  const decls = [
    ['font-size', cssValue(style.fontSize)],
    ['font-family', cssValue(style.fontFamily)],
    ['color', cssValue(style.color)],
    ['background', cssValue(style.background)],
  ].filter(([, v]) => v).map(([k, v]) => `${k}:${v}`);
  return decls.length ? `[data-tkxvp="${scope}"] video::cue{${decls.join(';')}}` : '';
}

function chapterAt(chapters: VideoChapter[], t: number): VideoChapter | null {
  let found: VideoChapter | null = null;
  for (const c of chapters) if (t >= c.time) found = c;
  return found;
}

const renderSlot = (slot: VideoSlot, player: MediaPlayer) => (typeof slot === 'function' ? slot(player) : slot);

const rateLabel = (rate: number) => `${rate}×`;

/** Poster and preview images: media URLs, plus raster `data:image/…` (no SVG). */
const sanitizeImageUrl = (url: unknown) => sanitizeHref(url, { schemes: MEDIA_URL_SCHEMES });

// ── Icons ────────────────────────────────────────────────────────────────────

function SvgIcon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" style={{ display: 'block', flexShrink: 0 }}>
      <path d={path} />
    </svg>
  );
}

const ICONS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
  volumeUp: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
  volumeMute: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z',
  volumeDown: 'M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z',
  fullscreen: 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z',
  fullscreenExit: 'M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z',
  pip: 'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z',
  download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
  closedCaption: 'M19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z',
  replay: 'M11.99 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z',
  forward: 'M18 13c0 3.31-2.69 6-6 6s-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8V1l-5 5 5 5V7c3.31 0 6 2.69 6 6z',
  previous: 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
  next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
  repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',
  theater: 'M19 7H5c-1.1 0-2 .9-2 2v6c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 8H5V9h14v6z',
  close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  error: 'M11 15h2v2h-2zm0-8h2v6h-2zm.99-5C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z',
  refresh: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
};

// ── Control button ───────────────────────────────────────────────────────────

function CtrlBtn({
  onClick,
  label,
  children,
  active,
  pressed,
  disabled,
  primary,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  active?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  primary: string;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: 'none',
        border: 'none',
        padding: 6,
        cursor: disabled ? 'default' : 'pointer',
        color: active || (hovered && !disabled) ? primary : '#ffffff',
        opacity: disabled ? 0.4 : 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 4,
        flexShrink: 0,
        transition: 'color 0.15s ease',
      }}
    >
      {children}
    </button>
  );
}

// ── Menu button (speed, quality, subtitles) ──────────────────────────────────

interface MenuOption {
  value: string;
  label: string;
}

function MenuButton({
  id,
  label,
  display,
  options,
  value,
  open,
  onOpenChange,
  onSelect,
  active,
  primary,
}: {
  id: string;
  /** Accessible name; the button's visible content is added to it. */
  label: string;
  display: ReactNode;
  options: MenuOption[];
  value: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (value: string) => void;
  active?: boolean;
  primary: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState(240);

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);

  useEffect(() => {
    if (!open) return;
    // The player clips its contents, so fit the menu in the space above the button.
    const player = wrapRef.current?.closest('.tkxvp');
    const button = buttonRef.current;
    if (player && button) {
      const room = button.getBoundingClientRect().top - player.getBoundingClientRect().top - 12;
      if (room > 0) setMaxHeight(Math.min(240, room));
    }
    const list = items();
    (list.find((el) => el.getAttribute('aria-checked') === 'true') ?? list[0])?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, onOpenChange]);

  const close = (refocus: boolean) => {
    onOpenChange(false);
    if (refocus) buttonRef.current?.focus();
  };

  const onMenuKey = (e: ReactKeyboardEvent) => {
    // Keys in the menu never reach the player's shortcuts.
    e.stopPropagation();
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const move = (i: number) => { e.preventDefault(); list[(i + list.length) % list.length]?.focus(); };
    switch (e.key) {
      case 'ArrowDown': move(at + 1); break;
      case 'ArrowUp': move(at - 1); break;
      case 'Home': move(0); break;
      case 'End': move(list.length - 1); break;
      case 'Escape': e.preventDefault(); close(true); break;
      case 'Tab': close(false); break;
    }
  };

  const onButtonKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      onOpenChange(true);
    }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <button
        ref={buttonRef}
        type="button"
        id={`${id}-button`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        title={label}
        onClick={() => onOpenChange(!open)}
        onKeyDown={onButtonKey}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: active ? primary : '#fff',
          fontSize: '0.75rem',
          fontWeight: 600,
          padding: '6px 8px',
          display: 'flex',
          alignItems: 'center',
          borderRadius: 4,
        }}
      >
        {display}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={`${id}-menu`}
          role="menu"
          aria-labelledby={`${id}-button`}
          onKeyDown={onMenuKey}
          style={{
            position: 'absolute',
            bottom: '100%',
            right: 0,
            marginBottom: 6,
            background: 'rgba(20,20,20,0.97)',
            border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: 6,
            padding: '4px 0',
            zIndex: 100,
            minWidth: 120,
            maxHeight,
            overflowY: 'auto',
          }}
        >
          {options.map((o) => {
            const checked = o.value === value;
            return (
              <div
                key={o.value}
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                onClick={() => { onSelect(o.value); close(true); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(o.value);
                    close(true);
                  }
                }}
                style={{
                  display: 'flex',
                  gap: 8,
                  padding: '6px 14px',
                  color: '#fff',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  fontWeight: checked ? 700 : 400,
                  background: checked ? 'rgba(255,255,255,0.12)' : 'none',
                }}
              >
                <span aria-hidden="true" style={{ width: 12 }}>{checked ? '✓' : ''}</span>
                {o.label}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

type MenuName = 'subtitles' | 'speed' | 'quality';

export const TkxVideoPlayer = forwardRef<TkxVideoPlayerHandle, TkxVideoPlayerProps>(function TkxVideoPlayer(
  {
    src,
    poster,
    title,
    width = '100%',
    height,
    autoPlay = false,
    loop = false,
    muted = false,
    controls = true,
    showTitle = true,
    allowFullscreen = true,
    allowPiP = true,
    allowDownload = false,
    chapters,
    subtitles,
    startTime,
    preload = 'metadata',
    crossOrigin,
    defaultSourceIndex,
    engines,
    playlist,
    playlistIndex,
    defaultPlaylistIndex = 0,
    onPlaylistIndexChange,
    autoAdvance = true,
    showPlaylist = false,
    volume,
    defaultVolume,
    onVolumeChange,
    onMutedChange,
    playbackRate,
    defaultPlaybackRate,
    onPlaybackRateChange,
    onLoopChange,
    playbackRates = VIDEO_RATES,
    seekStep = 10,
    volumeStep = 0.1,
    frameRate,
    keyboard = true,
    autoHideControls = 3000,
    mediaSession,
    thumbnails,
    allowLoopRange = false,
    allowTheater = false,
    theater,
    defaultTheater = false,
    onTheaterChange,
    miniPlayer = false,
    captionStyle,
    controlsStart,
    controlsEnd,
    overlay,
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
  const primary = theme.css.primary;
  const reducedMotion = useReducedMotion();
  const uid = useId();
  const labels = useMemo<VideoPlayerLabels>(
    () => ({ ...DEFAULT_VIDEO_LABELS, ...labelOverrides, errors: { ...DEFAULT_VIDEO_LABELS.errors, ...labelOverrides?.errors } }),
    [labelOverrides],
  );

  // ── Playlist ──────────────────────────────────────────────────────────────
  const items = playlist && playlist.length > 0 ? playlist : null;
  const [rawIndex, setIndex] = useControllable({ value: playlistIndex, onChange: onPlaylistIndexChange, defaultValue: defaultPlaylistIndex });
  const index = items ? Math.min(Math.max(0, rawIndex), items.length - 1) : 0;
  const item = items?.[index];
  const firstIndex = useRef(index);
  const [continuePlaying, setContinuePlaying] = useState(false);

  const currentTitle = item ? item.title : title;
  const currentPoster = sanitizeImageUrl(item?.poster ?? poster) ?? undefined;
  const currentChapters = useMemo(
    () => [...((item ? item.chapters : chapters) ?? EMPTY)].sort((a, b) => a.time - b.time),
    [item, chapters],
  );
  const currentSubs = useMemo(
    () => ((item ? item.subtitles : subtitles) ?? EMPTY).flatMap((s) => {
      const url = sanitizeMediaUrl(s.src);
      return url ? [{ ...s, src: url }] : [];
    }),
    [item, subtitles],
  );
  const currentThumbs = item ? item.thumbnails : thumbnails;

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const indexRef = useRef(index);
  indexRef.current = index;

  // ── Layout state ──────────────────────────────────────────────────────────
  const outerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const volumeRef = useRef<HTMLDivElement>(null);
  const [theaterOn, setTheater] = useControllable({ value: theater, onChange: onTheaterChange, defaultValue: defaultTheater });
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [subtitleIdx, setSubtitleIdx] = useState(-1);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [flash, setFlash] = useState<'play' | 'pause' | null>(null);
  const [recent, setRecent] = useState(true);
  const [controlsFocused, setControlsFocused] = useState(false);
  const [controlsHovered, setControlsHovered] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [outOfView, setOutOfView] = useState(false);
  const [miniDismissed, setMiniDismissed] = useState(false);
  const [placeholderHeight, setPlaceholderHeight] = useState<number | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragging = useRef<'seek' | 'volume' | null>(null);

  // ── Engine ────────────────────────────────────────────────────────────────
  const keyMap = useMemo(() => {
    if (keyboard === false) return false;
    return {
      ...(allowFullscreen ? null : { fullscreen: [] }),
      ...(allowPiP ? null : { pictureInPicture: [] }),
      ...(typeof keyboard === 'object' ? keyboard : null),
    };
  }, [keyboard, allowFullscreen, allowPiP]);

  const session = useMemo<MediaSessionInfo | false>(() => {
    if (mediaSession !== undefined) return mediaSession;
    return { title: currentTitle, artwork: currentPoster ? [{ src: currentPoster }] : undefined };
  }, [mediaSession, currentTitle, currentPoster]);

  const handleEnded = useCallback(() => {
    onEnded?.();
    const list = itemsRef.current;
    if (list && autoAdvance && indexRef.current < list.length - 1) {
      setContinuePlaying(true);
      setIndex(indexRef.current + 1);
    }
  }, [onEnded, autoAdvance, setIndex]);

  const player = useMediaPlayer({
    src: item ? item.src : src,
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
    defaultLoop: loop,
    onLoopChange,
    playbackRates,
    seekStep,
    jumpStep: seekStep,
    volumeStep,
    frameRate,
    keyboard: keyMap,
    getFullscreenElement: () => playerRef.current,
    mediaSession: session,
    engines,
    labels,
    onPlay,
    onPause,
    onEnded: handleEnded,
    onTimeUpdate,
    onSeeked,
    onLoadedMetadata,
    onError,
    onSourceChange,
  });
  const { state } = player;
  const live = useRef(player);
  live.current = player;

  const setVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    live.current.ref(el);
  }, []);

  // ── Playlist navigation ───────────────────────────────────────────────────
  const goTo = useCallback((i: number) => {
    const list = itemsRef.current;
    if (!list || i < 0 || i >= list.length || i === indexRef.current) return;
    const m = live.current.media;
    setContinuePlaying(!!m && !m.paused && !m.ended);
    setLoopStart(null);
    live.current.setLoopRange(null);
    setIndex(i);
  }, [setIndex]);

  // ── Imperative handle ─────────────────────────────────────────────────────
  useImperativeHandle(ref, () => ({
    play: () => live.current.play(),
    pause: () => live.current.pause(),
    toggle: () => live.current.toggle(),
    seek: (s) => live.current.seek(s),
    seekBy: (s) => live.current.seekBy(s),
    setVolume: (v) => live.current.setVolume(v),
    setMuted: (m) => live.current.setMuted(m),
    setPlaybackRate: (r) => live.current.setPlaybackRate(r),
    setLoopRange: (r) => live.current.setLoopRange(r),
    stepFrame: (n) => live.current.stepFrame(n),
    selectSource: (i) => live.current.selectSource(i),
    selectItem: goTo,
    next: () => goTo(indexRef.current + 1),
    previous: () => goTo(indexRef.current - 1),
    toggleFullscreen: () => live.current.toggleFullscreen(),
    togglePictureInPicture: () => live.current.togglePictureInPicture(),
    getState: () => live.current.state,
    getVideoElement: () => videoRef.current,
  }), [goTo]);

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => {
    setPipSupported(typeof document !== 'undefined' && !!(document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled);
  }, []);

  // Subtitles: pick the default track when the list changes, then keep modes in sync.
  useEffect(() => {
    setSubtitleIdx(currentSubs.findIndex((s) => s.default));
  }, [currentSubs]);
  useEffect(() => {
    const tracks = videoRef.current?.textTracks;
    if (!tracks) return;
    for (let i = 0; i < tracks.length; i++) tracks[i].mode = i === subtitleIdx ? 'showing' : 'disabled';
  }, [subtitleIdx, currentSubs]);

  // Controls hide after a pause in interaction while playing.
  const poke = useCallback(() => {
    setRecent(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setRecent(false), autoHideControls);
  }, [autoHideControls]);
  useEffect(() => {
    poke();
  }, [state.paused, poke]);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  // Mini player: float while playing and scrolled out of view.
  useEffect(() => {
    const el = outerRef.current;
    if (!miniPlayer || !el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && playerRef.current) setPlaceholderHeight(playerRef.current.offsetHeight);
      setOutOfView(!entry.isIntersecting);
      if (entry.isIntersecting) setMiniDismissed(false);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [miniPlayer]);
  const mini = miniPlayer && outOfView && !state.paused && !miniDismissed && !state.fullscreen && !state.pictureInPicture;

  // ── Actions ───────────────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const wasPaused = live.current.state.paused;
    live.current.toggle();
    setFlash(wasPaused ? 'play' : 'pause');
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 600);
  }, []);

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

  const ratioAt = (el: HTMLElement | null, clientX: number) => {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 ? Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) : 0;
  };

  const known = Number.isFinite(state.duration) && state.duration > 0;

  const onSeekPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!known) return;
    dragging.current = 'seek';
    e.currentTarget.setPointerCapture?.(e.pointerId);
    player.seekToRatio(ratioAt(progressRef.current, e.clientX));
  };
  const onSeekPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!known) return;
    const r = ratioAt(progressRef.current, e.clientX);
    const rect = progressRef.current?.getBoundingClientRect();
    setHover({ time: r * state.duration, x: rect ? e.clientX - rect.left : 0 });
    if (dragging.current === 'seek') player.seekToRatio(r);
  };
  const onVolumePointer = (e: ReactPointerEvent<HTMLDivElement>, start: boolean) => {
    if (start) {
      dragging.current = 'volume';
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } else if (dragging.current !== 'volume') return;
    player.setVolume(ratioAt(volumeRef.current, e.clientX));
  };
  const endDrag = () => { dragging.current = null; };

  const setMenu = useCallback((name: MenuName) => (open: boolean) => setOpenMenu(open ? name : null), []);
  const menuHandlers = useMemo(() => ({
    subtitles: setMenu('subtitles'),
    speed: setMenu('speed'),
    quality: setMenu('quality'),
  }), [setMenu]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const visible = !state.playing || recent || controlsFocused || controlsHovered || openMenu !== null;
  const fade = reducedMotion ? 'none' : 'opacity 0.25s ease';
  const effectiveVolume = state.muted ? 0 : state.volume;
  const volumeIcon = effectiveVolume === 0 ? ICONS.volumeMute : effectiveVolume < 0.5 ? ICONS.volumeDown : ICONS.volumeUp;
  const pct = (t: number) => (known ? Math.min(100, (t / state.duration) * 100) : 0);
  const currentChapter = chapterAt(currentChapters, state.currentTime);
  const downloadSrc = (player.sources[player.sourceIndex] ?? player.sources[0])?.src;
  const scope = uid.replace(/[^\w-]/g, '');
  const cueCss = captionCss(scope, captionStyle);
  const big = !state.playing && !state.waiting && state.currentTime === 0 && !state.error;

  const thumb = (() => {
    if (!hover || !currentThumbs) return null;
    if (typeof currentThumbs === 'function') {
      const url = sanitizeImageUrl(currentThumbs(hover.time));
      return url ? <img src={url} alt="" width={160} style={{ display: 'block', borderRadius: 4, marginBottom: 4 }} /> : null;
    }
    const { sprite, width: w, height: h, columns, interval } = currentThumbs;
    const url = sanitizeImageUrl(sprite);
    if (!url || !(interval > 0) || !(columns > 0)) return null;
    const n = Math.floor(hover.time / interval);
    return (
      <div
        aria-hidden="true"
        style={{
          width: w,
          height: h,
          backgroundImage: `url(${JSON.stringify(url)})`,
          backgroundPosition: `-${(n % columns) * w}px -${Math.floor(n / columns) * h}px`,
          borderRadius: 4,
          marginBottom: 4,
        }}
      />
    );
  })();

  const loopLabel = player.loopRange ? labels.loopClear : loopStart !== null ? labels.loopEnd : labels.loopStart;
  const speedText = rateLabel(state.playbackRate);
  const regionLabel = currentTitle ? sanitizeString(currentTitle) : labels.player;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div
      ref={outerRef}
      className={className}
      data-theater={theaterOn || undefined}
      style={{
        width: theaterOn ? '100%' : width,
        height: mini ? placeholderHeight : undefined,
        ...style,
      }}
    >
      <div
        ref={playerRef}
        role="region"
        aria-label={regionLabel}
        className="tkxvp"
        data-tkxvp={scope}
        data-mini={mini || undefined}
        tabIndex={0}
        onKeyDown={(e) => { poke(); player.handleKeyDown(e); }}
        onMouseMove={poke}
        onMouseLeave={() => setRecent(false)}
        style={{
          position: mini ? 'fixed' : 'relative',
          right: mini ? 16 : undefined,
          bottom: mini ? 16 : undefined,
          width: mini ? 'min(360px, 90vw)' : '100%',
          height: mini ? undefined : height ?? 'auto',
          zIndex: mini ? 1000 : undefined,
          boxShadow: mini ? '0 8px 32px rgba(0,0,0,0.45)' : undefined,
          background: '#000',
          borderRadius: theaterOn && !mini ? 0 : 8,
          overflow: 'hidden',
          userSelect: 'none',
        }}
      >
        <video
          ref={setVideo}
          poster={currentPoster}
          preload={preload}
          crossOrigin={crossOrigin}
          playsInline
          onClick={togglePlay}
          onDoubleClick={() => { if (allowFullscreen) void player.toggleFullscreen(); }}
          style={{
            width: '100%',
            height: '100%',
            maxHeight: theaterOn && !state.fullscreen ? '75vh' : undefined,
            // The video's own shape once known; 16:9 before that, or if it never loads.
            aspectRatio: height === undefined && !state.fullscreen ? 'auto 16 / 9' : undefined,
            display: 'block',
            objectFit: 'contain',
          }}
        >
          {currentSubs.map((sub, i) => (
            <track
              key={`${index}-${i}`}
              kind={sub.kind ?? 'subtitles'}
              label={sanitizeString(sub.label)}
              srcLang={sub.lang}
              src={sub.src}
              default={sub.default}
            />
          ))}
        </video>

        {overlay !== undefined && (
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{renderSlot(overlay, player)}</div>
        )}

        {showTitle && currentTitle && !mini && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              background: 'linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, transparent 100%)',
              padding: '16px 16px 32px',
              opacity: visible ? 1 : 0,
              transition: fade,
              pointerEvents: 'none',
            }}
          >
            <span style={{ color: '#fff', fontSize: '0.95rem', fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.7)' }}>
              {sanitizeString(currentTitle)}
            </span>
            {currentChapter && (
              <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.8rem', marginLeft: 8 }}>
                — {sanitizeString(currentChapter.label)}
              </span>
            )}
          </div>
        )}

        {flash && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              background: 'rgba(0,0,0,0.45)',
              color: '#fff',
              borderRadius: '50%',
              width: 64,
              height: 64,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              animation: reducedMotion ? 'none' : 'tkxvp-flash 0.6s ease forwards',
              pointerEvents: 'none',
            }}
          >
            <SvgIcon path={flash === 'play' ? ICONS.play : ICONS.pause} size={32} />
          </div>
        )}

        {controls && big && !flash && (
          <button
            type="button"
            aria-label={labels.play}
            title={labels.play}
            onClick={togglePlay}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: 68,
              height: 68,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(0,0,0,0.6)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <SvgIcon path={ICONS.play} size={36} />
          </button>
        )}

        {state.waiting && !state.error && (
          <div role="status" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 10 }}>
            <span className="tkxvp-sr">{labels.loading}</span>
            <div
              aria-hidden="true"
              style={{
                width: 48,
                height: 48,
                border: '4px solid rgba(255,255,255,0.25)',
                borderTopColor: primary,
                borderRadius: '50%',
                animation: reducedMotion ? 'none' : 'tkxvp-spin 0.8s linear infinite',
              }}
            />
          </div>
        )}

        {state.error && (
          <div
            role="alert"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.85)',
              color: '#fff',
              zIndex: 20,
              gap: 12,
              padding: '16px 16px 64px',
            }}
          >
            <span style={{ color: '#f87171' }}><SvgIcon path={ICONS.error} size={48} /></span>
            <span style={{ fontSize: '0.9rem', maxWidth: '80%', textAlign: 'center' }}>{labels.errors[state.error.code]}</span>
            {state.error.code !== 'blocked-url' && (
              <button
                type="button"
                onClick={player.retry}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#fff',
                  color: '#111',
                  border: 'none',
                  borderRadius: 6,
                  padding: '8px 18px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <SvgIcon path={ICONS.refresh} size={18} />
                {labels.retry}
              </button>
            )}
          </div>
        )}

        {mini && (
          <button
            type="button"
            aria-label={labels.closeMiniPlayer}
            title={labels.closeMiniPlayer}
            onClick={() => { player.pause(); setMiniDismissed(true); }}
            style={{
              position: 'absolute',
              top: 6,
              right: 6,
              zIndex: 30,
              background: 'rgba(0,0,0,0.6)',
              color: '#fff',
              border: 'none',
              borderRadius: '50%',
              width: 28,
              height: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <SvgIcon path={ICONS.close} size={16} />
          </button>
        )}

        {controls && (
          <div
            onMouseEnter={() => setControlsHovered(true)}
            onMouseLeave={() => setControlsHovered(false)}
            onFocus={() => setControlsFocused(true)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setControlsFocused(false); }}
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 70%, transparent 100%)',
              padding: '32px 12px 8px',
              opacity: visible ? 1 : 0,
              transition: fade,
              // Above the error overlay, so another quality or source can be picked.
              zIndex: 25,
            }}
          >
            {/* Seek bar */}
            <div
              ref={progressRef}
              {...player.getSeekSliderProps()}
              onPointerDown={onSeekPointerDown}
              onPointerMove={onSeekPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onPointerLeave={() => setHover(null)}
              className="tkxvp-seek"
              style={{
                position: 'relative',
                height: 6,
                borderRadius: 3,
                background: 'rgba(255,255,255,0.25)',
                cursor: known ? 'pointer' : 'default',
                marginBottom: 8,
                touchAction: 'none',
              }}
            >
              <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${pct(state.bufferedEnd)}%`, background: 'rgba(255,255,255,0.3)', borderRadius: 3, pointerEvents: 'none' }} />
              {player.loopRange && (
                <div aria-hidden="true" style={{ position: 'absolute', top: -2, bottom: -2, left: `${pct(player.loopRange.start)}%`, width: `${pct(player.loopRange.end) - pct(player.loopRange.start)}%`, background: 'rgba(250,204,21,0.45)', pointerEvents: 'none' }} />
              )}
              {loopStart !== null && (
                <div aria-hidden="true" style={{ position: 'absolute', top: -4, bottom: -4, left: `${pct(loopStart)}%`, width: 2, background: '#facc15', pointerEvents: 'none' }} />
              )}
              <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${pct(state.currentTime)}%`, background: primary, borderRadius: 3, pointerEvents: 'none' }} />
              <div aria-hidden="true" style={{ position: 'absolute', top: '50%', left: `${pct(state.currentTime)}%`, transform: 'translate(-50%, -50%)', width: 12, height: 12, borderRadius: '50%', background: primary, pointerEvents: 'none' }} />
              {known && currentChapters.map((ch, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  title={sanitizeString(ch.label)}
                  style={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(ch.time)}%`, width: 2, background: 'rgba(0,0,0,0.7)', zIndex: 2, pointerEvents: 'none' }}
                />
              ))}
              {hover && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    bottom: 14,
                    left: hover.x,
                    transform: 'translateX(-50%)',
                    background: 'rgba(0,0,0,0.85)',
                    color: '#fff',
                    fontSize: '0.72rem',
                    padding: 4,
                    borderRadius: 4,
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                    textAlign: 'center',
                  }}
                >
                  {thumb}
                  {formatMediaTime(hover.time)}
                  {chapterAt(currentChapters, hover.time) && (
                    <span style={{ display: 'block', fontSize: '0.65rem', color: 'rgba(255,255,255,0.8)' }}>
                      {sanitizeString(chapterAt(currentChapters, hover.time)!.label)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: mini ? 'wrap' : undefined }}>
              {items && items.length > 1 && (
                <CtrlBtn onClick={() => goTo(index - 1)} label={labels.previous} disabled={index === 0} primary={primary}>
                  <SvgIcon path={ICONS.previous} size={20} />
                </CtrlBtn>
              )}
              <CtrlBtn onClick={togglePlay} label={state.paused ? labels.play : labels.pause} primary={primary}>
                <SvgIcon path={state.paused ? ICONS.play : ICONS.pause} size={22} />
              </CtrlBtn>
              {items && items.length > 1 && (
                <CtrlBtn onClick={() => goTo(index + 1)} label={labels.next} disabled={index === items.length - 1} primary={primary}>
                  <SvgIcon path={ICONS.next} size={20} />
                </CtrlBtn>
              )}
              {!mini && !state.live && (
                <>
                  <CtrlBtn onClick={() => player.seekBy(-seekStep)} label={labels.skipBack(seekStep)} primary={primary}>
                    <SvgIcon path={ICONS.replay} size={22} />
                  </CtrlBtn>
                  <CtrlBtn onClick={() => player.seekBy(seekStep)} label={labels.skipForward(seekStep)} primary={primary}>
                    <SvgIcon path={ICONS.forward} size={22} />
                  </CtrlBtn>
                </>
              )}

              {/* Volume */}
              <div
                style={{ display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => setVolumeOpen(true)}
                onMouseLeave={() => setVolumeOpen(false)}
                onFocus={() => setVolumeOpen(true)}
                onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setVolumeOpen(false); }}
              >
                <CtrlBtn onClick={player.toggleMute} label={state.muted ? labels.unmute : labels.mute} primary={primary}>
                  <SvgIcon path={volumeIcon} size={20} />
                </CtrlBtn>
                <div
                  style={{
                    width: volumeOpen ? 72 : 0,
                    opacity: volumeOpen ? 1 : 0,
                    overflow: 'hidden',
                    transition: reducedMotion ? 'none' : 'width 0.2s ease, opacity 0.2s ease',
                    padding: volumeOpen ? '8px 4px' : '8px 0',
                  }}
                >
                  <div
                    ref={volumeRef}
                    {...player.getVolumeSliderProps()}
                    onPointerDown={(e) => onVolumePointer(e, true)}
                    onPointerMove={(e) => onVolumePointer(e, false)}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="tkxvp-seek"
                    style={{ position: 'relative', height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.3)', cursor: 'pointer', touchAction: 'none' }}
                  >
                    <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${effectiveVolume * 100}%`, background: '#fff', borderRadius: 2 }} />
                    <div aria-hidden="true" style={{ position: 'absolute', top: '50%', left: `${effectiveVolume * 100}%`, transform: 'translate(-50%, -50%)', width: 10, height: 10, borderRadius: '50%', background: '#fff' }} />
                  </div>
                </div>
              </div>

              {/* Time */}
              {state.live ? (
                <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 4, background: '#b91c1c', color: '#fff', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em' }}>
                  {labels.live}
                </span>
              ) : (
                <span style={{ color: '#fff', fontSize: '0.78rem', fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums', marginLeft: 6, whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {formatMediaTime(state.currentTime)} / {formatMediaTime(known ? state.duration : 0)}
                </span>
              )}

              {controlsStart !== undefined && renderSlot(controlsStart, player)}

              <div style={{ flex: 1 }} />

              {allowLoopRange && !state.live && (
                <CtrlBtn onClick={onLoopClick} label={loopLabel} active={!!player.loopRange || loopStart !== null} primary={primary}>
                  <SvgIcon path={ICONS.repeat} size={20} />
                </CtrlBtn>
              )}

              {currentSubs.length > 0 && (
                <MenuButton
                  id={`${scope}-subs`}
                  label={labels.subtitles}
                  display={<SvgIcon path={ICONS.closedCaption} size={20} />}
                  options={[
                    { value: '-1', label: labels.subtitlesOff },
                    ...currentSubs.map((s, i) => ({ value: String(i), label: sanitizeString(s.label) })),
                  ]}
                  value={String(subtitleIdx)}
                  open={openMenu === 'subtitles'}
                  onOpenChange={menuHandlers.subtitles}
                  onSelect={(v) => setSubtitleIdx(Number(v))}
                  active={subtitleIdx >= 0}
                  primary={primary}
                />
              )}

              {!state.live && playbackRates.length > 1 && (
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
                />
              )}

              {player.sources.length > 1 && (
                <MenuButton
                  id={`${scope}-quality`}
                  label={`${labels.quality} ${sanitizeString(player.sources[player.sourceIndex]?.label ?? '')}`.trim()}
                  display={sanitizeString(player.sources[player.sourceIndex]?.label ?? '') || labels.quality}
                  options={player.sources.map((s, i) => ({ value: String(i), label: sanitizeString(s.label ?? s.type ?? labels.item(i)) }))}
                  value={String(player.sourceIndex)}
                  open={openMenu === 'quality'}
                  onOpenChange={menuHandlers.quality}
                  onSelect={(v) => player.selectSource(Number(v))}
                  primary={primary}
                />
              )}

              {allowPiP && pipSupported && !mini && (
                <CtrlBtn onClick={() => void player.togglePictureInPicture()} label={labels.pictureInPicture} pressed={state.pictureInPicture} active={state.pictureInPicture} primary={primary}>
                  <SvgIcon path={ICONS.pip} size={20} />
                </CtrlBtn>
              )}

              {allowDownload && downloadSrc && !mini && (
                <a
                  href={downloadSrc}
                  download
                  title={labels.download}
                  aria-label={labels.download}
                  style={{ color: '#fff', display: 'flex', alignItems: 'center', padding: 6 }}
                >
                  <SvgIcon path={ICONS.download} size={20} />
                </a>
              )}

              {controlsEnd !== undefined && renderSlot(controlsEnd, player)}

              {allowTheater && !mini && !state.fullscreen && (
                <CtrlBtn onClick={() => setTheater(!theaterOn)} label={theaterOn ? labels.exitTheater : labels.theater} pressed={theaterOn} primary={primary}>
                  <SvgIcon path={ICONS.theater} size={20} />
                </CtrlBtn>
              )}

              {allowFullscreen && !mini && (
                <CtrlBtn onClick={() => void player.toggleFullscreen()} label={state.fullscreen ? labels.exitFullscreen : labels.fullscreen} primary={primary}>
                  <SvgIcon path={state.fullscreen ? ICONS.fullscreenExit : ICONS.fullscreen} size={20} />
                </CtrlBtn>
              )}
            </div>
          </div>
        )}

        <style>{`
.tkxvp:focus-visible,.tkxvp button:focus-visible,.tkxvp a:focus-visible,.tkxvp [role="menuitemradio"]:focus-visible{outline:2px solid #fff;outline-offset:2px}
.tkxvp .tkxvp-seek:focus-visible{outline:2px solid #fff;outline-offset:4px}
.tkxvp-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@keyframes tkxvp-flash{0%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.5)}}
@keyframes tkxvp-spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
${cueCss}`}</style>
      </div>

      {showPlaylist && items && (
        <nav aria-label={labels.playlist} style={{ marginTop: 8 }}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {items.map((it, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => goTo(i)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 10px',
                    border: `1px solid ${i === index ? primary : theme.css.border}`,
                    borderRadius: 6,
                    background: i === index ? theme.css.surfaceAlt : theme.css.surface,
                    color: theme.css.text,
                    fontWeight: i === index ? 600 : 400,
                    cursor: 'pointer',
                  }}
                >
                  {i + 1}. {it.title ? sanitizeString(it.title) : labels.item(i)}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  );
});

TkxVideoPlayer.displayName = 'TkxVideoPlayer';
