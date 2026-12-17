# Media: `useMediaPlayer`

`useMediaPlayer` is the headless engine behind the library's audio and video
components. It drives any `<video>` or `<audio>` element, so you can also use it
to build your own player. It is exported from `tekivex-ui/headless`.

```tsx
import { useMediaPlayer, formatMediaTime } from 'tekivex-ui/headless';

function Player() {
  const p = useMediaPlayer({
    src: [
      { src: '/talk-720.mp4', type: 'video/mp4', label: '720p' },
      { src: '/talk-1080.mp4', type: 'video/mp4', label: '1080p' },
    ],
    startTime: 30,
    mediaSession: { title: 'Keynote', artist: 'Tekivex' },
  });
  const { state } = p;

  return (
    <div tabIndex={0} onKeyDown={p.handleKeyDown} aria-label="Video player">
      <video ref={p.ref} playsInline />
      <button onClick={p.toggle}>{state.playing ? 'Pause' : 'Play'}</button>
      <div {...p.getSeekSliderProps()} className="seek" />
      <span>{formatMediaTime(state.currentTime)} / {formatMediaTime(state.duration)}</span>
      <div {...p.getVolumeSliderProps()} className="volume" />
      <select value={p.sourceIndex} onChange={(e) => p.selectSource(Number(e.target.value))}>
        {p.sources.map((s, i) => <option key={s.src} value={i}>{s.label}</option>)}
      </select>
    </div>
  );
}
```

Don't add `<source>` children: the hook sets `media.src` itself, from the first
source the browser can play (or one a streaming engine claims).

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `src` | — | A URL, a `{ src, type?, label? }` item, or a list of them (fallbacks or qualities). |
| `defaultSourceIndex` | first playable | Which source to start with. |
| `autoPlay`, `startTime` | `false`, `0` | Applied once metadata loads, and again for each new `src`. |
| `volume` / `defaultVolume` / `onVolumeChange` | `1` | Controlled or uncontrolled. The same pattern applies to `muted`, `playbackRate` and `loop`. |
| `playbackRates` | `0.25 … 2` | The steps that `<` and `>` move through. |
| `seekStep`, `jumpStep`, `volumeStep` | `5`, `10`, `0.05` | Step sizes for the arrow keys, J/L, and up/down. |
| `frameRate` | `30` | Used by `stepFrame` and the `,` and `.` keys. |
| `keyboard` | `true` | `false` turns the shortcuts off; a partial map remaps them, e.g. `{ mute: ['x'] }`. |
| `getFullscreenElement` | the media element | What `toggleFullscreen` sends fullscreen; usually your player's wrapper. |
| `mediaSession` | `undefined` | `{ title, artist, album, artwork }` for the OS media controls. `false` leaves them alone. |
| `engines` | `[]` | Streaming adapters; see below. |
| `labels` | English | Every string screen readers hear, for translation. |
| `onPlay`, `onPause`, `onEnded`, `onTimeUpdate`, `onSeeked`, `onLoadedMetadata`, `onError`, `onSourceChange` | — | Event callbacks. |

## What it returns

- `ref`: put it on the media element.
- `state`: `playing`, `paused`, `ended`, `waiting`, `seeking`, `currentTime`,
  `duration`, `live`, `buffered`, `bufferedEnd`, `volume`, `muted`,
  `playbackRate`, `loop`, `readyState`, `error`, `playBlocked`,
  `pictureInPicture` and `fullscreen`.
- Actions: `play()` (resolves `false` if autoplay was blocked), `pause`,
  `toggle`, `stop`, `seek`, `seekBy`, `seekToRatio`, `setVolume`, `setMuted`,
  `toggleMute`, `setPlaybackRate`, `setLoop`, `setLoopRange({ start, end })`
  for A-B repeat, `stepFrame(±n)`, `selectSource(i)` (keeps the time and play
  state), `retry`, `togglePictureInPicture` and `toggleFullscreen`.
- `handleKeyDown`: put it on the player's wrapper. It ignores keys typed into
  text fields and keys pressed with Ctrl, Alt or Meta.
- `getSeekSliderProps()` and `getVolumeSliderProps()`: complete ARIA sliders
  with `aria-valuetext` (for example "1 minute 23 seconds of 4 minutes 56
  seconds", or "Live") and their own keyboard handling.

## Keyboard

| Keys | Action |
| --- | --- |
| Space, K | Play or pause |
| ← / → | Back or forward 5 s |
| J / L | Back or forward 10 s |
| ↑ / ↓ | Volume |
| M | Mute |
| F | Fullscreen |
| I | Picture-in-picture |
| Home / End | Start or end |
| `,` / `.` | Previous or next frame |
| `<` / `>` | Slower or faster |
| 0–9 | Jump to 0 %–90 % |

## Streaming (HLS, DASH)

The library has no runtime dependencies, so streaming engines plug in. For HLS,
pass hls.js to `createHlsEngine`:

```tsx
import Hls from 'hls.js';
import { useMediaPlayer, createHlsEngine } from 'tekivex-ui/headless';

const engines = [createHlsEngine(Hls, { lowLatencyMode: true })];

function Live() {
  const p = useMediaPlayer({ src: '/live/master.m3u8', engines });
  return <video ref={p.ref} />;
}
```

Safari and iOS play HLS natively, so the engine steps aside there. Create
`engines` outside the component (or memoise it) so the stream isn't rebuilt on
every render.

Any other engine is an object with `name`, `canHandle(source, media)` and
`attach(media, source)`, which returns a cleanup function.

## Security

Media URLs pass through `sanitizeMediaUrl`. Only `http:`, `https:`, `blob:`
and relative URLs are allowed. `javascript:`, `data:`, `file:` and others are
dropped; if every source is dropped, `state.error.code` is `'blocked-url'`.
Media Session artwork URLs are filtered the same way.

# `TkxVideoPlayer`

The video player component is built on `useMediaPlayer`, so everything above
also applies to it. Props from earlier versions keep working.

```tsx
import { useRef } from 'react';
import Hls from 'hls.js';
import { TkxVideoPlayer, type TkxVideoPlayerHandle } from 'tekivex-ui';
import { createHlsEngine } from 'tekivex-ui/headless';

const engines = [createHlsEngine(Hls)];

function Course() {
  const player = useRef<TkxVideoPlayerHandle>(null);
  return (
    <>
      <TkxVideoPlayer
        ref={player}
        engines={engines}
        playlist={[
          {
            title: 'Introduction',
            src: [
              { src: '/intro-720.mp4', label: '720p' },
              { src: '/intro-1080.mp4', label: '1080p' },
            ],
            chapters: [{ time: 0, label: 'Welcome' }, { time: 95, label: 'Agenda' }],
            subtitles: [{ label: 'English', src: '/intro.en.vtt', lang: 'en', default: true }],
            thumbnails: { sprite: '/intro-sprite.jpg', width: 160, height: 90, columns: 10, interval: 5 },
          },
          { title: 'Live Q&A', src: '/live/master.m3u8' },
        ]}
        showPlaylist
        allowLoopRange
        allowTheater
        miniPlayer
        captionStyle={{ fontSize: '1.4rem', background: 'rgba(0,0,0,0.8)' }}
      />
      <button onClick={() => player.current?.seek(95)}>Jump to the agenda</button>
    </>
  );
}
```

## What's new

| Feature | Props |
| --- | --- |
| Quality and source menu | `src` with several labelled items, `defaultSourceIndex`, `onSourceChange` |
| HLS and other streams | `engines` |
| Playlists | `playlist`, `playlistIndex` / `defaultPlaylistIndex` / `onPlaylistIndexChange`, `autoAdvance`, `showPlaylist` |
| Scrub previews | `thumbnails`: a sprite sheet or `(time) => url` |
| A-B repeat | `allowLoopRange`, or `ref.setLoopRange({ start, end })` |
| Frame stepping | `,` and `.` keys, `frameRate`, `ref.stepFrame(n)` |
| Theater mode | `allowTheater`, `theater` / `defaultTheater` / `onTheaterChange` |
| Mini player | `miniPlayer`: floats in a corner while playing out of view |
| Caption styling | `captionStyle` (`fontSize`, `fontFamily`, `color`, `background`) |
| Controlled values | `volume`, `playbackRate` (with `default…` and `on…Change`), `onMutedChange`, `onLoopChange` |
| Custom controls | `controlsStart`, `controlsEnd`, `overlay`: a node, or `(player) => node` |
| Translation | `labels`: every visible and spoken string, including error messages |
| Imperative API | `ref`: `play`, `pause`, `toggle`, `seek`, `seekBy`, `setVolume`, `setMuted`, `setPlaybackRate`, `setLoopRange`, `stepFrame`, `selectSource`, `selectItem`, `next`, `previous`, `toggleFullscreen`, `togglePictureInPicture`, `getState`, `getVideoElement` |
| Behaviour | `playbackRates`, `seekStep` (10), `volumeStep` (0.1), `keyboard`, `autoHideControls`, `mediaSession`, `preload`, `crossOrigin` |
| Events | `onSeeked`, `onLoadedMetadata`, `onError` as well as `onPlay`, `onPause`, `onEnded`, `onTimeUpdate` |

## Accessibility

- The player is a region named by its `title`, or "Video player".
- The seek and volume controls are sliders whose values are spoken, for
  example "1 minute 23 seconds of 4 minutes 56 seconds".
- Speed, quality and subtitles are menu buttons. Arrow keys open and move
  through a menu, Enter or Space picks an item, and Escape closes it and
  returns focus. Keys pressed in a menu don't trigger player shortcuts.
- Space and Enter on a focused control press that control. They only play or
  pause when the player itself has focus.
- Controls stay visible while they have focus or a menu is open.
- Loading is announced as a status, and errors as an alert with Retry.
- Animations are turned off for people who ask for reduced motion.

## Security

Video sources and subtitle tracks must be `http:`, `https:`, `blob:` or
relative URLs. Posters and preview images also accept raster `data:image/…`
URLs, but not SVG. Unsafe URLs are dropped. Caption styles only accept plain
CSS values, because they are written into a `<style>` element.
