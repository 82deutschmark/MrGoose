'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The one way the Swan main-process files say that something did not work: an error that carries a whole sentence
 *          for the operator, and the turning of any thrown error into a Problem of the contract (result.ts). What a program
 *          threw by itself never reaches the screen, because it can hold paths; it goes to the console instead.
 * SRP/DRY check: Pass - no other module does this. The standard layout keeps its own { ok, code, note } answers.
 */

const CODES = new Set(['off', 'busy', 'moved', 'closed', 'signed-out', 'slow', 'reloaded', 'cancelled', 'use-send', 'unsaved']);

/** What the computer's own file errors mean, in words. */
const FILE_ERRORS = {
  ENOENT: 'The file or folder is not there any more.',
  EACCES: 'The computer refused access to the file.',
  EPERM: 'The computer refused access to the file.',
  EROFS: 'The computer refused access to the file.',
  EBUSY: 'The file is in use by another program.',
  ENOSPC: 'The disk is full.',
  EISDIR: 'That is a folder, not a file.',
  ENOTDIR: 'The file or folder is not there any more.',
  ENAMETOOLONG: 'The file name is too long.',
};
const UNKNOWN = 'That did not work. Try it again.';

/** An error to throw. `sentence` is shown as it is, so it holds no path of the app's own and no key. */
function fail(sentence, code) {
  return Object.assign(new Error(sentence), { problem: sentence }, CODES.has(code) ? { code } : {});
}

/** A thrown error as a Problem. `where` names the call in the console. */
function toProblem(error, where) {
  // an error with one of the contract's codes was made for the operator as well, so its message is a sentence
  const known = CODES.has(error?.code), sentence = error?.problem || (known && error.message);
  if (typeof sentence === 'string' && sentence) return { problem: sentence, ...(known ? { code: error.code } : {}) };
  console.error(`[mrgoose] ${where}:`, error);
  return { problem: (Object.hasOwn(FILE_ERRORS, error?.code) && FILE_ERRORS[error.code]) || UNKNOWN };
}

module.exports = { fail, toProblem };
