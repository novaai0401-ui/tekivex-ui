# Audio and video: plan

TekiVex UI has one media component, `TkxVideoPlayer`. This plan adds a shared
headless engine, rebuilds the video player on it, and adds an audio player and
a recorder. Each sprint ships as its own pull request with tests, docs and
size budgets.

Ground rules, unchanged from the rest of the library:

- **Zero runtime dependencies.** Streaming formats (HLS, DASH) work through an
  engine the app passes in, such as hls.js. Safari's native HLS needs nothing.
- **Every media URL is sanitized** (`http:`, `https:`, `blob:` and relative
  URLs only), including `<source>`, `<track>` and `poster`.
- **WCAG 2.1 AA.** Sliders expose `aria-valuetext` ("1:23 of 4:56"), every
  control is keyboard-operable, and motion respects `prefers-reduced-motion`.
- **SSR-safe.** Nothing touches `window`, `document` or `navigator` during
  render.

## Sprint 1: `useMediaPlayer` (headless)

`tekivex-ui/headless`. One hook drives an `<audio>` or `<video>` element.

| Area | What it does |
|---|---|
| State | playing, paused, ended, waiting, seeking, current time, duration, buffered ranges, volume, muted, rate, loop, error, ready state, Picture-in-Picture |
| Actions | play, pause, toggle, seek, seekBy, setVolume, setMuted, toggleMute, setRate, setLoop, retry, stepFrame, PiP, fullscreen |
| Controlled or not | `volume`, `muted`, `playbackRate` and `loop` each work controlled (with `on…Change`) or uncontrolled |
| Keyboard | Shared shortcut map (Space/K, J/L, ←/→, ↑/↓, M, F, 0–9, `,`/`.`, `<`/`>`, Home/End), configurable or off |
| Slider props | `getSeekSliderProps()` and `getVolumeSliderProps()` return complete ARIA slider props and key handling |
| A-B loop | `setLoopRange(a, b)`: playback repeats between two times |
| Frame step | `stepFrame(±1)` at a configurable frame rate |
| Media Session | Title, artist, artwork and lock-screen / headset controls |
| Streaming | `engines` option: an engine claims a source and attaches to the element. `createHlsEngine(Hls)` wraps hls.js without depending on it |

## Sprint 2: `TkxVideoPlayer`

Rebuilt on the hook. Existing props keep working. Adds:

- **API and state:** an imperative ref (`play`, `pause`, `seek`, …) and controlled props.
- **Sources and streaming:** quality and source switching, playlists, and HLS through the engine adapter.
- **Scrubbing and playback:** scrub-bar thumbnails (sprite or per-time images), A-B loop and frame step.
- **Layout:** theater mode and a sticky mini-player.
- **Customization:** caption styling, slots for custom controls, and every label translatable.

## Sprint 3: `TkxAudioPlayer`

New. Compact and full layouts. Adds:

- **Playback:** playlist, speed, A-B loop and chapters.
- **Waveform:** drawn from precomputed peaks, or decoded from the file.
- **Sound:** an equalizer and a live visualizer, both through Web Audio and only when asked for.
- **System:** Media Session and a sleep timer.

## Sprint 4: `TkxMediaRecorder`

New. Records the microphone, the camera or the screen:

- **Before recording:** a device picker, a live level meter and permission and error states.
- **While recording:** pause and resume, and a time limit.
- **Output:** a preview of the recording, then a download or an `onComplete` callback with the `Blob`.
