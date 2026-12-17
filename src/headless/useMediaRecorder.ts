'use client';

// useMediaRecorder — records the microphone, the camera or the screen with the
// browser's MediaRecorder. No dependencies; nothing touches the browser during
// render, so it is SSR-safe.
//
// Lifecycle:  idle → requesting → ready → (countdown) → recording ⇄ paused → stopped
//             any step can end in error; discard() or reset() go back.

import { useCallback, useEffect, useRef, useState } from 'react';

export type RecorderSource = 'audio' | 'video' | 'screen';

export type RecorderStatus =
  | 'idle'
  | 'requesting'
  | 'ready'
  | 'countdown'
  | 'recording'
  | 'paused'
  | 'stopped'
  | 'error';

export type RecorderErrorCode =
  /** The browser has no MediaRecorder, or no way to capture this source. */
  | 'not-supported'
  /** Capture needs HTTPS (or localhost). */
  | 'insecure'
  /** The person, or a browser or OS setting, refused access. */
  | 'permission-denied'
  /** No microphone or camera was found. */
  | 'not-found'
  /** The device is in use by another app, or failed to start. */
  | 'in-use'
  /** No device matches the requested constraints (for example a device id that has gone). */
  | 'overconstrained'
  /** The recorder itself failed. */
  | 'recorder'
  | 'unknown';

export interface RecorderError {
  code: RecorderErrorCode;
  message: string;
  cause?: unknown;
}

export interface RecorderDevice {
  deviceId: string;
  groupId: string;
  kind: 'audioinput' | 'videoinput';
  label: string;
}

export interface Recording {
  blob: Blob;
  /** A `blob:` URL for the recording. Revoked on discard, on the next recording, and on unmount. Keep the blob, not the URL. */
  url: string;
  mimeType: string;
  /** Recorded seconds, not counting pauses. */
  duration: number;
  /** Bytes. */
  size: number;
  source: RecorderSource;
}

export interface UseMediaRecorderOptions {
  /** What to record. Default `'audio'`. */
  source?: RecorderSource;
  /** Record the microphone too, for `video` and `screen`. Default true. Always on for `audio`. */
  audio?: boolean;
  /** For `screen`: ask the browser to share the tab or system sound as well. Default true. */
  systemAudio?: boolean;
  /** Microphone to use; the browser's default when unset. */
  audioDeviceId?: string;
  /** Camera to use; the browser's default when unset. */
  videoDeviceId?: string;
  /** Extra microphone constraints, such as `{ echoCancellation: false }`. */
  audioConstraints?: MediaTrackConstraints;
  /** Extra camera or screen constraints, such as `{ width: 1280, height: 720 }`. */
  videoConstraints?: MediaTrackConstraints;
  /** Preferred container and codecs, in order. The first one the browser supports is used. */
  mimeType?: string | string[];
  audioBitsPerSecond?: number;
  videoBitsPerSecond?: number;
  /** Deliver data every this many milliseconds (see `onDataAvailable`), for uploading while recording. */
  timeslice?: number;
  /** Stop automatically after this many seconds of recording. */
  maxDuration?: number;
  /** Seconds of 3-2-1 countdown before recording starts. Default 0. */
  countdown?: number;
  /** Measure the input level for a meter (Web Audio). Default true. */
  levelMeter?: boolean;
  /** Turn the microphone, camera or screen share off when recording stops. Default true. */
  releaseOnStop?: boolean;
  onStatusChange?: (status: RecorderStatus) => void;
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  /** A recording is ready. */
  onComplete?: (recording: Recording) => void;
  /** A piece of the recording; with `timeslice`, while recording. */
  onDataAvailable?: (chunk: Blob) => void;
  onError?: (error: RecorderError) => void;
  onDiscard?: () => void;
  /** The time limit stopped the recording. */
  onTimeLimit?: () => void;
}

export interface MediaRecorderState {
  status: RecorderStatus;
  error: RecorderError | null;
  /** Whole seconds recorded so far (not counting pauses). */
  elapsed: number;
  /** Seconds left in the countdown. */
  countdownLeft: number;
  /** Input level from 0 to 1 (about −60 dB to 0 dB), in steps of 0.05. */
  level: number;
  devices: RecorderDevice[];
  /** The microphone and camera actually in use. */
  activeAudioDeviceId: string | undefined;
  activeVideoDeviceId: string | undefined;
  stream: MediaStream | null;
  recording: Recording | null;
  /** The container the recorder will use, or `''` to let the browser choose. */
  mimeType: string;
}

export interface MediaRecorderControls extends MediaRecorderState {
  /** Ask for access and start the live stream (meter and preview), without recording. */
  requestAccess: () => Promise<boolean>;
  /** Start recording (asking for access first if needed). Runs the countdown if set. */
  start: () => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  /** Stop recording; during the countdown, cancel it. */
  stop: () => void;
  /** Drop the finished recording, and go back to ready (or idle). */
  discard: () => void;
  /** Stop everything and turn the devices off. */
  reset: () => void;
  /** Read the device list again. */
  refreshDevices: () => Promise<void>;
  /** The level-meter analyser, when there is one. */
  getAnalyser: () => AnalyserNode | null;
}

const AUDIO_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
const VIDEO_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];

/** The first type this browser's MediaRecorder supports, or `''` (let the browser choose). */
export function pickRecorderMimeType(candidates: string[]): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      /* some browsers throw on unknown types */
    }
  }
  return '';
}

/** File extension for a recorder MIME type: `audio/webm;codecs=opus` → `webm`. */
export function recordingExtension(mimeType: string): string {
  const sub = mimeType.split(';')[0]?.split('/')[1]?.trim().toLowerCase() ?? '';
  if (sub === 'mp4') return mimeType.startsWith('audio') ? 'm4a' : 'mp4';
  if (sub === 'mpeg') return 'mp3';
  if (sub === 'x-matroska') return 'mkv';
  return /^[a-z0-9]{1,8}$/.test(sub) ? sub : 'webm';
}

/** Whether this browser can record `source` at all (ignores permissions and HTTPS). */
export function isRecorderSupported(source: RecorderSource = 'audio'): boolean {
  if (typeof navigator === 'undefined' || typeof MediaRecorder === 'undefined') return false;
  const md = navigator.mediaDevices;
  if (!md) return false;
  return source === 'screen' ? typeof md.getDisplayMedia === 'function' : typeof md.getUserMedia === 'function';
}

function toRecorderError(err: unknown): RecorderError {
  const name = (err as { name?: string } | null)?.name ?? '';
  const message = (err as { message?: string } | null)?.message || String(err);
  const code: RecorderErrorCode =
    name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError'
      ? 'permission-denied'
      : name === 'NotFoundError' || name === 'DevicesNotFoundError'
        ? 'not-found'
        : name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError'
          ? 'in-use'
          : name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError'
            ? 'overconstrained'
            : name === 'NotSupportedError'
              ? 'not-supported'
              : 'unknown';
  return { code, message, cause: err };
}

type AudioCtxCtor = typeof AudioContext;
const getAudioContextCtor = (): AudioCtxCtor | undefined =>
  typeof window === 'undefined'
    ? undefined
    : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtxCtor }).webkitAudioContext);

const withDevice = (constraints: MediaTrackConstraints | undefined, deviceId: string | undefined): MediaTrackConstraints | boolean =>
  deviceId ? { ...constraints, deviceId: { exact: deviceId } } : constraints ?? true;

interface Captured {
  stream: MediaStream;
  /** Every track we opened, including ones mixed away. */
  tracks: MediaStreamTrack[];
  mixer: AudioContext | null;
}

export function useMediaRecorder(options: UseMediaRecorderOptions = {}): MediaRecorderControls {
  const opts = useRef(options);
  opts.current = options;
  const source = options.source ?? 'audio';

  const [status, setStatusState] = useState<RecorderStatus>('idle');
  const [error, setError] = useState<RecorderError | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [countdownLeft, setCountdownLeft] = useState(0);
  const [level, setLevel] = useState(0);
  const [devices, setDevices] = useState<RecorderDevice[]>([]);
  const [active, setActive] = useState<{ audio?: string; video?: string }>({});
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [mimeType, setMimeTypeState] = useState('');
  const mimeRef = useRef('');
  const setMimeType = (type: string) => {
    mimeRef.current = type;
    if (mounted.current) setMimeTypeState(type);
  };

  const statusRef = useRef<RecorderStatus>('idle');
  const mounted = useRef(true);
  const captured = useRef<Captured | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const clock = useRef({ startedAt: 0, pausedAt: 0, pausedTotal: 0 });
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const meter = useRef<{ ctx: AudioContext; analyser: AnalyserNode; raf: number } | null>(null);
  const recordingRef = useRef<Recording | null>(null);
  const acquiring = useRef<Promise<boolean> | null>(null);
  const stopReason = useRef<'user' | 'limit' | 'ended'>('user');

  const setStatus = useCallback((next: RecorderStatus) => {
    if (statusRef.current === next) return;
    statusRef.current = next;
    if (mounted.current) setStatusState(next);
    opts.current.onStatusChange?.(next);
  }, []);

  const fail = useCallback(
    (err: RecorderError) => {
      if (mounted.current) setError(err);
      setStatus('error');
      opts.current.onError?.(err);
    },
    [setStatus],
  );

  const elapsedNow = () => {
    const c = clock.current;
    if (!c.startedAt) return 0;
    const now = performance.now();
    const pausedFor = statusRef.current === 'paused' && c.pausedAt ? now - c.pausedAt : 0;
    return Math.max(0, (now - c.startedAt - c.pausedTotal - pausedFor) / 1000);
  };

  const stopMeter = () => {
    const m = meter.current;
    meter.current = null;
    if (!m) return;
    cancelAnimationFrame(m.raf);
    void m.ctx.close().catch(() => undefined);
    if (mounted.current) setLevel(0);
  };

  const startMeter = (s: MediaStream) => {
    stopMeter();
    if (opts.current.levelMeter === false || s.getAudioTracks().length === 0) return;
    const Ctor = getAudioContextCtor();
    if (!Ctor || typeof requestAnimationFrame === 'undefined') return;
    try {
      const ctx = new Ctor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(s).connect(analyser);
      void ctx.resume?.().catch(() => undefined);
      const data = new Float32Array(analyser.fftSize);
      let last = 0;
      const loop = (t: number) => {
        if (!meter.current) return;
        meter.current.raf = requestAnimationFrame(loop);
        if (t - last < 80) return;
        last = t;
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!;
        const rms = Math.sqrt(sum / data.length);
        const db = rms > 0 ? 20 * Math.log10(rms) : -100;
        const next = Math.round(Math.min(1, Math.max(0, (db + 60) / 60)) * 20) / 20;
        if (mounted.current) setLevel(next);
      };
      meter.current = { ctx, analyser, raf: requestAnimationFrame(loop) };
    } catch {
      /* no meter; recording still works */
    }
  };

  const release = useCallback(() => {
    stopMeter();
    const c = captured.current;
    captured.current = null;
    if (c) {
      for (const t of c.tracks) {
        try {
          t.stop();
        } catch {
          /* already stopped */
        }
      }
      void c.mixer?.close().catch(() => undefined);
    }
    if (mounted.current) {
      setStream(null);
      setActive({});
    }
     
  }, []);

  const clearTimers = () => {
    if (tick.current) clearInterval(tick.current);
    if (countdownTimer.current) clearInterval(countdownTimer.current);
    tick.current = null;
    countdownTimer.current = null;
  };

  const revokeRecording = () => {
    const r = recordingRef.current;
    recordingRef.current = null;
    if (r) {
      try {
        URL.revokeObjectURL(r.url);
      } catch {
        /* nothing to revoke */
      }
    }
    if (mounted.current) setRecording(null);
  };

  const refreshDevices = useCallback(async () => {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.enumerateDevices) return;
    try {
      const list = await md.enumerateDevices();
      if (!mounted.current) return;
      setDevices(
        list
          .filter((d): d is MediaDeviceInfo & { kind: 'audioinput' | 'videoinput' } => d.kind === 'audioinput' || d.kind === 'videoinput')
          .map((d) => ({ deviceId: d.deviceId, groupId: d.groupId, kind: d.kind, label: d.label })),
      );
    } catch {
      /* keep the old list */
    }
  }, []);

  /** Open the devices for the current options. */
  const capture = async (): Promise<Captured> => {
    const o = opts.current;
    const src = o.source ?? 'audio';
    const md = navigator.mediaDevices;
    const wantMic = src === 'audio' || o.audio !== false;
    const micConstraints = withDevice(o.audioConstraints, o.audioDeviceId);

    if (src === 'screen') {
      const display = await md.getDisplayMedia({ video: o.videoConstraints ?? true, audio: o.systemAudio !== false });
      const tracks = display.getTracks();
      let mic: MediaStream | null = null;
      if (wantMic) {
        try {
          mic = await md.getUserMedia({ audio: micConstraints });
        } catch (err) {
          tracks.forEach((t) => t.stop());
          throw err;
        }
        tracks.push(...mic.getTracks());
      }
      const systemTracks = display.getAudioTracks();
      const micTracks = mic?.getAudioTracks() ?? [];
      let audioTracks: MediaStreamTrack[] = [...systemTracks, ...micTracks];
      let mixer: AudioContext | null = null;
      // A recorder keeps only one audio track, so mix system sound and the microphone.
      const Ctor = getAudioContextCtor();
      if (systemTracks.length > 0 && micTracks.length > 0 && Ctor) {
        mixer = new Ctor();
        const dest = mixer.createMediaStreamDestination();
        mixer.createMediaStreamSource(new MediaStream(systemTracks)).connect(dest);
        mixer.createMediaStreamSource(new MediaStream(micTracks)).connect(dest);
        audioTracks = dest.stream.getAudioTracks();
      }
      return { stream: new MediaStream([...display.getVideoTracks(), ...audioTracks.slice(0, 1)]), tracks, mixer };
    }

    const s = await md.getUserMedia({
      audio: wantMic ? micConstraints : false,
      video: src === 'video' ? withDevice(o.videoConstraints, o.videoDeviceId) : false,
    });
    return { stream: s, tracks: s.getTracks(), mixer: null };
  };

  const requestAccess = useCallback((): Promise<boolean> => {
    if (captured.current && statusRef.current !== 'error') return Promise.resolve(true);
    if (acquiring.current) return acquiring.current;
    const run = (async () => {
      const o = opts.current;
      const src = o.source ?? 'audio';
      if (mounted.current) setError(null);
      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        fail({ code: 'insecure', message: 'Recording needs a secure (HTTPS) page.' });
        return false;
      }
      if (!isRecorderSupported(src)) {
        fail({ code: 'not-supported', message: `This browser cannot record ${src === 'screen' ? 'the screen' : src}.` });
        return false;
      }
      setStatus('requesting');
      let c: Captured;
      try {
        c = await capture();
      } catch (err) {
        if (!mounted.current) return false;
        fail(toRecorderError(err));
        return false;
      }
      if (!mounted.current || (opts.current.source ?? 'audio') !== src) {
        // Unmounted, or the source changed while the browser was asking.
        c.tracks.forEach((t) => t.stop());
        void c.mixer?.close().catch(() => undefined);
        return false;
      }
      captured.current = c;
      setStream(c.stream);
      setActive({
        audio: c.stream.getAudioTracks()[0]?.getSettings?.().deviceId,
        video: src === 'video' ? c.stream.getVideoTracks()[0]?.getSettings?.().deviceId : undefined,
      });
      setMimeType(
        pickRecorderMimeType(
          o.mimeType ? ([] as string[]).concat(o.mimeType) : c.stream.getVideoTracks().length > 0 ? VIDEO_TYPES : AUDIO_TYPES,
        ),
      );
      // Ending a screen share from the browser's own bar ends the recording.
      for (const t of c.stream.getVideoTracks()) {
        t.addEventListener('ended', () => {
          if (captured.current !== c) return;
          if (statusRef.current === 'recording' || statusRef.current === 'paused') {
            stopReason.current = 'ended';
            recorder.current?.stop();
          } else {
            release();
            if (statusRef.current !== 'stopped') setStatus('idle');
          }
        });
      }
      startMeter(c.stream);
      setStatus('ready');
      void refreshDevices();
      return true;
    })().finally(() => {
      acquiring.current = null;
    });
    acquiring.current = run;
    return run;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fail, refreshDevices, release, setStatus]);

  const finalize = useCallback(
    (rec: MediaRecorder, type: string) => {
      clearTimers();
      const duration = elapsedNow();
      clock.current = { startedAt: 0, pausedAt: 0, pausedTotal: 0 };
      recorder.current = null;
      if (!mounted.current) return;
      const blob = new Blob(chunks.current, { type: rec.mimeType || type || chunks.current[0]?.type || '' });
      chunks.current = [];
      revokeRecording();
      const result: Recording = {
        blob,
        url: URL.createObjectURL(blob),
        mimeType: blob.type,
        duration,
        size: blob.size,
        source: opts.current.source ?? 'audio',
      };
      recordingRef.current = result;
      setRecording(result);
      setElapsed(Math.floor(duration));
      if (opts.current.releaseOnStop !== false || stopReason.current === 'ended') release();
      setStatus('stopped');
      if (stopReason.current === 'limit') opts.current.onTimeLimit?.();
      opts.current.onComplete?.(result);
    },
     
    [release, setStatus],
  );

  const begin = useCallback(() => {
    const c = captured.current;
    if (!c) return false;
    const o = opts.current;
    const mimeType = mimeRef.current;
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(c.stream, {
        ...(mimeType ? { mimeType } : {}),
        ...(o.audioBitsPerSecond ? { audioBitsPerSecond: o.audioBitsPerSecond } : {}),
        ...(o.videoBitsPerSecond ? { videoBitsPerSecond: o.videoBitsPerSecond } : {}),
      });
    } catch (err) {
      fail({ code: 'recorder', message: (err as Error)?.message || 'The recorder could not start.', cause: err });
      return false;
    }
    chunks.current = [];
    stopReason.current = 'user';
    rec.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        chunks.current.push(e.data);
        opts.current.onDataAvailable?.(e.data);
      }
    };
    rec.onstop = () => finalize(rec, mimeType);
    rec.onerror = (e: Event) => {
      const err = (e as unknown as { error?: unknown }).error;
      clearTimers();
      recorder.current = null;
      fail({ code: 'recorder', message: (err as Error | undefined)?.message || 'The recorder failed.', cause: err });
    };
    try {
      if (o.timeslice && o.timeslice > 0) rec.start(o.timeslice);
      else rec.start();
    } catch (err) {
      fail({ code: 'recorder', message: (err as Error)?.message || 'The recorder could not start.', cause: err });
      return false;
    }
    recorder.current = rec;
    revokeRecording();
    clock.current = { startedAt: performance.now(), pausedAt: 0, pausedTotal: 0 };
    setElapsed(0);
    setStatus('recording');
    o.onStart?.();
    let shown = 0;
    tick.current = setInterval(() => {
      const secs = elapsedNow();
      const whole = Math.floor(secs);
      if (whole !== shown && mounted.current) {
        shown = whole;
        setElapsed(whole);
      }
      const limit = opts.current.maxDuration;
      if (limit && limit > 0 && secs >= limit && recorder.current && recorder.current.state !== 'inactive') {
        stopReason.current = 'limit';
        if (tick.current) clearInterval(tick.current);
        tick.current = null;
        recorder.current.stop();
      }
    }, 100);
    return true;
     
  }, [fail, finalize, setStatus]);

  const start = useCallback(async (): Promise<boolean> => {
    const s = statusRef.current;
    if (s === 'recording' || s === 'paused' || s === 'countdown' || s === 'requesting') return false;
    if (!(await requestAccess())) return false;
    if (!mounted.current) return false;
    const n = Math.max(0, Math.floor(opts.current.countdown ?? 0));
    if (n === 0) return begin();
    setCountdownLeft(n);
    setStatus('countdown');
    let left = n;
    countdownTimer.current = setInterval(() => {
      left -= 1;
      if (mounted.current) setCountdownLeft(left);
      if (left <= 0) {
        if (countdownTimer.current) clearInterval(countdownTimer.current);
        countdownTimer.current = null;
        begin();
      }
    }, 1000);
    return true;
  }, [begin, requestAccess, setStatus]);

  const pause = useCallback(() => {
    const rec = recorder.current;
    if (!rec || rec.state !== 'recording') return;
    try {
      rec.pause();
    } catch {
      return;
    }
    clock.current.pausedAt = performance.now();
    setStatus('paused');
    opts.current.onPause?.();
  }, [setStatus]);

  const resume = useCallback(() => {
    const rec = recorder.current;
    if (!rec || rec.state !== 'paused') return;
    try {
      rec.resume();
    } catch {
      return;
    }
    const c = clock.current;
    if (c.pausedAt) c.pausedTotal += performance.now() - c.pausedAt;
    c.pausedAt = 0;
    setStatus('recording');
    opts.current.onResume?.();
  }, [setStatus]);

  const stop = useCallback(() => {
    if (statusRef.current === 'countdown') {
      clearTimers();
      if (mounted.current) setCountdownLeft(0);
      setStatus(captured.current ? 'ready' : 'idle');
      return;
    }
    const rec = recorder.current;
    if (!rec || rec.state === 'inactive') return;
    // Count the time up to now, even if paused.
    if (statusRef.current === 'paused') {
      const c = clock.current;
      if (c.pausedAt) c.pausedTotal += performance.now() - c.pausedAt;
      c.pausedAt = 0;
      statusRef.current = 'recording';
    }
    stopReason.current = 'user';
    rec.stop();
  }, [setStatus]);

  const discard = useCallback(() => {
    if (!recordingRef.current) return;
    revokeRecording();
    if (mounted.current) setElapsed(0);
    setStatus(captured.current ? 'ready' : 'idle');
    opts.current.onDiscard?.();
     
  }, [setStatus]);

  const reset = useCallback(() => {
    clearTimers();
    const rec = recorder.current;
    recorder.current = null;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    }
    chunks.current = [];
    clock.current = { startedAt: 0, pausedAt: 0, pausedTotal: 0 };
    release();
    revokeRecording();
    if (mounted.current) {
      setError(null);
      setElapsed(0);
      setCountdownLeft(0);
    }
    setStatus('idle');
     
  }, [release, setStatus]);

  // Switching source or device while live re-opens the devices; while recording it waits.
  const { audioDeviceId, videoDeviceId } = options;
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    const s = statusRef.current;
    if (s === 'recording' || s === 'paused' || s === 'countdown') return;
    if (s === 'ready') {
      release();
      setStatus('idle');
      void requestAccess();
    } else if (s === 'error' || s === 'requesting') {
      release();
      if (mounted.current) setError(null);
      setStatus('idle');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, audioDeviceId, videoDeviceId]);

  // Keep the device list current while mounted.
  useEffect(() => {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onChange = () => void refreshDevices();
    md.addEventListener('devicechange', onChange);
    return () => md.removeEventListener('devicechange', onChange);
  }, [refreshDevices]);

  // Unmount: stop recording, turn devices off, free the recording URL.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimers();
      const rec = recorder.current;
      recorder.current = null;
      if (rec && rec.state !== 'inactive') {
        rec.onstop = null;
        try {
          rec.stop();
        } catch {
          /* already stopped */
        }
      }
      release();
      const r = recordingRef.current;
      recordingRef.current = null;
      if (r) {
        try {
          URL.revokeObjectURL(r.url);
        } catch {
          /* nothing to revoke */
        }
      }
      statusRef.current = 'idle';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getAnalyser = useCallback(() => meter.current?.analyser ?? null, []);

  return {
    status,
    error,
    elapsed,
    countdownLeft,
    level,
    devices,
    activeAudioDeviceId: active.audio,
    activeVideoDeviceId: active.video,
    stream,
    recording,
    mimeType,
    requestAccess,
    start,
    pause,
    resume,
    stop,
    discard,
    reset,
    refreshDevices,
    getAnalyser,
  };
}
