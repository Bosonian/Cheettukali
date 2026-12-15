// Session IDs are short-lived routing labels. Authentication remains bound to the game socket.
export type VoiceMember = { playerId: string; id: string; muted: boolean };
export type VoiceDescription = { type: 'offer' | 'answer'; sdp: string };
export type TurnServer = { urls: string[]; username: string; credential: string };
export type VoiceCommand =
  | { type: 'voice_join'; supportsTurn?: boolean }
  | { type: 'voice_leave' }
  | { type: 'voice_mute'; muted: boolean }
  | { type: 'voice_remove'; to: string }
  | { type: 'voice_signal'; to: string; description: VoiceDescription };
export type VoiceEvent =
  | { type: 'voice_roster'; members: VoiceMember[]; turn?: TurnServer }
  | { type: 'voice_removed' }
  | { type: 'voice_signal'; from: string; to: string; description: VoiceDescription };
