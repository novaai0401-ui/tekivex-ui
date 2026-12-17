'use client';

import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { useTheme } from '../themes';
import { sanitizeString } from '../engine/security';
import { getAccessibleForeground } from '../engine/wcag';
import { useReducedMotion } from '../hooks';
import { useControllable } from '../headless/useControllable';
import { formatMediaTime, formatMediaTimeSpoken } from '../headless/useMediaPlayer';
import {
  useMediaRecorder,
  recordingExtension,
  type MediaRecorderControls,
  type RecorderError,
  type RecorderErrorCode,
  type RecorderSource,
  type RecorderStatus,
  type Recording,
} from '../headless/useMediaRecorder';
import { MEDIA_ICONS, SvgIcon } from './media/controls';

export type {
  RecorderSource,
  RecorderStatus,
  RecorderError,
  RecorderErrorCode,
  Recording,
  RecorderDevice,
  MediaRecorderControls,
} from '../headless/useMediaRecorder';

// Recorder-only icons (kept here so the players don't carry them).
const ICONS = {
  mic: 'M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z',
  camera: 'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
  screen: 'M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.11-.9-2-2-2H4c-1.11 0-2 .89-2 2v10c0 1.1.89 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z',
  record: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  stop: 'M6 6h12v12H6z',
  trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  off: 'M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z',
};

const SOURCE_ICONS: Record<RecorderSource, string> = { audio: ICONS.mic, video: ICONS.camera, screen: ICONS.screen };

export interface MediaRecorderLabels {
  recorder: string;
  source: string;
  sources: Record<RecorderSource, string>;
  microphone: string;
  camera: string;
  /** Name for a device the browser has not labelled yet. */
  device: (kind: 'audioinput' | 'videoinput', index: number) => string;
  defaultDevice: string;
  /** The button that asks for access, per source. */
  allow: Record<RecorderSource, string>;
  requesting: string;
  record: string;
  pause: string;
  resume: string;
  stop: string;
  cancel: string;
  turnOff: string;
  download: string;
  recordAgain: string;
  discard: string;
  retry: string;
  level: string;
  livePreview: string;
  recordingPreview: string;
  /** Hint shown before access is granted. */
  hint: Record<RecorderSource, string>;
  statusText: Record<RecorderStatus, string>;
  /** Visible "time / limit" is spoken with these. */
  timeOf: (elapsed: string, limit: string) => string;
  countdown: (seconds: number) => string;
  stopped: (duration: string) => string;
  timeLimit: string;
  errors: Record<RecorderErrorCode, string>;
}

export const DEFAULT_RECORDER_LABELS: MediaRecorderLabels = {
  recorder: 'Recorder',
  source: 'Record from',
  sources: { audio: 'Microphone', video: 'Camera', screen: 'Screen' },
  microphone: 'Microphone',
  camera: 'Camera',
  device: (kind, i) => `${kind === 'audioinput' ? 'Microphone' : 'Camera'} ${i + 1}`,
  defaultDevice: 'Default',
  allow: { audio: 'Turn on microphone', video: 'Turn on camera', screen: 'Choose what to share' },
  requesting: 'Waiting for permission…',
  record: 'Record',
  pause: 'Pause',
  resume: 'Resume',
  stop: 'Stop',
  cancel: 'Cancel',
  turnOff: 'Turn off',
  download: 'Download',
  recordAgain: 'Record again',
  discard: 'Discard',
  retry: 'Try again',
  level: 'Input level',
  livePreview: 'Live preview',
  recordingPreview: 'Recording',
  hint: {
    audio: 'Turn on the microphone to check your level, then record.',
    video: 'Turn on the camera to see a preview, then record.',
    screen: 'Choose a screen, window or tab to share, then record.',
  },
  statusText: {
    idle: 'Not recording',
    requesting: 'Waiting for permission',
    ready: 'Ready',
    countdown: 'Starting',
    recording: 'Recording',
    paused: 'Paused',
    stopped: 'Recorded',
    error: 'Error',
  },
  timeOf: (elapsed, limit) => `${elapsed} of ${limit}`,
  countdown: (s) => `Recording in ${s}`,
  stopped: (d) => `Recording stopped. ${d}.`,
  timeLimit: 'Time limit reached.',
  errors: {
    'not-supported': 'This browser cannot record from this source.',
    insecure: 'Recording only works on a secure (HTTPS) page.',
    'permission-denied': 'Access was blocked. Allow it in the browser’s site settings, then try again.',
    'not-found': 'No device was found. Connect one and try again.',
    'in-use': 'The device is in use by another app, or could not start.',
    overconstrained: 'The selected device is not available.',
    recorder: 'The recording failed.',
    unknown: 'Something went wrong while recording.',
  },
};

/** Actions available through the component's `ref`. */
export interface TkxMediaRecorderHandle {
  requestAccess: () => Promise<boolean>;
  start: () => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  discard: () => void;
  reset: () => void;
  getRecording: () => Recording | null;
  getStream: () => MediaStream | null;
  getAnalyser: () => AnalyserNode | null;
}

type RecorderSlot = ReactNode | ((recorder: MediaRecorderControls) => ReactNode);

export interface TkxMediaRecorderProps {
  /** What to record. Controlled with `onSourceChange`. */
  source?: RecorderSource;
  defaultSource?: RecorderSource;
  onSourceChange?: (source: RecorderSource) => void;
  /** Sources the person can switch between. A switcher shows when there is more than one. */
  sources?: RecorderSource[];
  /** Record the microphone too, for camera and screen. Default true. */
  audio?: boolean;
  /** For the screen: ask to share tab or system sound. Default true. */
  systemAudio?: boolean;
  /** Show microphone and camera pickers. Default true. */
  devicePicker?: boolean;
  audioDeviceId?: string;
  defaultAudioDeviceId?: string;
  onAudioDeviceChange?: (deviceId: string) => void;
  videoDeviceId?: string;
  defaultVideoDeviceId?: string;
  onVideoDeviceChange?: (deviceId: string) => void;
  audioConstraints?: MediaTrackConstraints;
  videoConstraints?: MediaTrackConstraints;
  /** Preferred types, in order; the first the browser supports is used. */
  mimeType?: string | string[];
  audioBitsPerSecond?: number;
  videoBitsPerSecond?: number;
  /** Deliver data every this many ms through `onDataAvailable`. */
  timeslice?: number;
  /** Stop after this many seconds. Shows the time left. */
  maxDuration?: number;
  /** Seconds of countdown before recording. Default 0. */
  countdown?: number;
  /** Allow pausing. Default true. */
  allowPause?: boolean;
  /** Show the input level. Default true. */
  levelMeter?: boolean;
  /** Show the camera or screen while recording. Default true. */
  livePreview?: boolean;
  /** Mirror the live camera preview (not the recording). Default true for the camera. */
  mirror?: boolean;
  /** Play the recording back once stopped. Default true. */
  preview?: boolean;
  /** Offer a download link. Default true. */
  allowDownload?: boolean;
  /** Download name, without or with extension. Default `recording-<date>-<time>`. */
  fileName?: string | ((recording: Recording) => string);
  /** Turn devices off when recording stops. Default true. */
  releaseOnStop?: boolean;
  /** Region name. Default `labels.recorder`. */
  title?: string;
  labels?: Partial<MediaRecorderLabels>;
  /** Extra controls after the built-in ones. A function gets the recorder state and actions. */
  controlsEnd?: RecorderSlot;
  onStatusChange?: (status: RecorderStatus) => void;
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onComplete?: (recording: Recording) => void;
  onDataAvailable?: (chunk: Blob) => void;
  onError?: (error: RecorderError) => void;
  onDiscard?: () => void;
  onTimeLimit?: () => void;
  width?: CSSProperties['width'];
  className?: string;
  style?: CSSProperties;
}

function RecButton({ onClick, icon, children, style, disabled }: { onClick: () => void; icon: string; children: string; style: CSSProperties; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} style={{ ...style, opacity: disabled ? 0.6 : 1, cursor: disabled ? 'default' : 'pointer' }}>
      <SvgIcon path={icon} size={18} />
      {children}
    </button>
  );
}

/** `#abc` / `#aabbcc`, or the literal fallback in `var(--x, #aabbcc)`. */
function hexOf(value: string | undefined): string | undefined {
  const v = value?.trim() ?? '';
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
  const m = /^var\(\s*--[\w-]+\s*,\s*([^)]+)\)$/.exec(v);
  return m ? hexOf(m[1]) : undefined;
}

const pad = (n: number) => String(n).padStart(2, '0');

function defaultFileName(rec: Recording): string {
  const d = new Date();
  return `recording-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${recordingExtension(rec.mimeType)}`;
}

/** Keeps a download name to a plain file name. */
function safeFileName(name: string, rec: Recording): string {
  // eslint-disable-next-line no-control-regex
  let clean = name.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-').replace(/^\.+/, '').trim().slice(0, 120);
  if (!clean) return defaultFileName(rec);
  if (!/\.[a-z0-9]{2,5}$/i.test(clean)) clean += `.${recordingExtension(rec.mimeType)}`;
  return clean;
}

/** Recorder blobs (webm in Chromium) often report an infinite duration; find the real one. */
function fixDuration(e: SyntheticEvent<HTMLMediaElement>) {
  const el = e.currentTarget;
  if (Number.isFinite(el.duration)) return;
  const back = () => {
    el.removeEventListener('timeupdate', back);
    el.currentTime = 0;
  };
  el.addEventListener('timeupdate', back);
  try {
    el.currentTime = 1e101;
  } catch {
    el.removeEventListener('timeupdate', back);
  }
}

export const TkxMediaRecorder = forwardRef<TkxMediaRecorderHandle, TkxMediaRecorderProps>(function TkxMediaRecorder(props, ref) {
  const {
    source: sourceProp,
    defaultSource,
    onSourceChange,
    sources,
    audio = true,
    systemAudio = true,
    devicePicker = true,
    audioDeviceId,
    defaultAudioDeviceId = '',
    onAudioDeviceChange,
    videoDeviceId,
    defaultVideoDeviceId = '',
    onVideoDeviceChange,
    audioConstraints,
    videoConstraints,
    mimeType,
    audioBitsPerSecond,
    videoBitsPerSecond,
    timeslice,
    maxDuration,
    countdown = 0,
    allowPause = true,
    levelMeter = true,
    livePreview = true,
    mirror,
    preview = true,
    allowDownload = true,
    fileName,
    releaseOnStop = true,
    title,
    labels: labelsProp,
    controlsEnd,
    onStatusChange,
    onStart,
    onPause,
    onResume,
    onComplete,
    onDataAvailable,
    onError,
    onDiscard,
    onTimeLimit,
    width = '100%',
    className,
    style,
  } = props;

  const labels: MediaRecorderLabels = { ...DEFAULT_RECORDER_LABELS, ...labelsProp };
  const theme = useTheme();
  const { primary, text, textMuted, border, surface, surfaceAlt } = theme.css;
  const reducedMotion = useReducedMotion();
  // Text on the primary colour: black or white, whichever reads better.
  const primaryHex = hexOf(theme.raw?.primary) ?? hexOf(primary);
  const onPrimary = primaryHex ? getAccessibleForeground(primaryHex, ['#ffffff', '#000000']) : '#ffffff';
  const uid = useId();

  const [source, setSource] = useControllable<RecorderSource>({
    value: sourceProp,
    onChange: onSourceChange,
    defaultValue: defaultSource ?? sources?.[0] ?? 'audio',
  });
  const [micId, setMicId] = useControllable({ value: audioDeviceId, onChange: onAudioDeviceChange, defaultValue: defaultAudioDeviceId });
  const [camId, setCamId] = useControllable({ value: videoDeviceId, onChange: onVideoDeviceChange, defaultValue: defaultVideoDeviceId });

  const [announcement, setAnnouncement] = useState('');
  const limitHit = useRef(false);

  const rec = useMediaRecorder({
    source,
    audio,
    systemAudio,
    audioDeviceId: micId || undefined,
    videoDeviceId: camId || undefined,
    audioConstraints,
    videoConstraints,
    mimeType,
    audioBitsPerSecond,
    videoBitsPerSecond,
    timeslice,
    maxDuration,
    countdown,
    levelMeter,
    releaseOnStop,
    onStatusChange,
    onStart: () => {
      limitHit.current = false;
      setAnnouncement(labels.statusText.recording);
      onStart?.();
    },
    onPause: () => {
      setAnnouncement(labels.statusText.paused);
      onPause?.();
    },
    onResume: () => {
      setAnnouncement(labels.statusText.recording);
      onResume?.();
    },
    onTimeLimit: () => {
      limitHit.current = true;
      onTimeLimit?.();
    },
    onComplete: (r) => {
      const spoken = labels.stopped(formatMediaTimeSpoken(Math.floor(r.duration)));
      setAnnouncement(limitHit.current ? `${labels.timeLimit} ${spoken}` : spoken);
      onComplete?.(r);
    },
    onDataAvailable,
    onError,
    onDiscard,
  });

  const { status, stream, recording, error, level, elapsed, countdownLeft, devices } = rec;

  useEffect(() => {
    if (status === 'countdown' && countdownLeft > 0) setAnnouncement(labels.countdown(countdownLeft));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, countdownLeft]);

  useImperativeHandle(
    ref,
    () => ({
      requestAccess: rec.requestAccess,
      start: rec.start,
      pause: rec.pause,
      resume: rec.resume,
      stop: rec.stop,
      discard: rec.discard,
      reset: rec.reset,
      getRecording: () => rec.recording,
      getStream: () => rec.stream,
      getAnalyser: rec.getAnalyser,
    }),
    [rec],
  );

  // Live camera or screen.
  const liveRef = useRef<HTMLVideoElement | null>(null);
  const hasVideo = !!stream && stream.getVideoTracks().length > 0;
  const showLive = livePreview && hasVideo && status !== 'stopped';
  useEffect(() => {
    const el = liveRef.current;
    if (!el) return;
    el.srcObject = showLive ? stream : null;
    if (showLive) void el.play?.()?.catch?.(() => undefined);
  }, [showLive, stream]);

  const busy = status === 'recording' || status === 'paused' || status === 'countdown';
  const live = busy || status === 'ready';
  const hasAudio = !!stream && stream.getAudioTracks().length > 0;
  const isMirrored = (mirror ?? source === 'video') && source === 'video';

  const mics = devices.filter((d) => d.kind === 'audioinput');
  const cams = devices.filter((d) => d.kind === 'videoinput');
  const wantsMic = source === 'audio' || audio;
  const showMicPicker = devicePicker && wantsMic && mics.length > 1 && mics.some((d) => d.label);
  const showCamPicker = devicePicker && source === 'video' && cams.length > 1 && cams.some((d) => d.label);
  const sourceList = sources && sources.length > 1 ? sources : null;

  const btn = (variant: 'primary' | 'secondary' | 'danger'): CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 14px',
    borderRadius: 8,
    fontSize: '0.875rem',
    fontWeight: 600,
    fontFamily: 'inherit',
    lineHeight: 1.2,
    cursor: 'pointer',
    textDecoration: 'none',
    border: variant === 'secondary' ? `1px solid ${border}` : '1px solid transparent',
    background: variant === 'primary' ? primary : variant === 'danger' ? '#b91c1c' : 'transparent',
    color: variant === 'secondary' ? text : variant === 'primary' ? onPrimary : '#ffffff',
  });

  const selectStyle: CSSProperties = {
    font: 'inherit',
    fontSize: '0.85rem',
    padding: '6px 8px',
    borderRadius: 6,
    border: `1px solid ${border}`,
    background: surface,
    color: text,
    maxWidth: '100%',
  };

  const picker = (kind: 'audioinput' | 'videoinput') => {
    const list = kind === 'audioinput' ? mics : cams;
    const value = (kind === 'audioinput' ? micId || rec.activeAudioDeviceId : camId || rec.activeVideoDeviceId) ?? '';
    const id = `${uid}-${kind}`;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 180px' }}>
        <label htmlFor={id} style={{ fontSize: '0.75rem', fontWeight: 600, color: textMuted }}>
          {kind === 'audioinput' ? labels.microphone : labels.camera}
        </label>
        <select
          id={id}
          value={list.some((d) => d.deviceId === value) ? value : ''}
          disabled={busy || status === 'requesting'}
          onChange={(e) => (kind === 'audioinput' ? setMicId(e.target.value) : setCamId(e.target.value))}
          style={selectStyle}
        >
          {!list.some((d) => d.deviceId === value) && <option value="">{labels.defaultDevice}</option>}
          {list.map((d, i) => (
            <option key={d.deviceId || i} value={d.deviceId}>
              {d.label || labels.device(kind, i)}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const recordingUrl = recording?.url;
  const playback =
    status === 'stopped' && preview && recordingUrl ? (
      recording!.blob.type.startsWith('audio') || recording!.source === 'audio' ? (
        <audio controls src={recordingUrl} aria-label={labels.recordingPreview} onLoadedMetadata={fixDuration} style={{ width: '100%', display: 'block' }} />
      ) : (
        <video controls playsInline src={recordingUrl} aria-label={labels.recordingPreview} onLoadedMetadata={fixDuration} style={{ width: '100%', display: 'block', borderRadius: 8, background: '#000', maxHeight: 420 }} />
      )
    ) : null;

  const pct = Math.round(level * 100);
  const meter =
    levelMeter && hasAudio && live ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span aria-hidden="true" style={{ color: textMuted, display: 'flex' }}>
          <SvgIcon path={ICONS.mic} size={16} />
        </span>
        <div
          role="meter"
          aria-label={labels.level}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={`${pct}%`}
          className="tkxmr-meter"
          style={{ position: 'relative', flex: 1, height: 8, borderRadius: 4, background: surfaceAlt, border: `1px solid ${border}`, overflow: 'hidden' }}
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              width: `${pct}%`,
              background: level > 0.9 ? '#dc2626' : level > 0.7 ? '#ca8a04' : '#16a34a',
              transition: reducedMotion ? undefined : 'width 80ms linear',
            }}
          />
        </div>
      </div>
    ) : null;

  const stage =
    source === 'audio' ? null : (
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          background: '#0b0b0f',
          borderRadius: 8,
          overflow: 'hidden',
          display: playback ? 'none' : 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#e5e7eb',
        }}
      >
        <video
          ref={liveRef}
          muted
          playsInline
          autoPlay
          aria-label={labels.livePreview}
          hidden={!showLive}
          style={{ width: '100%', height: '100%', objectFit: 'contain', transform: isMirrored ? 'scaleX(-1)' : undefined }}
        />
        {!showLive && (
          <span aria-hidden="true" style={{ opacity: 0.5 }}>
            <SvgIcon path={SOURCE_ICONS[source]} size={48} />
          </span>
        )}
        {status === 'countdown' && (
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '4rem', fontWeight: 700, color: '#fff', background: 'rgba(0,0,0,0.35)' }}>
            {countdownLeft}
          </div>
        )}
      </div>
    );

  const timeText = formatMediaTime(elapsed);
  const limitText = maxDuration ? formatMediaTime(maxDuration) : '';
  const recordingNow = status === 'recording';
  const statusRow = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.875rem', flexWrap: 'wrap' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }} data-status={status}>
        <span
          aria-hidden="true"
          className={recordingNow && !reducedMotion ? 'tkxmr-pulse' : undefined}
          style={{ width: 10, height: 10, borderRadius: '50%', background: recordingNow ? '#dc2626' : status === 'paused' ? '#ca8a04' : textMuted, display: 'inline-block' }}
        />
        {status === 'countdown' ? labels.countdown(countdownLeft) : labels.statusText[status]}
      </span>
      {(busy || status === 'stopped') && (
        <span style={{ fontVariantNumeric: 'tabular-nums', color: textMuted }}>
          <span aria-hidden="true">{limitText ? `${timeText} / ${limitText}` : timeText}</span>
          <span className="tkxmr-sr">
            {limitText
              ? labels.timeOf(formatMediaTimeSpoken(elapsed), formatMediaTimeSpoken(maxDuration!))
              : formatMediaTimeSpoken(elapsed)}
          </span>
        </span>
      )}
      {maxDuration && busy ? (
        <div aria-hidden="true" style={{ flex: '1 1 80px', height: 4, borderRadius: 2, background: surfaceAlt, overflow: 'hidden' }}>
          <div style={{ width: `${Math.min(100, (elapsed / maxDuration) * 100)}%`, height: '100%', background: recordingNow ? '#dc2626' : textMuted }} />
        </div>
      ) : null}
    </div>
  );

  const downloadName = recording ? safeFileName(typeof fileName === 'function' ? fileName(recording) : fileName ?? defaultFileName(recording), recording) : '';
  const fatal = error?.code === 'not-supported' || error?.code === 'insecure';

  const retry = () => {
    rec.reset();
    void rec.requestAccess();
  };
  const recordAgain = () => {
    rec.discard();
    void rec.start();
  };

  const controls = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {status === 'idle' && (
        <RecButton style={btn('primary')} icon={SOURCE_ICONS[source]} onClick={() => void rec.requestAccess()}>
          {labels.allow[source]}
        </RecButton>
      )}
      {status === 'requesting' && (
        <RecButton style={btn('secondary')} icon={SOURCE_ICONS[source]} onClick={() => undefined} disabled>
          {labels.requesting}
        </RecButton>
      )}
      {status === 'ready' && (
        <>
          <RecButton style={btn('danger')} icon={ICONS.record} onClick={() => void rec.start()}>
            {labels.record}
          </RecButton>
          <RecButton style={btn('secondary')} icon={ICONS.off} onClick={rec.reset}>
            {labels.turnOff}
          </RecButton>
        </>
      )}
      {status === 'countdown' && (
        <RecButton style={btn('secondary')} icon={MEDIA_ICONS.close} onClick={rec.stop}>
          {labels.cancel}
        </RecButton>
      )}
      {(status === 'recording' || status === 'paused') && (
        <>
          {allowPause &&
            (status === 'recording' ? (
              <RecButton style={btn('secondary')} icon={MEDIA_ICONS.pause} onClick={rec.pause}>
                {labels.pause}
              </RecButton>
            ) : (
              <RecButton style={btn('secondary')} icon={ICONS.record} onClick={rec.resume}>
                {labels.resume}
              </RecButton>
            ))}
          <RecButton style={btn('danger')} icon={ICONS.stop} onClick={rec.stop}>
            {labels.stop}
          </RecButton>
        </>
      )}
      {status === 'stopped' && recording && (
        <>
          {allowDownload && (
            <a href={recording.url} download={downloadName} style={btn('primary')}>
              <SvgIcon path={MEDIA_ICONS.download} size={18} />
              {labels.download}
            </a>
          )}
          <RecButton style={btn('secondary')} icon={ICONS.record} onClick={recordAgain}>
            {labels.recordAgain}
          </RecButton>
          <RecButton style={btn('secondary')} icon={ICONS.trash} onClick={rec.discard}>
            {labels.discard}
          </RecButton>
        </>
      )}
      {status === 'error' && !fatal && (
        <RecButton style={btn('primary')} icon={MEDIA_ICONS.refresh} onClick={retry}>
          {labels.retry}
        </RecButton>
      )}
      {controlsEnd !== undefined && (typeof controlsEnd === 'function' ? controlsEnd(rec) : controlsEnd)}
    </div>
  );

  return (
    <div
      role="region"
      aria-label={title ? sanitizeString(title) : labels.recorder}
      className={['tkxmr', className].filter(Boolean).join(' ')}
      data-source={source}
      data-status={status}
      style={{ width, padding: 16, background: surface, color: text, border: `1px solid ${border}`, borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 12, boxSizing: 'border-box', ...style }}
    >
      {title && <div style={{ fontWeight: 600 }}>{sanitizeString(title)}</div>}

      {sourceList && (
        <div role="group" aria-label={labels.source} style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 8, background: surfaceAlt, alignSelf: 'flex-start', flexWrap: 'wrap' }}>
          {sourceList.map((s) => {
            const on = s === source;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                disabled={busy || status === 'requesting'}
                onClick={() => setSource(s)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: 'none',
                  font: 'inherit',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: busy ? 'default' : 'pointer',
                  background: on ? surface : 'transparent',
                  color: on ? text : textMuted,
                  boxShadow: on ? '0 1px 2px rgba(0,0,0,0.15)' : undefined,
                  opacity: busy && !on ? 0.6 : 1,
                }}
              >
                <SvgIcon path={SOURCE_ICONS[s]} size={16} />
                {labels.sources[s]}
              </button>
            );
          })}
        </div>
      )}

      {(showMicPicker || showCamPicker) && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {showMicPicker && picker('audioinput')}
          {showCamPicker && picker('videoinput')}
        </div>
      )}

      {stage}
      {playback}
      {source === 'audio' && status === 'countdown' && (
        <div aria-hidden="true" style={{ fontSize: '2.5rem', fontWeight: 700, textAlign: 'center' }}>
          {countdownLeft}
        </div>
      )}
      {meter}
      {(status === 'idle' || status === 'requesting') && <p style={{ margin: 0, fontSize: '0.85rem', color: textMuted }}>{labels.hint[source]}</p>}

      {status === 'error' && error && (
        <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', borderRadius: 8, border: '1px solid #dc2626', color: text, fontSize: '0.875rem' }}>
          <span aria-hidden="true" style={{ color: '#dc2626', display: 'flex' }}>
            <SvgIcon path={MEDIA_ICONS.error} size={18} />
          </span>
          <span>{labels.errors[error.code]}</span>
        </div>
      )}

      {statusRow}
      {controls}

      <div className="tkxmr-sr" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <style>{`
.tkxmr button:focus-visible,.tkxmr a:focus-visible,.tkxmr select:focus-visible,.tkxmr audio:focus-visible,.tkxmr video:focus-visible{outline:2px solid ${primary};outline-offset:2px}
.tkxmr-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@keyframes tkxmr-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.tkxmr-pulse{animation:tkxmr-pulse 1.2s ease-in-out infinite}`}</style>
    </div>
  );
});
