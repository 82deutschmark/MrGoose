/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The one way every Swan call answers: a value, or a sentence for the operator. Used by the desktop bridge,
 *          the backend client, the engine client and the shared services.
 * SRP/DRY check: Pass - types only. MrGoose's own { ok, code, note } answers stay with the standard layout.
 */

/**
 * What a screen may have to branch on. Everything else is only shown.
 *   off        the Swan layout is not on, so nothing was done
 *   busy       somebody else is working in Chrome; nothing was done and nothing is waiting
 *   moved      the tab is on another challenge or scenario than the call was for; nothing was changed
 *   closed     the tab is not open any more
 *   signed-out the Arena wants a sign-in first
 *   slow       the Arena asked to slow down; only a button may ask it again
 *   reloaded   the page was loaded again while the call was under way
 *   cancelled  the caller stopped it
 *   use-send   a click or a key on the page picture would have pressed the page's own Send; it was not passed on
 *   unsaved    going on would lose something that is not saved or not sent, so nothing was done; ask the operator, then say so in the call
 */
export type ProblemCode = 'off' | 'busy' | 'moved' | 'closed' | 'signed-out' | 'slow' | 'reloaded' | 'cancelled' | 'use-send' | 'unsaved';

/** A whole sentence for the operator, shown as it is. Never a stack trace, a path of the app's own or a token. */
export interface Problem { problem: string; code?: ProblemCode; }

/**
 * A value or a problem. Calls never reject: a thrown error is turned into a Problem by whoever implements the call.
 * Test with `'problem' in answer`. So a value is always an object or a list, never null or a bare text, and never has a
 * top-level field called `problem`; where a value comes with a warning the field is called `warning`.
 */
export type Answer<Value extends object> = Value | Problem;

/** The value of a call that has nothing to tell but that it worked. */
export interface Done { done: true; }

/** Ends a subscription. Safe to call twice. */
export type Unsubscribe = () => void;

/** A date and time as ISO 8601 text in UTC, such as "2026-12-27T17:18:00.000Z". Every date in a contract is one. */
export type IsoDate = string;
