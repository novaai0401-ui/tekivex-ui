import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createRef, StrictMode, type ReactNode } from 'react';
import { ThemeProvider, quantumDark } from '../src/themes';
import { TkxMediaRecorder, type TkxMediaRecorderHandle, type TkxMediaRecorderProps } from '../src/components/TkxMediaRecorder';
import {
  useMediaRecorder,
  pickRecorderMimeType,
  recordingExtension,
  type UseMediaRecorderOptions,
} from '../src/headless/useMediaRecorder';

// ── Fake capture devices ─────────────────────────────────────────────────────
class FakeTrack extends EventTarget {
  stop = vi.fn();
  constructor(public kind: 'audio' | 'video', public deviceId: string) { super(); }
  getSettings() { return { deviceId: this.deviceId }; }
}
class FakeStream {
  constructor(public tracks: FakeTrack[] = []) {}
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter((t) => t.kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter((t) => t.kind === 'video'); }
}
let recorders: FakeRecorder[] = [];
class FakeRecorder {
  static isTypeSupported = vi.fn((t: string) => /^(audio|video)\/webm/.test(t));
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  timeslice?: number;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor(public stream: FakeStream, public options: MediaRecorderOptions = {}) {
    this.mimeType = options.mimeType ?? 'audio/webm';
    recorders.push(this);
  }
  start(ts?: number) { this.state = 'recording'; this.timeslice = ts; }
  pause() { this.state = 'paused'; }
  resume() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['abc'], { type: this.mimeType }) });
    this.onstop?.();
  }
}
let level = 0;
let contexts: FakeAudioCtx[] = [];
class FakeAudioCtx {
  close = vi.fn(() => Promise.resolve());
  resume = vi.fn(() => Promise.resolve());
  destinations: FakeStream[] = [];
  constructor() { contexts.push(this); }
  createAnalyser() { return { fftSize: 0, getFloatTimeDomainData: (a: Float32Array) => a.fill(level) }; }
  createMediaStreamSource() { return { connect: vi.fn() }; }
  createMediaStreamDestination() {
    const stream = new FakeStream([new FakeTrack('audio', 'mix')]);
    this.destinations.push(stream);
    return { stream };
  }
}

const deviceList = [
  { kind: 'audioinput', deviceId: 'mic1', groupId: 'g1', label: 'Built-in mic' },
  { kind: 'audioinput', deviceId: 'mic2', groupId: 'g2', label: 'USB mic' },
  { kind: 'videoinput', deviceId: 'cam1', groupId: 'g3', label: 'FaceTime camera' },
  { kind: 'videoinput', deviceId: 'cam2', groupId: 'g4', label: 'USB camera' },
  { kind: 'audiooutput', deviceId: 'spk', groupId: 'g5', label: 'Speakers' },
];
const opened: FakeTrack[] = [];
const open = (kind: 'audio' | 'video', id: string) => { const t = new FakeTrack(kind, id); opened.push(t); return t; };
const idOf = (c: unknown, fallback: string) => ((c as { deviceId?: { exact?: string } })?.deviceId?.exact ?? fallback);

let md: {
  getUserMedia: ReturnType<typeof vi.fn>;
  getDisplayMedia: ReturnType<typeof vi.fn>;
  enumerateDevices: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  recorders = [];
  contexts = [];
  opened.length = 0;
  level = 0;
  md = {
    getUserMedia: vi.fn(async (c: { audio?: unknown; video?: unknown }) =>
      new FakeStream([
        ...(c.audio ? [open('audio', idOf(c.audio, 'mic1'))] : []),
        ...(c.video ? [open('video', idOf(c.video, 'cam1'))] : []),
      ])),
    getDisplayMedia: vi.fn(async (c: { audio?: boolean }) =>
      new FakeStream([open('video', 'screen'), ...(c.audio ? [open('audio', 'system')] : [])])),
    enumerateDevices: vi.fn(async () => deviceList),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: md });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('MediaStream', FakeStream);
  vi.stubGlobal('AudioContext', FakeAudioCtx);
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(performance.now()), 16) as unknown as number);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:http://localhost/rec-${++n}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (navigator as { mediaDevices?: unknown }).mediaDevices;
});

// performance.now() follows the fake Date.
const fakeClock = () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
};

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const W = ({ children }: { children: ReactNode }) => <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
const renderRec = (props: TkxMediaRecorderProps = {}, ref?: React.Ref<TkxMediaRecorderHandle>) =>
  render(<TkxMediaRecorder ref={ref} {...props} />, { wrapper: W });
const hook = (options: UseMediaRecorderOptions = {}) => renderHook((p: UseMediaRecorderOptions) => useMediaRecorder(p), { initialProps: options });

// ── Helpers ──────────────────────────────────────────────────────────────────
describe('recorder helpers', () => {
  it('picks the first supported type, or lets the browser choose', () => {
    expect(pickRecorderMimeType(['video/mp4', 'video/webm;codecs=vp9,opus'])).toBe('video/webm;codecs=vp9,opus');
    expect(pickRecorderMimeType(['audio/wav'])).toBe('');
  });

  it('maps types to file extensions', () => {
    expect(recordingExtension('audio/webm;codecs=opus')).toBe('webm');
    expect(recordingExtension('audio/mp4')).toBe('m4a');
    expect(recordingExtension('video/mp4;codecs=avc1')).toBe('mp4');
    expect(recordingExtension('audio/ogg')).toBe('ogg');
    expect(recordingExtension('weird/<script>')).toBe('webm');
  });
});

// ── Hook ─────────────────────────────────────────────────────────────────────
describe('useMediaRecorder', () => {
  it('opens the microphone, lists devices and picks a type', async () => {
    const onStatusChange = vi.fn();
    const { result } = hook({ onStatusChange });
    expect(result.current.status).toBe('idle');
    await act(async () => { await result.current.requestAccess(); });
    expect(md.getUserMedia).toHaveBeenCalledWith({ audio: true, video: false });
    expect(result.current.status).toBe('ready');
    expect(result.current.stream).not.toBeNull();
    expect(result.current.mimeType).toBe('audio/webm;codecs=opus');
    expect(result.current.activeAudioDeviceId).toBe('mic1');
    await flush();
    expect(result.current.devices.map((d) => d.deviceId)).toEqual(['mic1', 'mic2', 'cam1', 'cam2']);
    expect(onStatusChange.mock.calls.map((c) => c[0])).toEqual(['requesting', 'ready']);
  });

  it('records, pauses, resumes and stops with a blob', async () => {
    const onStart = vi.fn();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onComplete = vi.fn();
    const { result } = hook({ onStart, onPause, onResume, onComplete });
    await act(async () => { await result.current.start(); });
    expect(result.current.status).toBe('recording');
    expect(recorders[0]!.options.mimeType).toBe('audio/webm;codecs=opus');
    expect(onStart).toHaveBeenCalledTimes(1);
    act(() => result.current.pause());
    expect(result.current.status).toBe('paused');
    expect(recorders[0]!.state).toBe('paused');
    act(() => result.current.resume());
    expect(result.current.status).toBe('recording');
    act(() => result.current.stop());
    expect(result.current.status).toBe('stopped');
    const rec = result.current.recording!;
    expect(rec.blob.size).toBe(3);
    expect(rec.mimeType).toBe('audio/webm;codecs=opus');
    expect(rec.url).toMatch(/^blob:/);
    expect(rec.source).toBe('audio');
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(rec);
    // Devices are turned off after recording by default.
    expect(opened.every((t) => t.stop.mock.calls.length > 0)).toBe(true);
    expect(result.current.stream).toBeNull();
  });

  it('keeps devices on with releaseOnStop false', async () => {
    const { result } = hook({ releaseOnStop: false });
    await act(async () => { await result.current.start(); });
    act(() => result.current.stop());
    expect(opened[0]!.stop).not.toHaveBeenCalled();
    act(() => result.current.discard());
    expect(result.current.status).toBe('ready');
  });

  it('counts recorded time without pauses', async () => {
    fakeClock();
    const { result } = hook();
    await act(async () => { await result.current.start(); });
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(result.current.elapsed).toBe(3);
    act(() => result.current.pause());
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(result.current.elapsed).toBe(3);
    act(() => result.current.resume());
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(result.current.elapsed).toBe(5);
    act(() => result.current.stop());
    expect(result.current.recording!.duration).toBeCloseTo(5, 0);
  });

  it('stops at the time limit', async () => {
    fakeClock();
    const onTimeLimit = vi.fn();
    const onComplete = vi.fn();
    const { result } = hook({ maxDuration: 2, onTimeLimit, onComplete });
    await act(async () => { await result.current.start(); });
    await act(async () => { vi.advanceTimersByTime(2100); });
    expect(result.current.status).toBe('stopped');
    expect(onTimeLimit).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('counts down before recording, and stop cancels the countdown', async () => {
    fakeClock();
    const { result } = hook({ countdown: 3, releaseOnStop: false });
    await act(async () => { await result.current.start(); });
    expect(result.current.status).toBe('countdown');
    expect(result.current.countdownLeft).toBe(3);
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(result.current.countdownLeft).toBe(2);
    act(() => result.current.stop());
    expect(result.current.status).toBe('ready');
    expect(recorders).toHaveLength(0);
    await act(async () => { await result.current.start(); });
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(result.current.status).toBe('recording');
    expect(recorders).toHaveLength(1);
  });

  it('streams chunks with timeslice', async () => {
    const onDataAvailable = vi.fn();
    const { result } = hook({ timeslice: 500, onDataAvailable, audioBitsPerSecond: 64000 });
    await act(async () => { await result.current.start(); });
    expect(recorders[0]!.timeslice).toBe(500);
    expect(recorders[0]!.options.audioBitsPerSecond).toBe(64000);
    act(() => { recorders[0]!.ondataavailable?.({ data: new Blob(['x']) }); });
    expect(onDataAvailable).toHaveBeenCalledTimes(1);
    act(() => result.current.stop());
    expect(result.current.recording!.size).toBe(4);
  });

  it('asks for the chosen devices and re-opens on change', async () => {
    const { result, rerender } = hook({ source: 'video', audioDeviceId: 'mic2', videoDeviceId: 'cam2', videoConstraints: { width: 1280 } });
    await act(async () => { await result.current.requestAccess(); });
    expect(md.getUserMedia).toHaveBeenLastCalledWith({
      audio: { deviceId: { exact: 'mic2' } },
      video: { width: 1280, deviceId: { exact: 'cam2' } },
    });
    expect(result.current.mimeType).toBe('video/webm;codecs=vp9,opus');
    expect(result.current.activeVideoDeviceId).toBe('cam2');
    await act(async () => { rerender({ source: 'video', audioDeviceId: 'mic1', videoDeviceId: 'cam2' }); });
    await flush();
    expect(md.getUserMedia).toHaveBeenCalledTimes(2);
    expect(opened[0]!.stop).toHaveBeenCalled();
    expect(result.current.activeAudioDeviceId).toBe('mic1');
  });

  it('records the camera without the microphone when audio is false', async () => {
    const { result } = hook({ source: 'video', audio: false });
    await act(async () => { await result.current.requestAccess(); });
    expect(md.getUserMedia).toHaveBeenCalledWith({ audio: false, video: true });
  });

  it('mixes system sound and the microphone for the screen', async () => {
    const { result } = hook({ source: 'screen' });
    await act(async () => { await result.current.requestAccess(); });
    expect(md.getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: true });
    const s = result.current.stream as unknown as FakeStream;
    expect(s.getVideoTracks()[0]!.deviceId).toBe('screen');
    expect(s.getAudioTracks().map((t) => t.deviceId)).toEqual(['mix']);
    expect(contexts.some((c) => c.destinations.length === 1)).toBe(true);
  });

  it('stops recording when the screen share ends', async () => {
    const onComplete = vi.fn();
    const { result } = hook({ source: 'screen', audio: false, systemAudio: false, onComplete });
    await act(async () => { await result.current.start(); });
    expect(md.getUserMedia).not.toHaveBeenCalled();
    act(() => { opened[0]!.dispatchEvent(new Event('ended')); });
    expect(result.current.status).toBe('stopped');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['NotAllowedError', 'permission-denied'],
    ['NotFoundError', 'not-found'],
    ['NotReadableError', 'in-use'],
    ['OverconstrainedError', 'overconstrained'],
    ['TypeError', 'unknown'],
  ])('reports %s as %s', async (name, code) => {
    md.getUserMedia.mockRejectedValueOnce(Object.assign(new Error('nope'), { name }));
    const onError = vi.fn();
    const { result } = hook({ onError });
    await act(async () => { expect(await result.current.start()).toBe(false); });
    expect(result.current.status).toBe('error');
    expect(result.current.error?.code).toBe(code);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code }));
  });

  it('reports a browser without MediaRecorder', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    const { result } = hook();
    await act(async () => { await result.current.requestAccess(); });
    expect(result.current.error?.code).toBe('not-supported');
    expect(md.getUserMedia).not.toHaveBeenCalled();
  });

  it('reports an insecure page', async () => {
    const desc = Object.getOwnPropertyDescriptor(window, 'isSecureContext');
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false });
    try {
      const { result } = hook();
      await act(async () => { await result.current.requestAccess(); });
      expect(result.current.error?.code).toBe('insecure');
    } finally {
      if (desc) Object.defineProperty(window, 'isSecureContext', desc);
      else delete (window as { isSecureContext?: boolean }).isSecureContext;
    }
  });

  it('measures the input level', async () => {
    level = 0.1; // −20 dB
    const { result } = hook();
    await act(async () => { await result.current.requestAccess(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
    expect(result.current.level).toBeCloseTo(0.65, 2);
    expect(result.current.getAnalyser()).not.toBeNull();
  });

  it('frees the recording URL on discard and turns everything off on unmount', async () => {
    const { result, unmount } = hook({ releaseOnStop: false });
    await act(async () => { await result.current.start(); });
    act(() => result.current.stop());
    const first = result.current.recording!.url;
    act(() => result.current.discard());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(first);
    await act(async () => { await result.current.start(); });
    act(() => result.current.stop());
    const second = result.current.recording!.url;
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(second);
    expect(opened.every((t) => t.stop.mock.calls.length > 0)).toBe(true);
  });
});

// ── Component ────────────────────────────────────────────────────────────────
describe('TkxMediaRecorder', () => {
  it('renders on the server without touching devices', () => {
    const html = renderToString(<TkxMediaRecorder sources={['audio', 'video', 'screen']} />);
    expect(html).toContain('Turn on microphone');
    expect(md.getUserMedia).not.toHaveBeenCalled();
  });

  it('goes from permission to a downloadable recording', async () => {
    const onComplete = vi.fn();
    renderRec({ title: 'Voice note', onComplete });
    expect(screen.getByRole('region', { name: 'Voice note' })).toBeTruthy();
    expect(screen.getByText(/Turn on the microphone to check your level/)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    await flush();
    expect(screen.getByRole('meter', { name: 'Input level' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record' })); });
    expect(screen.getByRole('region').getAttribute('data-status')).toBe('recording');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    const link = screen.getByRole('link', { name: 'Download' }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toMatch(/^blob:/);
    expect(link.getAttribute('download')).toMatch(/^recording-\d{4}-\d{2}-\d{2}-\d{6}\.webm$/);
    expect(document.querySelector('audio[controls]')?.getAttribute('src')).toBe(link.getAttribute('href'));
    expect(screen.getByText(/^Recording stopped\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Turn on microphone' })).toBeTruthy();
  });

  it('switches source, and locks the switcher while recording', async () => {
    const onSourceChange = vi.fn();
    renderRec({ sources: ['audio', 'video', 'screen'], onSourceChange });
    const group = screen.getByRole('group', { name: 'Record from' });
    expect(group).toBeTruthy();
    const cam = screen.getByRole('button', { name: 'Camera' });
    fireEvent.click(cam);
    expect(onSourceChange).toHaveBeenCalledWith('video');
    expect(cam.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Turn on camera' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on camera' })); });
    await flush();
    const live = document.querySelector('video[aria-label="Live preview"]') as HTMLVideoElement & { srcObject: unknown };
    expect(live.hidden).toBe(false);
    expect(live.srcObject).toBeInstanceOf(FakeStream);
    expect(live.style.transform).toBe('scaleX(-1)');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record' })); });
    expect((screen.getByRole('button', { name: 'Screen' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers device pickers once devices have names', async () => {
    renderRec({ source: 'video' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on camera' })); });
    await flush();
    const mic = screen.getByLabelText('Microphone') as HTMLSelectElement;
    const camSel = screen.getByLabelText('Camera') as HTMLSelectElement;
    expect(mic.value).toBe('mic1');
    expect(camSel.value).toBe('cam1');
    await act(async () => { fireEvent.change(mic, { target: { value: 'mic2' } }); });
    await flush();
    expect(md.getUserMedia).toHaveBeenLastCalledWith({ audio: { deviceId: { exact: 'mic2' } }, video: true });
    expect((screen.getByLabelText('Microphone') as HTMLSelectElement).value).toBe('mic2');
  });

  it('shows errors with a retry, except when the browser cannot record', async () => {
    md.getUserMedia.mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
    renderRec();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    expect(screen.getByRole('alert').textContent).toMatch(/Access was blocked/);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
    await flush();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Record' })).toBeTruthy();
    cleanup();

    vi.stubGlobal('MediaRecorder', undefined);
    renderRec();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    expect(screen.getByRole('alert').textContent).toMatch(/cannot record/);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('shows the time limit and announces when it is reached', async () => {
    fakeClock();
    renderRec({ maxDuration: 60, levelMeter: false });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record' })); });
    expect(screen.getByText('0:00 / 1:00')).toBeTruthy();
    expect(screen.getByText('0 seconds of 1 minute')).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(60_100); });
    expect(screen.getByText(/^Time limit reached\. Recording stopped\./)).toBeTruthy();
  });

  it('sanitizes the download name and accepts labels', async () => {
    renderRec({ fileName: '../../etc/pass:wd', labels: { record: 'Rec', download: 'Save' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Rec' })); });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByRole('link', { name: 'Save' }).getAttribute('download')).toBe('-..-etc-pass-wd.webm');
  });

  it('exposes actions through the ref and the controls slot', async () => {
    const ref = createRef<TkxMediaRecorderHandle>();
    renderRec({ controlsEnd: (r) => <span data-testid="slot">{r.status}</span> }, ref);
    expect(screen.getByTestId('slot').textContent).toBe('idle');
    await act(async () => { await ref.current!.start(); });
    expect(screen.getByTestId('slot').textContent).toBe('recording');
    expect(ref.current!.getStream()).not.toBeNull();
    act(() => ref.current!.stop());
    expect(ref.current!.getRecording()?.blob.size).toBe(3);
    act(() => ref.current!.reset());
    expect(screen.getByTestId('slot').textContent).toBe('idle');
  });

  it('records again from a finished recording', async () => {
    renderRec();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record' })); });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record again' })); });
    expect(recorders).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();
  });

  it('works under StrictMode and turns devices off on unmount', async () => {
    const onComplete = vi.fn();
    const { unmount } = render(<StrictMode><TkxMediaRecorder releaseOnStop={false} onComplete={onComplete} /></StrictMode>, { wrapper: W });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Turn on microphone' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record' })); });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(md.getUserMedia).toHaveBeenCalledTimes(1);
    expect(opened[0]!.stop).not.toHaveBeenCalled();
    unmount();
    expect(opened[0]!.stop).toHaveBeenCalled();
  });
});
