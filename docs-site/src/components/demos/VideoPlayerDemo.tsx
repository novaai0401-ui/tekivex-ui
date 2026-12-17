import { TkxVideoPlayer } from 'tekivex-ui';
import { Preview } from '../Preview';

// Big Buck Bunny — a long-standing free / open-source demo video
// commonly used for HTML5 video testing. Hosted by the Blender
// Foundation. We point at the standardised "blender.org" copy.
const SRC = 'https://download.blender.org/peach/bigbuckbunny_movies/BigBuckBunny_320x180.mp4';

export function VideoPlayerBasic() {
  return (
    <Preview label="HTML5 video player with controls">
      <TkxVideoPlayer src={SRC} width={320} height={180} title="Big Buck Bunny sample" />
    </Preview>
  );
}
