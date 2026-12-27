/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The challenge an address of the Arena leads to, by the name the Arena itself has for it. "" for any other address.
 * SRP/DRY check: Pass - challenge-link.ts makes names for MrGoose's folders, in small letters and cut short; the page needs the Arena's own.
 */
export function slugIn(address: string): string {
  const found = /\/arena\/challenge\/([^/?#]+)/.exec(address);
  if (!found) return '';
  try { return decodeURIComponent(found[1]); } catch { return ''; }
}
