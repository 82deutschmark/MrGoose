/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How a page of a site looks without the network, drawn 400 ms after typing stops. The drawing stands in a sandboxed frame
 *          without an origin of its own, so nothing in it reaches the app, and its scripts run only when asked. Ported from
 *          SitePreview.swift, with one self-contained document in place of the Mac's own address scheme.
 * SRP/DRY check: Pass - the document is made by site-drawing.ts; this fetches the pictures it needs and holds the frame.
 */
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import type { LibrarySite, SiteFile } from '../contracts';
import { SWAN_BACKEND } from '../desk/tokens';
import { isWebPage, resolvePath } from './site';
import { drawSite, framed } from './site-drawing';
import { loadsOf } from './site-text';

const PAUSE = 400;

/** The files that are not text and that some page, style or script of the site asks for. */
export function picturesOf(site: LibrarySite): SiteFile[] {
  const asked = new Set(site.files.flatMap(({ path, text }) => {
    const kind = isWebPage(path) ? 'page' : /\.css$/i.test(path) ? 'style' : null;
    return text === undefined || !kind ? [] : loadsOf(text, kind).map(address => resolvePath(address, path));
  }));
  return site.files.filter(file => file.blob !== undefined && asked.has(file.path));
}

const dataAddress = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

@Component({
  selector: 'swan-site-preview',
  template: `
    @if (problem(); as text) { <p role="alert">{{ text }}</p> }
    <!-- What a frame may do is settled when it is made, so each way has its own. -->
    @if (page(); as page) {
      @if (page.runsScripts) { <iframe title="How it looks" sandbox="allow-scripts" [srcdoc]="page.html"></iframe> }
      @else { <iframe title="How it looks" sandbox="" [srcdoc]="page.html"></iframe> }
    }
  `,
  styles: `
    :host { display: flex; flex: 1; flex-direction: column; min-height: 0; background: var(--swan-panel); }
    iframe { flex: 1; width: 100%; min-height: 0; border: 0; background: var(--swan-panel); }
    p { margin: 0; padding: 6px 8px; color: var(--swan-problem); }
  `,
})
export class SitePreviewComponent {
  readonly site = input.required<LibrarySite>();
  /** The page that is drawn. */
  readonly path = input.required<string>();
  readonly runsScripts = input.required<boolean>();

  private readonly backend = inject(SWAN_BACKEND);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly page = signal<{ html: SafeHtml; runsScripts: boolean } | null>(null);
  protected readonly problem = signal<string | null>(null);
  /** By SHA-256, so the same picture is fetched once. */
  private readonly fetched = new Map<string, string>();
  private readonly wanted = computed(() => ({ site: this.site().id, files: this.site().files, path: this.path(), runsScripts: this.runsScripts() }), {
    equal: (one, other) => one.site === other.site && one.files === other.files && one.path === other.path && one.runsScripts === other.runsScripts,
  });

  constructor() {
    effect(onCleanup => {
      this.wanted();
      const stop = new AbortController(), timer = setTimeout(() => void this.draw(stop.signal), untracked(this.page) ? PAUSE : 0);
      onCleanup(() => { clearTimeout(timer); stop.abort(); });
    });
  }

  private async draw(signal: AbortSignal): Promise<void> {
    const site = this.site(), path = this.path(), runsScripts = this.runsScripts(), blobs = new Map<string, string>();
    let problem: string | null = null;
    for (const { path: name, blob } of picturesOf(site)) {
      const data = this.fetched.get(blob!) ?? await this.fetch(blob!, signal);
      if (signal.aborted) return;
      if (data === null) problem = `${name} could not be read, so it is missing here.`; else blobs.set(name, data);
    }
    // Safe as it is: the frame has no origin and its policy lets nothing in.
    this.page.set({ html: this.sanitizer.bypassSecurityTrustHtml(framed(drawSite(site, path, blobs, runsScripts), runsScripts)), runsScripts });
    this.problem.set(problem);
  }

  private async fetch(sha: string, signal: AbortSignal): Promise<string | null> {
    const answer = await this.backend.bytes(`/api/swan/blobs/${sha}`, signal);
    if ('problem' in answer) return null;
    try {
      const data = await dataAddress(answer);
      this.fetched.set(sha, data);
      return data;
    } catch (error) {
      console.warn('A picture of a site could not be read.', error);
      return null;
    }
  }
}
