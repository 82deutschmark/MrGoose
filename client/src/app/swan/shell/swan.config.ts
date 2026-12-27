/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Swan Singer layout is started with: the HTTP client with the backend's token, and the tokens. There is no
 *          router; the Desk says which screen shows.
 * SRP/DRY check: Pass - reuses backendAuth. app.config.ts belongs to the standard layout and is not changed.
 */
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { backendAuth } from '../../backend-auth';
import { SWAN_PROVIDERS } from './swan.providers';

export const swanConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideHttpClient(withInterceptors([backendAuth])), ...SWAN_PROVIDERS],
};
