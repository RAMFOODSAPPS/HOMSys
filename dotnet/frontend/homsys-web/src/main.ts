import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

// Edge / Chrome fire this once when HOMSys can be installed as an app (manifest.webmanifest), often on the login
// page before the top bar exists: keep it for the top bar's "Install app" button.
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  (window as any).__installPrompt = e;
  window.dispatchEvent(new Event('homsys-installable'));
});

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));
