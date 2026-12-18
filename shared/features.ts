// Reviewed build switches shared by client and both authoritative servers.
export const features = {
  reactions: true,
  party: true,
  tvController: true,
  rememberTv: true,
  googleCast: true, // Also requires VITE_CAST_APP_ID at build time.
  audioReactions: false,
  resultSharing: true,
  bluff: true,
  ludo: true,
  snakes: true,
  fourInRow: true,
  quickLudo: true,
  tutorials: true,
  daily: true,
  privateClubs: true,
  voiceChat: true,
  voiceFeedbackGuard: true,
  whatsNew: true,
  support: false,
  ads: false,
};
