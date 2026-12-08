/* global jest */
// Reanimated 4: package.json "resolver" routes worklets to their JS implementation;
// the mock makes animations resolve synchronously.
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// Safe-area: provide fixed insets/frame so SafeAreaProvider renders its children.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
// Skia (D2.0): Canvas/Group/Circle/Line render as host Views labelled `skia-<Name>` so overlay
// tests can count joints/bones without a native canvas.
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  const host = (name) => {
    const C = ({ children, ...props }) =>
      React.createElement(View, { ...props, accessibilityLabel: `skia-${name}` }, children);
    C.displayName = `Skia${name}`;
    return C;
  };
  return {
    Canvas: host('Canvas'),
    Group: host('Group'),
    Circle: host('Circle'),
    Line: host('Line'),
    vec: (x = 0, y = 0) => ({ x, y }),
  };
});
// expo-audio (D2.0): players are plain jest.fn objects; tests assert calls, never play sound.
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(() => Promise.resolve()),
    replace: jest.fn(),
    remove: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
    volume: 1,
    playing: false,
  })),
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
}));
// expo-speech (DD-G3): on-device speech fallback; tests assert calls, never speak aloud.
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
// expo-mediapipe-pose (D2.0): native module absent in jest; src/services/cv binds it lazily.
jest.mock('expo-mediapipe-pose', () => ({}));
// AsyncStorage (v1.2.0, D-9A): official in-memory mock for the persisted auth session + local profile.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// expo-video (DD-S2): fake players record play/pause and let tests emit timeUpdate; VideoView is a host View.
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  const players = [];
  const makePlayer = () => {
    const handlers = {};
    const p = {
      loop: false,
      muted: false,
      currentTime: 0,
      timeUpdateEventInterval: 0,
      play: jest.fn(),
      pause: jest.fn(),
      addListener: jest.fn((event, cb) => {
        (handlers[event] = handlers[event] || []).push(cb);
        return { remove: jest.fn(() => { handlers[event] = handlers[event].filter((h) => h !== cb); }) };
      }),
      __emit: (event, payload) => (handlers[event] || []).slice().forEach((h) => h(payload)),
    };
    players.push(p);
    return p;
  };
  return {
    __players: players,
    useVideoPlayer: (_source, setup) => {
      const ref = React.useRef(null);
      if (!ref.current) {
        ref.current = makePlayer();
        if (setup) setup(ref.current);
      }
      return ref.current;
    },
    VideoView: ({ player, ...props }) => React.createElement(View, props),
  };
});

// Owner footage wired via the git-ignored src/services/cv/filmClips.local.ts must never change test
// behaviour: tests see the same "no clip" state on the demo laptop as in CI. Tests that need a clip
// mock '../services/cv/filmClips' directly (see combineFilm.test.tsx).
jest.mock('./src/services/cv/filmClips.local', () => ({ LOCAL_FILM_CLIPS: {} }), { virtual: true });

// The generated cue clips (src/services/audio/cueSources.ts -> assets/audio/cues/*.mp3) are preloaded by the app
// shell, so UI tests would see 13 extra audio players. Keep UI tests hermetic, as for film clips above: they see the
// caption/speech-only state. cuePlayer.test.ts checks the real generated module with jest.requireActual.
jest.mock('./src/services/audio/cueSources', () => ({
  CUE_AUDIO_SOURCES: { captain: {}, drill_sergeant: {}, hype: {} },
}));
