# Film Mode demo clips

Film Mode replays a pre-recorded clip of the player through the real drill pipeline, so the
demo works in Expo Go (no native camera). Pose landmarks are extracted offline.

Clips stay on the demo laptop: `demo/clips/*.mp4`, `demo/clips/*.pose.json` and
`src/services/cv/filmClips.local.ts` are git-ignored, so footage never enters git, CI or audits.
Without the local file, the Film option shows "Film clip not added yet" and is disabled.

## Add a clip (one drill)

1. Film the drill (full body in frame, steady phone). Fix the rotation first; WhatsApp exports
   carry a rotation tag, so check one frame and pick `transpose=1` or `transpose=2`:
   `ffmpeg -i in.mp4 -vf "transpose=1,fps=30,format=yuv420p" -c:v h264_mf -b:v 4M -an upright.mp4`
2. Extract poses:
   `uv run --python 3.12 --with mediapipe --with opencv-python --with numpy scripts/extract-pose.py upright.mp4 --out-dir demo/footage/work --name clip --model heavy`
3. Trim the same window from the video and the pose JSON (shift timestamps to start at 0), and save
   them as `demo/clips/<drill>.mp4` and `demo/clips/<drill>.pose.json`.
4. Create `src/services/cv/filmClips.local.ts`:

   ```ts
   import type { DrillType } from '../../types/contracts';
   import type { FilmClipAsset } from './filmClips';

   export const LOCAL_FILM_CLIPS: Partial<Record<DrillType, FilmClipAsset>> = {
     ball_mastery: {
       video: require('../../../demo/clips/ball_mastery.mp4'),
       pose: require('../../../demo/clips/ball_mastery.pose.json'),
     },
   };
   ```

5. Restart Metro (`npx expo start --go --tunnel --clear`).

Drill ids: `ball_mastery`, `agility_shuttle`. Invalid pose JSON is treated as "no clip".
