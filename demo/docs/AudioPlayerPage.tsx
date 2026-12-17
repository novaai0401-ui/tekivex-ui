import { useEffect, useState } from 'react';
import type { ThemeTokens } from 'tekivex-ui';
import { TkxAudioPlayer } from 'tekivex-ui';
import { DemoSection } from '../layout/DemoSection';

// The demo makes its own audio: a few seconds of generated tones as a WAV
// blob. It needs no network, and as a same-origin blob: URL it works with
// the equalizer and visualizer, which need CORS for files on other sites.
function toneWav(seconds: number, notes: number[], sampleRate = 22050): Blob {
  const n = Math.floor(seconds * sampleRate);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  const per = n / notes.length;
  for (let i = 0; i < n; i++) {
    const note = notes[Math.min(notes.length - 1, Math.floor(i / per))];
    const t = i / sampleRate;
    const local = (i % per) / per;
    const env = Math.min(1, local * 20) * (1 - local) * (0.6 + 0.4 * Math.sin(t * 3));
    const s = (Math.sin(2 * Math.PI * note * t) + 0.3 * Math.sin(4 * Math.PI * note * t)) * 0.35 * env;
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function useToneUrl(seconds: number, notes: number[]): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(toneWav(seconds, notes));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [seconds, notes]);
  return url;
}

const EPISODE = [262, 330, 392, 523, 392, 330, 294, 349, 440, 349];
const TRACK_A = [392, 494, 587];
const TRACK_B = [330, 415, 494];
const TRACK_C = [294, 370, 440];

export function AudioPlayerPage({ theme }: { theme: ThemeTokens }) {
  const episode = useToneUrl(20, EPISODE);
  const a = useToneUrl(6, TRACK_A);
  const b = useToneUrl(6, TRACK_B);
  const c = useToneUrl(6, TRACK_C);

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 32px', color: theme.text }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: 8 }}>Audio Player</h1>
      <p style={{ color: theme.textMuted, marginBottom: 32 }}>
        An audio player built on the <code>useMediaPlayer</code> hook: waveform seeking, chapters, playlists with
        repeat and shuffle, speed up to 3×, A-B repeat, a sleep timer, an equalizer and a live visualizer
        (Web Audio, only when asked for), lock-screen controls, keyboard shortcuts and translatable labels.
      </p>

      <DemoSection
        title="Podcast episode"
        description="A waveform decoded from the file, chapters, a sleep timer, an equalizer and a visualizer. The samples are generated tones."
        theme={theme}
        code={`import { TkxAudioPlayer } from 'tekivex-ui';

<TkxAudioPlayer
  src="/episodes/12.mp3"
  title="Episode 12: Shipping accessible media"
  artist="The Frontend Hour"
  album="Season 2"
  artwork="/covers/season-2.jpg"
  chapters={[
    { time: 0, label: 'Intro' },
    { time: 6, label: 'Interview' },
    { time: 14, label: 'Listener questions' },
  ]}
  waveform            // or peaks={[…]} to skip decoding
  sleepTimer
  allowLoopRange
  allowDownload
  equalizer           // Web Audio: cross-origin files need CORS
  visualizer="bars"
/>`}
      >
        {episode && (
          <TkxAudioPlayer
            src={episode}
            title="Episode 12: Shipping accessible media"
            artist="The Frontend Hour"
            album="Season 2"
            chapters={[
              { time: 0, label: 'Intro' },
              { time: 6, label: 'Interview' },
              { time: 14, label: 'Listener questions' },
            ]}
            waveform
            sleepTimer
            allowLoopRange
            allowDownload
            equalizer
            visualizer="bars"
          />
        )}
      </DemoSection>

      <DemoSection
        title="Playlist"
        description="Previous, next, repeat (off, all, one) and shuffle. The track list is shown in the full layout."
        theme={theme}
        code={`<TkxAudioPlayer
  playlist={[
    { src: '/a.mp3', title: 'Morning', artist: 'Tones' },
    { src: '/b.mp3', title: 'Noon', artist: 'Tones' },
    { src: '/c.mp3', title: 'Evening', artist: 'Tones' },
  ]}
  defaultRepeat="all"
/>`}
      >
        {a && (
          <TkxAudioPlayer
            playlist={[
              { src: a, title: 'Morning', artist: 'Tones' },
              { src: b, title: 'Noon', artist: 'Tones' },
              { src: c, title: 'Evening', artist: 'Tones' },
            ]}
            defaultRepeat="all"
          />
        )}
      </DemoSection>

      <DemoSection
        title="Compact"
        description="A single row, for messages, lists and cards."
        theme={theme}
        code={`<TkxAudioPlayer layout="compact" src="/voice-note.mp3" title="Voice note" artist="Priya" />`}
      >
        {a && <TkxAudioPlayer layout="compact" src={a} title="Voice note" artist="Priya" />}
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
            ['src', 'string | source | source[]', '\u2014', 'One URL, or alternatives'],
            ['title / artist / album / artwork', 'string', '\u2014', 'Shown in the player and on the lock screen'],
            ['layout', "'full' | 'compact'", "'full'", 'Full player or a single row'],
            ['playlist', 'AudioTrack[]', '\u2014', 'Tracks, each with its own chapters, peaks and artwork'],
            ['repeat / shuffle', "'off' | 'all' | 'one' / boolean", "'off' / false", 'Controlled or with default…'],
            ['chapters', 'AudioChapter[]', '\u2014', 'Markers on the seek bar and a chapter list'],
            ['waveform / peaks', 'boolean / number[]', '\u2014', 'Waveform seek bar, from peaks or decoded from the file'],
            ['equalizer', 'boolean', 'false', 'Band sliders and presets (Web Audio)'],
            ['visualizer', "boolean | 'bars' | 'wave'", 'false', 'Live spectrum or oscilloscope (Web Audio)'],
            ['sleepTimer', 'boolean', 'false', 'Pause after some minutes or at the end of the track'],
            ['skipBackStep / skipForwardStep', 'number', '15 / 30', 'Seconds for the skip buttons'],
            ['playbackRates', 'number[]', '0.5 … 3', 'Speed menu'],
            ['labels', 'Partial<AudioPlayerLabels>', 'English', 'Every visible and spoken string'],
            ['ref', 'TkxAudioPlayerHandle', '\u2014', 'play, seek, next, setSleepTimer, setEqGains, getAnalyser, …'],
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
