/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Puts a text on the clipboard, exactly as it is. The caller says so on its own button; there is no toast here.
 * SRP/DRY check: Pass - Clipboard in SwanSingerApp.swift.
 */
import type { CopyFunction } from '../contracts';

/** False when Windows refused, as it does while another program holds the clipboard. */
export const copyText: CopyFunction = async text => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
