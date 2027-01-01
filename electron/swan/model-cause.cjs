'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Says why nothing came from a model, where that matters: nobody was there ("unreached"), or somebody was and said
 *          nothing ("empty"). The files that ask a model mark their own errors with `because`; models.cjs reads the mark with
 *          `causeOf` and passes it on in the `end` part of an answer as `cause`, for whoever has to tell the two apart, which
 *          is the librarian. Every other problem has no cause and is only a sentence. EngineError.Cause in DashEngine.swift,
 *          and the rule for a server that was there and took too long in Answering.swift.
 * SRP/DRY check: Pass - the two words and the one rule, nothing else. The sentences stay where they are made, and an error that
 *          says nobody answered keeps the mark it had already (`isOff`, server-calls.cjs and opencode-service.cjs).
 */

const CAUSES = new Set(['unreached', 'empty']);

/** Marks an error made with fail() of problem.cjs, and gives the same error back. Not under the name `cause`, which an error of
 *  Node's own uses for the error behind it. */
function because(cause, error) {
  return CAUSES.has(cause) ? Object.assign(error, { modelCause: cause }) : error;
}

/**
 * "unreached", "empty" or undefined for a failed question. `wasThere`: the server had answered something before, such as its
 * list of models. One that was there and then took too long is slow with this question and may be quicker with the next, so
 * it does not count as unreached.
 */
function causeOf(error, { wasThere = false } = {}) {
  if (error?.isOff) return wasThere && error.isSlow ? undefined : 'unreached';
  return CAUSES.has(error?.modelCause) ? error.modelCause : undefined;
}

module.exports = { because, causeOf };
