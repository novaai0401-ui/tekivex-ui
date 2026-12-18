import{n as e}from"./TkxVideoPlayer-BkIUQZrx.js";import{t}from"./DemoSection-DTTmJD4M.js";import{t as n}from"./vendor-react-IC63q14b.js";var r=n();function i({theme:n}){return(0,r.jsxs)(`div`,{style:{maxWidth:900,margin:`0 auto`,padding:`40px 32px`,color:n.text},children:[(0,r.jsx)(`h1`,{style:{fontSize:`2rem`,fontWeight:700,marginBottom:8},children:`Video Player`}),(0,r.jsxs)(`p`,{style:{color:n.textMuted,marginBottom:32},children:[`A video player built on the `,(0,r.jsx)(`code`,{children:`useMediaPlayer`}),` hook: quality switching, playlists, chapters, subtitles, scrub previews, A-B repeat, frame stepping, theater and mini-player modes, HLS through a plug-in engine, keyboard shortcuts and translatable labels.`]}),(0,r.jsx)(t,{title:`Basic Player`,description:`A video player with poster image and default controls.`,theme:n,code:`import { TkxVideoPlayer } from 'tekivex-ui';

<TkxVideoPlayer
  src="https://www.w3schools.com/html/mov_bbb.mp4"
  poster="https://peach.blender.org/wp-content/uploads/title_anouncement.jpg"
/>`,children:(0,r.jsx)(e,{src:`https://www.w3schools.com/html/mov_bbb.mp4`,poster:`https://peach.blender.org/wp-content/uploads/title_anouncement.jpg`})}),(0,r.jsx)(t,{title:`With Title`,description:`Displays a title overlay on the video player. Starts muted.`,theme:n,code:`<TkxVideoPlayer
  src="https://www.w3schools.com/html/mov_bbb.mp4"
  title="Big Buck Bunny — Sample Video"
  autoPlay={false}
  muted
/>`,children:(0,r.jsx)(e,{src:`https://www.w3schools.com/html/mov_bbb.mp4`,title:`Big Buck Bunny — Sample Video`,autoPlay:!1,muted:!0})}),(0,r.jsx)(t,{title:`Quality, chapters and subtitles`,description:`Several labelled sources give a quality menu. Chapters mark the seek bar and name the current part.`,theme:n,code:`<TkxVideoPlayer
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
/>`,children:(0,r.jsx)(e,{title:`Big Buck Bunny`,src:[{src:`https://www.w3schools.com/html/mov_bbb.mp4`,type:`video/mp4`,label:`480p`},{src:`https://www.w3schools.com/html/mov_bbb.mp4`,type:`video/mp4`,label:`720p`}],chapters:[{time:0,label:`Opening`},{time:5,label:`The meadow`}],captionStyle:{fontSize:`1.3rem`,background:`rgba(0,0,0,0.75)`},allowLoopRange:!0,allowTheater:!0})}),(0,r.jsx)(t,{title:`Playlist`,description:`Plays the next item when one ends. Previous and next buttons appear, and the list can be shown below.`,theme:n,code:`<TkxVideoPlayer
  playlist={[
    { src: '/intro.mp4', title: 'Introduction' },
    { src: '/setup.mp4', title: 'Setting up' },
    { src: '/deploy.mp4', title: 'Deploying' },
  ]}
  showPlaylist
/>`,children:(0,r.jsx)(e,{playlist:[{src:`https://www.w3schools.com/html/mov_bbb.mp4`,title:`Introduction`},{src:`https://www.w3schools.com/html/movie.mp4`,title:`Setting up`}],showPlaylist:!0})}),(0,r.jsx)(t,{title:`HLS streaming`,description:`Streaming engines plug in, so the library has no dependencies. Safari plays HLS natively.`,theme:n,code:`import Hls from 'hls.js';
import { createHlsEngine } from 'tekivex-ui/headless';

const engines = [createHlsEngine(Hls)];

<TkxVideoPlayer src="https://example.com/live/master.m3u8" engines={engines} />`,children:(0,r.jsx)(`p`,{style:{color:n.textMuted,margin:0},children:`See the code: needs an HLS stream and hls.js in your app.`})}),(0,r.jsx)(`h2`,{style:{fontSize:`1.1rem`,fontWeight:600,marginBottom:16},children:`Props`}),(0,r.jsxs)(`table`,{style:{width:`100%`,borderCollapse:`collapse`,fontSize:13},children:[(0,r.jsx)(`thead`,{children:(0,r.jsx)(`tr`,{style:{borderBottom:`1px solid ${n.border}`},children:[`Prop`,`Type`,`Default`,`Description`].map(e=>(0,r.jsx)(`th`,{style:{textAlign:`left`,padding:`8px 12px`,color:n.textMuted,fontWeight:600},children:e},e))})}),(0,r.jsx)(`tbody`,{children:[[`src`,`string`,`—`,`Video source URL`],[`poster`,`string`,`—`,`Thumbnail image URL`],[`title`,`string`,`—`,`Video title shown in overlay`],[`autoPlay`,`boolean`,`false`,`Auto-play on mount`],[`muted`,`boolean`,`false`,`Start muted`],[`loop`,`boolean`,`false`,`Loop video playback`],[`playlist`,`VideoPlaylistItem[]`,`—`,`Items to play in order; controlled with playlistIndex`],[`engines`,`MediaEngine[]`,`—`,`Streaming adapters, e.g. createHlsEngine(Hls)`],[`thumbnails`,`sprite | (time) => url`,`—`,`Scrub-bar previews`],[`allowLoopRange`,`boolean`,`false`,`Show the A-B repeat button`],[`allowTheater`,`boolean`,`false`,`Show the theater-mode button`],[`miniPlayer`,`boolean`,`false`,`Float in a corner while playing out of view`],[`captionStyle`,`VideoCaptionStyle`,`—`,`Font, colour and background of captions`],[`controlsStart / controlsEnd / overlay`,`ReactNode | (player) => ReactNode`,`—`,`Slots for custom controls`],[`labels`,`Partial<VideoPlayerLabels>`,`English`,`Every visible and spoken string`],[`ref`,`TkxVideoPlayerHandle`,`—`,`play, pause, seek, setVolume, selectSource, next, …`]].map(([e,t,i,a])=>(0,r.jsxs)(`tr`,{style:{borderBottom:`1px solid ${n.border}`},children:[(0,r.jsx)(`td`,{style:{padding:`8px 12px`,fontFamily:`monospace`,color:n.primary},children:e}),(0,r.jsx)(`td`,{style:{padding:`8px 12px`,fontFamily:`monospace`,color:n.info},children:t}),(0,r.jsx)(`td`,{style:{padding:`8px 12px`,fontFamily:`monospace`,color:n.textMuted},children:i}),(0,r.jsx)(`td`,{style:{padding:`8px 12px`,color:n.text},children:a})]},e))})]})]})}export{i as VideoPlayerPage};