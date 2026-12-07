# Film Mode demo clips

Film Mode replays a pre-recorded clip of the player through the real drill pipeline, so the
demo works in Expo Go (no native camera). Pose landmarks are extracted offline.

## Add a clip (one drill)

1. Film the drill (portrait, full body in frame, steady phone).
2. Extract poses:
   `python scripts/extract-pose.py <video.mp4> --name ball_mastery`
   (see the script header for exact flags). This produces `ball_mastery.pose.json`.
3. Copy `ball_mastery.mp4` and `ball_mastery.pose.json` into `demo/clips/`.
4. Add the two `require` lines in `src/services/cv/filmClips.ts`:

   ```ts
   export const FILM_CLIPS: Partial<Record<DrillType, FilmClipAsset>> = {
     ball_mastery: {
       video: require('../../../demo/clips/ball_mastery.mp4'),
       pose: require('../../../demo/clips/ball_mastery.pose.json'),
     },
   };
   ```

Drill ids: `ball_mastery`, `agility_shuttle`. With a clip wired, Film is the default source on the
Combine screen; without one the Film option shows "Film clip not added yet" and is disabled.
Invalid pose JSON is treated as "no clip".
