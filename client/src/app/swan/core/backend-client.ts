/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The only file of the Swan layout that calls MrGoose's backend (SwanBackend in contracts/backend.ts). Every call answers
 *          with a value or a sentence for the operator and never rejects. The token is added by the backendAuth interceptor.
 * SRP/DRY check: Pass - sends and receives. What the endpoints mean is up to the callers.
 */
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Answer, BinaryEndpoint, EndpointName, Problem, SwanBackend, SwanEndpoints } from '../contracts';
import '../../models';

const NO_ANSWER: Problem = { problem: 'MrGoose did not answer. Try again; if it keeps happening, restart the app.' };
const CANCELLED: Problem = { problem: 'This was stopped.', code: 'cancelled' };

@Injectable({ providedIn: 'root' })
export class BackendClient implements SwanBackend {
  private readonly http = inject(HttpClient);
  private readonly base = window.mrgoose?.backendUrl ?? 'http://127.0.0.1:5174';

  call<Name extends EndpointName>(
    name: Name, path: SwanEndpoints[Name]['path'], body: SwanEndpoints[Name]['body'], signal?: AbortSignal,
  ): Promise<Answer<SwanEndpoints[Name]['response']>> {
    const [method, address] = name.split(' '), values = (path ?? {}) as Record<string, string>;
    const url = this.base + address.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(values[key]));
    return answered(this.http.request<SwanEndpoints[Name]['response']>(method, url, { body: body ?? undefined }), signal);
  }

  bytes(address: BinaryEndpoint, signal?: AbortSignal): Promise<Answer<Blob>> {
    return answered(this.http.get(this.base + address, { responseType: 'blob' }), signal);
  }
}

/** Stopping also ends the request itself. */
function answered<Value extends object>(request: Observable<Value>, signal?: AbortSignal): Promise<Answer<Value>> {
  if (signal?.aborted) return Promise.resolve(CANCELLED);
  return new Promise(resolve => {
    const finish = (answer: Answer<Value>) => {
      signal?.removeEventListener('abort', stop);
      resolve(answer);
    };
    const stop = () => {
      sent.unsubscribe();
      finish(CANCELLED);
    };
    signal?.addEventListener('abort', stop, { once: true });
    const sent = request.subscribe({ next: finish, error: async (error: unknown) => finish(await problemIn(error)) });
  });
}

/** A refusal carries its own sentence. Anything else gets a plain one, never a technical message. */
async function problemIn(error: unknown): Promise<Problem> {
  if (!(error instanceof HttpErrorResponse)) return NO_ANSWER;
  let body: unknown = error.error;
  try {
    // A request for bytes gets its refusal as bytes too.
    if (body instanceof Blob) body = JSON.parse(await body.text());
  } catch { return NO_ANSWER; }
  const said = (body as Partial<Problem> | null)?.problem;
  return typeof said === 'string' && said ? { problem: said } : NO_ANSWER;
}
