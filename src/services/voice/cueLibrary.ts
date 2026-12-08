import type { CachedCue, CoachPersona, CueId } from '../../types/contracts';

/** Tier 1: pre-written cue lines, zero recurring cost. */
export const CUE_TEXT: Readonly<Record<CoachPersona, Readonly<Record<CueId, string>>>> = {
  captain: {
    calibrate_step_back: "Step back so I can see all of you.",
    calibrate_hold_still: "Nice. Hold still while I find you.",
    ready_go: "You're set. Whenever you're ready.",
    out_of_frame: "Lost you for a sec. Step back in.",
    back_in_frame: "There you are. Carry on.",
    rhythm_good: "Lovely rhythm. Stay loose and keep it going.",
    pace_up: "Lift the tempo a touch. You've got more.",
    switch_feet: "Bring the other foot in. Stay balanced.",
    halfway: "Halfway. Breathe and keep your shape.",
    ten_seconds: "Ten seconds. Finish with composure.",
    final_push: "Last stretch. Show me what you've got.",
    turn_sharp: "Sink low into the turn, then drive out.",
    drill_complete: "Well done. Catch your breath, then we'll review.",
  },
  drill_sergeant: {
    calibrate_step_back: "Back up. I need your whole body in frame.",
    calibrate_hold_still: "Stand still till I've got you.",
    ready_go: "Clock's running. Go.",
    out_of_frame: "You're out of frame. Get back in.",
    back_in_frame: "Good. Back in position.",
    rhythm_good: "Tight rhythm. Don't ease off now.",
    pace_up: "Too slow. Quicker feet, let's go.",
    switch_feet: "Other foot. Weak side needs the work.",
    halfway: "Halfway. Stay with it, no shortcuts.",
    ten_seconds: "Ten seconds. Empty the tank.",
    final_push: "Everything you've got. Right now.",
    turn_sharp: "Plant, cut, drive. Sharper on that turn.",
    drill_complete: "That's done. You earned it. Debrief next.",
  },
  hype: {
    calibrate_step_back: "Scoot back so the camera gets all of you.",
    calibrate_hold_still: "Perfect, hold that pose a sec.",
    ready_go: "Let's go. Show me those feet.",
    out_of_frame: "Lost you for a sec. Hop back in.",
    back_in_frame: "And we're back. Keep it rolling.",
    rhythm_good: "That rhythm's clean. You're cooking.",
    pace_up: "Turn it up. Let's see those quick feet.",
    switch_feet: "Switch it up. Give the other foot a shot.",
    halfway: "Halfway and looking sharp. Keep it rolling.",
    ten_seconds: "Ten seconds left. Finish strong.",
    final_push: "Last push, champ. Leave it all out there.",
    turn_sharp: "Snap that turn. Like a pro.",
    drill_complete: "That was big. Go check your card.",
  },
};

/**
 * Bundled or CDN audio assets per persona and cue. Person B fills this on Day 2-3 after
 * generating audio once with ElevenLabs. A null entry means text-only for now.
 */
export const CUE_AUDIO_MANIFEST: Record<CoachPersona, Partial<Record<CueId, string>>> = {
  captain: {},
  drill_sergeant: {},
  hype: {},
};

export function getCachedCue(id: CueId, persona: CoachPersona): CachedCue {
  return {
    id,
    persona,
    text: CUE_TEXT[persona][id],
    audioUri: CUE_AUDIO_MANIFEST[persona][id] ?? null,
  };
}
