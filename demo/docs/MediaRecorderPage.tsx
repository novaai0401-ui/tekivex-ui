import { useState } from 'react';
import type { ThemeTokens, Recording } from 'tekivex-ui';
import { TkxMediaRecorder } from 'tekivex-ui';
import { DemoSection } from '../layout/DemoSection';

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

export function MediaRecorderPage({ theme }: { theme: ThemeTokens }) {
  const [last, setLast] = useState<Recording | null>(null);

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 32px', color: theme.text }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: 8 }}>Media Recorder</h1>
      <p style={{ color: theme.textMuted, marginBottom: 32 }}>
        Records the microphone, the camera or the screen with the browser&apos;s own recorder. It has a device
        picker, a live level meter, a countdown, pause and resume, a time limit, playback of the result, and a
        download link or an <code>onComplete</code> callback with the file. Nothing is uploaded: the recording stays
        in the browser until your code sends it somewhere. Built on the <code>useMediaRecorder</code> hook from{' '}
        <code>tekivex-ui/headless</code>.
      </p>

      <DemoSection
        title="Voice note"
        description="The microphone, with a level meter, a one-minute limit and a 3-second countdown."
        theme={theme}
        code={`import { TkxMediaRecorder } from 'tekivex-ui';

<TkxMediaRecorder
  title="Voice note"
  maxDuration={60}
  countdown={3}
  onComplete={(recording) => upload(recording.blob)}
/>`}
      >
        <TkxMediaRecorder
          title="Voice note"
          maxDuration={60}
          countdown={3}
          onComplete={setLast}
        />
        {last && (
          <p style={{ marginTop: 12, fontSize: 13, color: theme.textMuted }}>
            <code>onComplete</code>: {last.mimeType || 'unknown type'}, {kb(last.size)}, {last.duration.toFixed(1)} s
          </p>
        )}
      </DemoSection>

      <DemoSection
        title="Microphone, camera or screen"
        description="A source switcher, camera and microphone pickers, and a live preview (mirrored for the camera, not in the file)."
        theme={theme}
        code={`<TkxMediaRecorder
  sources={['audio', 'video', 'screen']}
  defaultSource="video"
  videoConstraints={{ width: 1280, height: 720 }}
  mimeType={['video/webm;codecs=vp9,opus', 'video/mp4']}
  fileName="clip"
/>`}
      >
        <TkxMediaRecorder
          sources={['audio', 'video', 'screen']}
          defaultSource="video"
          videoConstraints={{ width: 1280, height: 720 }}
          mimeType={['video/webm;codecs=vp9,opus', 'video/mp4']}
          fileName="clip"
        />
      </DemoSection>

      <DemoSection
        title="Headless"
        description="The useMediaRecorder hook gives you the same state and actions for your own interface."
        theme={theme}
        code={`import { useMediaRecorder } from 'tekivex-ui/headless';

function Dictaphone() {
  const rec = useMediaRecorder({ maxDuration: 300, timeslice: 1000, onDataAvailable: sendChunk });
  return rec.status === 'recording'
    ? <button onClick={rec.stop}>Stop ({rec.elapsed}s)</button>
    : <button onClick={rec.start}>Record</button>;
}`}
      >
        <p style={{ margin: 0, fontSize: 14, color: theme.textMuted }}>
          See the code. With <code>timeslice</code>, <code>onDataAvailable</code> receives pieces of the recording while it
          runs, so you can upload as you go.
        </p>
      </DemoSection>

      <h2 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 16 }}>Props</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ borderBottom: `1px solid ${theme.border}` }}>
            {['Prop', 'Type', 'Default', 'Description'].map((h) => (
              <th key={h} style={{ textAlign: 'left', padding: '8px 12px', color: theme.textMuted, fontWeight: 600 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            ['source / sources', "'audio' | 'video' | 'screen'", "'audio'", 'What to record; more than one source shows a switcher'],
            ['audio / systemAudio', 'boolean', 'true', 'Add the microphone to camera and screen; share tab or system sound'],
            ['audioDeviceId / videoDeviceId', 'string', 'browser default', 'Controlled or with default…; a picker is shown'],
            ['audioConstraints / videoConstraints', 'MediaTrackConstraints', '\u2014', 'Echo cancellation, resolution, frame rate…'],
            ['mimeType', 'string | string[]', 'webm, then mp4', 'Preferred formats; the first supported one is used'],
            ['maxDuration', 'number (s)', '\u2014', 'Stop automatically; shows the time left'],
            ['countdown', 'number (s)', '0', 'Countdown before recording'],
            ['timeslice', 'number (ms)', '\u2014', 'Deliver pieces to onDataAvailable while recording'],
            ['allowPause / allowDownload / preview', 'boolean', 'true', 'Pause button, download link, playback'],
            ['levelMeter / livePreview / mirror', 'boolean', 'true', 'Input level, live camera or screen, mirrored camera'],
            ['fileName', 'string | (rec) => string', 'recording-<date>', 'Download name; unsafe characters are replaced'],
            ['onComplete', '(rec: Recording) => void', '\u2014', 'The Blob, a blob: URL, type, duration and size'],
            ['labels', 'Partial<MediaRecorderLabels>', 'English', 'Every visible and spoken string'],
            ['ref', 'TkxMediaRecorderHandle', '\u2014', 'start, pause, resume, stop, discard, reset, getRecording, …'],
          ].map(([prop, type, def, desc]) => (
            <tr key={prop} style={{ borderBottom: `1px solid ${theme.border}` }}>
              <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: theme.primary }}>{prop}</td>
              <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: theme.info }}>{type}</td>
              <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: theme.textMuted }}>{def}</td>
              <td style={{ padding: '8px 12px', color: theme.text }}>{desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
