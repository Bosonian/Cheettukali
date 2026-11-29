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
  return `🃏 ${hostPrefix}a round of 28 (ഇരുപത്തിയെട്ട്) on Cheettukali!\nRoom Code: ${roomCode}\nTap to sit on the veranda (works on Wi-Fi or 4G/5G):\n${joinUrl}`;
}

export function buildMatchResultShareText(
  winnerTeamName: string,
  loserTeamName: string,
  winnerScore: number,
  loserScore: number,
  appUrl: string
): string {
  return `🏆 Poli! ${winnerTeamName} beat ${loserTeamName} (${winnerScore}–${loserScore}) in 28 on Cheettukali (ചീട്ടുകളി)!\n☕ Challenge the cousins:\n${appUrl}`;
}
