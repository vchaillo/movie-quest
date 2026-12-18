const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const syncDisplay = () => document.body.classList.toggle('is-standalone', standalone());
syncDisplay();
matchMedia('(display-mode: standalone)').addEventListener('change', syncDisplay);
let installPrompt;
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; });
window.addEventListener('appinstalled', () => { installPrompt = null; syncDisplay(); });
const status = document.createElement('div');
status.className = 'pwa-status';
status.setAttribute('role', 'status');
status.hidden = true;
document.body.append(status);
let waitingWorker;
function connectionStatus() {
  status.hidden = navigator.onLine && !waitingWorker;
  status.replaceChildren();
  if (!navigator.onLine) status.textContent = 'Hors connexion · Reconnecte-toi pour charger les films et synchroniser ta bibliothèque.';
  else if (waitingWorker) {
    status.append('Une mise à jour est disponible. ');
    const button = document.createElement('button');
    button.textContent = 'Actualiser';
    button.onclick = () => { refreshing = true; waitingWorker.postMessage({type: 'SKIP_WAITING'}); };
    status.append(button);
  }
}
window.addEventListener('online', connectionStatus);
window.addEventListener('offline', connectionStatus);
connectionStatus();
const dialog = document.createElement('dialog');
dialog.className = 'pwa-install-dialog';
dialog.innerHTML = '<form method="dialog"><button class="pwa-dialog-close" aria-label="Fermer">×</button><img src="./icons/apple-touch-icon.png" alt="" width="64" height="64"><h2>Movie Quest, à portée de main</h2><p class="pwa-install-copy"></p><button class="gold">C’est compris</button></form>';
document.body.append(dialog);
document.addEventListener('click', async event => {
  if (!event.target.closest('[data-install-app]')) return;
  if (installPrompt && !standalone()) {
    const prompt = installPrompt;
    await prompt.prompt();
    await prompt.userChoice;
    installPrompt = null;
    return;
  }
  dialog.querySelector('.pwa-install-copy').textContent = standalone()
    ? 'Movie Quest est déjà ouvert en tant qu’application.'
    : /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      ? 'Dans Safari, ouvre le menu Partager, puis « Sur l’écran d’accueil » et touche « Ajouter ». Active « Ouvrir comme app web » si cette option est proposée.'
      : 'Ouvre le menu de ton navigateur puis choisis « Installer Movie Quest » ou « Ajouter à l’écran d’accueil ». Sur iPhone, utilise Safari puis Partager → Sur l’écran d’accueil.';
  dialog.showModal();
});
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
let refreshing = false;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (refreshing) location.reload(); });
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
      const offerUpdate = () => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorker = registration.waiting;
          connectionStatus();
        }
      };
      offerUpdate();
      registration.addEventListener('updatefound', () => {
        registration.installing?.addEventListener('statechange', offerUpdate);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) registration.update().catch(() => {});
      });
    } catch (error) { console.warn('PWA registration failed:', error); }
  });
}
