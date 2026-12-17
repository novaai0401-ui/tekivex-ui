import type { ThemeTokens } from 'tekivex-ui';
import { TkxVideoPlayer } from 'tekivex-ui';
import { DemoSection } from '../layout/DemoSection';

export function VideoPlayerPage({ theme }: { theme: ThemeTokens }) {
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 32px', color: theme.text }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: 8 }}>Video Player</h1>
      <p style={{ color: theme.textMuted, marginBottom: 32 }}>
        A video player built on the <code>useMediaPlayer</code> hook: quality switching, playlists, chapters,
        subtitles, scrub previews, A-B repeat, frame stepping, theater and mini-player modes, HLS through a
        plug-in engine, keyboard shortcuts and translatable labels.
      </p>

      <DemoSection
        title="Basic Player"
        description="A video player with poster image and default controls."
        theme={theme}
        code={`import { TkxVideoPlayer } from 'tekivex-ui';

<TkxVideoPlayer
  src="https://www.w3schools.com/html/mov_bbb.mp4"
  poster="https://peach.blender.org/wp-content/uploads/title_anouncement.jpg"
/>`}
      >
        <TkxVideoPlayer
          src="https://www.w3schools.com/html/mov_bbb.mp4"
          poster="https://peach.blender.org/wp-content/uploads/title_anouncement.jpg"
        />
      </DemoSection>

      <DemoSection
        title="With Title"
        description="Displays a title overlay on the video player. Starts muted."
        theme={theme}
        code={`<TkxVideoPlayer
  src="https://www.w3schools.com/html/mov_bbb.mp4"
  title="Big Buck Bunny — Sample Video"
  autoPlay={false}
  muted
/>`}
      >
        <TkxVideoPlayer
          src="https://www.w3schools.com/html/mov_bbb.mp4"
          title="Big Buck Bunny — Sample Video"
          autoPlay={false}
          muted
        />
      </DemoSection>

      <DemoSection
        title="Quality, chapters and subtitles"
        description="Several labelled sources give a quality menu. Chapters mark the seek bar and name the current part."
        theme={theme}
        code={`<TkxVideoPlayer
  title="Big Buck Bunny"
  src={[
    { src: '/bunny-480.mp4', type: 'video/mp4', label: '480p' },
    { src: '/bunny-720.mp4', type: 'video/mp4', label: '720p' },
  ]}
  chapters={[
    { time: 0, label: 'Opening' },
    { time: 5, label: 'The meadow' },
  ]}
  subtitles={[{ label: 'English', src: '/bunny.en.vtt', lang: 'en' }]}
  captionStyle={{ fontSize: '1.3rem', background: 'rgba(0,0,0,0.75)' }}
  allowLoopRange
  allowTheater
/>`}
      >
        <TkxVideoPlayer
          title="Big Buck Bunny"
          src={[
            { src: 'https://www.w3schools.com/html/mov_bbb.mp4', type: 'video/mp4', label: '480p' },
            { src: 'https://www.w3schools.com/html/mov_bbb.mp4', type: 'video/mp4', label: '720p' },
          ]}
          chapters={[
            { time: 0, label: 'Opening' },
            { time: 5, label: 'The meadow' },
          ]}
          captionStyle={{ fontSize: '1.3rem', background: 'rgba(0,0,0,0.75)' }}
          allowLoopRange
          allowTheater
        />
      </DemoSection>

      <DemoSection
        title="Playlist"
        description="Plays the next item when one ends. Previous and next buttons appear, and the list can be shown below."
        theme={theme}
        code={`<TkxVideoPlayer
  playlist={[
    { src: '/intro.mp4', title: 'Introduction' },
    { src: '/setup.mp4', title: 'Setting up' },
    { src: '/deploy.mp4', title: 'Deploying' },
  ]}
  showPlaylist
/>`}
      >
        <TkxVideoPlayer
          playlist={[
            { src: 'https://www.w3schools.com/html/mov_bbb.mp4', title: 'Introduction' },
            { src: 'https://www.w3schools.com/html/movie.mp4', title: 'Setting up' },
          ]}
          showPlaylist
        />
      </DemoSection>

      <DemoSection
        title="HLS streaming"
        description="Streaming engines plug in, so the library has no dependencies. Safari plays HLS natively."
        theme={theme}
        code={`import Hls from 'hls.js';
import { createHlsEngine } from 'tekivex-ui/headless';

const engines = [createHlsEngine(Hls)];

<TkxVideoPlayer src="https://example.com/live/master.m3u8" engines={engines} />`}
      >
        <p style={{ color: theme.textMuted, margin: 0 }}>See the code: needs an HLS stream and hls.js in your app.</p>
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
            ['src', 'string', '\u2014', 'Video source URL'],
            ['poster', 'string', '\u2014', 'Thumbnail image URL'],
            ['title', 'string', '\u2014', 'Video title shown in overlay'],
            ['autoPlay', 'boolean', 'false', 'Auto-play on mount'],
            ['muted', 'boolean', 'false', 'Start muted'],
            ['loop', 'boolean', 'false', 'Loop video playback'],
            ['playlist', 'VideoPlaylistItem[]', '\u2014', 'Items to play in order; controlled with playlistIndex'],
            ['engines', 'MediaEngine[]', '\u2014', 'Streaming adapters, e.g. createHlsEngine(Hls)'],
            ['thumbnails', 'sprite | (time) => url', '\u2014', 'Scrub-bar previews'],
            ['allowLoopRange', 'boolean', 'false', 'Show the A-B repeat button'],
            ['allowTheater', 'boolean', 'false', 'Show the theater-mode button'],
            ['miniPlayer', 'boolean', 'false', 'Float in a corner while playing out of view'],
            ['captionStyle', 'VideoCaptionStyle', '\u2014', 'Font, colour and background of captions'],
            ['controlsStart / controlsEnd / overlay', 'ReactNode | (player) => ReactNode', '\u2014', 'Slots for custom controls'],
            ['labels', 'Partial<VideoPlayerLabels>', 'English', 'Every visible and spoken string'],
            ['ref', 'TkxVideoPlayerHandle', '\u2014', 'play, pause, seek, setVolume, selectSource, next, …'],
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
