/**
 * Viral sharing utilities — WhatsApp deep link + Web Share API + clipboard fallback.
 */

export function openWhatsAppShare(text: string): void {
  const encoded = encodeURIComponent(text);
  const url = `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function nativeOrCopyShare(
  title: string,
  text: string,
  url: string
): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      // User dismissed native share sheet or unsupported payload; fall back to clipboard
    }
  }

  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function buildRoomInviteText(roomCode: string, joinUrl: string, hostName?: string): string {
  const hostPrefix = hostName ? `${hostName} invited you to ` : 'Join our ';
  return `🃏 ${hostPrefix}a game of 28 (ഇരുപത്തിയെട്ട്) on Turup!\nRoom Code: ${roomCode}\nTap to play on Wi-Fi or 4G/5G (zero download):\n${joinUrl}`;
}

export function buildSavedTableInviteText(tableName: string, gameName: string, joinUrl: string): string {
  return `🃏 Join ${tableName} to play ${gameName} on Turup!\nKeep this link for the next game:\n${joinUrl}`;
}

export function buildMatchResultShareText(
  winnerTeamName: string,
  loserTeamName: string,
  winnerScore: number,
  loserScore: number,
  appUrl: string
): string {
  return `🏆 ${winnerTeamName} beat ${loserTeamName} (${winnerScore}–${loserScore}) in 28 on Turup!\n☕ Play free with friends:\n${appUrl}`;
}
