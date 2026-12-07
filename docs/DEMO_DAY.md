# Demo day switch

One line in `.env` (restart Expo with `npx expo start -c` after changing it):

```
EXPO_PUBLIC_DEMO_MODE=false   # Live: Supabase squad + rivals, Claude debrief, ElevenLabs voice
EXPO_PUBLIC_DEMO_MODE=true    # Demo: zero network, seeded local squad, template debrief spoken on-device
```

- Demo mode is also forced whenever `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` is blank.
- Live mode degrades per feature: missing Anthropic key gives the template debrief, missing ElevenLabs key gives
  the debrief text spoken by the device voice, an offline start keeps the local seeded squad until the next
  foreground retry.
- Live mode creates one squad per player on first launch (stored on-device) with three clearly marked BOT
  rivals (Maya, Jonas, Amara). Under-13 players never join or create squads; they see the local seeded board.
- Cue lines during drills use cached clips, else the device voice. Nothing streams during a drill.
