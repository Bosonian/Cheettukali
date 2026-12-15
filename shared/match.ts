export function isFinished(gameId: string, phase: string) {
  return phase === 'match_over' || (phase === 'round_over' && (gameId === 'rummy' || gameId === 'donkey'));
}
export function isRematch(gameId: string, action: string) {
  return action === 'new_match' || (action === 'next_round' && (gameId === 'rummy' || gameId === 'donkey'));
}
