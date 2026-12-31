// Ponte tra l'app e Android: salvataggio file, condivisione, tasto indietro.
// Se la pagina gira in un normale browser, non fa nulla.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';

if (Capacitor.isNativePlatform()) {
  const N = { onBack: null, onResume: null };
  const msg = (e) => String((e && (e.message || e.errorMessage)) || e || '');
  const isCancel = (e) => /cancel/i.test(msg(e));

  // Scarica un backup: scrive il file in una cartella temporanea e apre il menu
  // di condivisione di Android (Drive, File, WhatsApp, email...).
  N.downloads = {
    async save({ filename, data, base64 }) {
      let uri;
      try {
        // base64: file binario (PDF) già codificato; altrimenti testo UTF-8
        const opts = { path: 'export/' + filename, data: String(data), directory: Directory.Cache, recursive: true };
        if (!base64) opts.encoding = Encoding.UTF8;
        const r = await Filesystem.writeFile(opts);
        uri = r.uri;
      } catch (e) {
        throw { code: 'unavailable', message: msg(e) };
      }
      try {
        await Share.share({ title: filename, dialogTitle: 'Salva il backup', files: [uri] });
        return { status: 'saved' };
      } catch (e) {
        if (isCancel(e)) throw { code: 'declined', message: 'annullato' };
        throw { code: 'unavailable', message: msg(e) };
      }
    },
  };

  // Scrive un file in Documenti (visibile dall'app File). Può non essere permesso
  // su alcuni Android: in quel caso lancia un errore e l'app lo mostra.
  N.writeDocs = async (path, data) => {
    const opts = { path, data: String(data), directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true };
    try {
      const r = await Filesystem.writeFile(opts);
      return r.uri;
    } catch (e) {
      try {
        const p = await Filesystem.requestPermissions();
        if (p && p.publicStorage === 'granted') {
          const r = await Filesystem.writeFile(opts);
          return r.uri;
        }
      } catch (_) { /* il permesso non è disponibile */ }
      throw e;
    }
  };

  // Backup nella memoria interna dell'app (cartella privata, visibile solo all'app).
  const BK = 'backups';
  N.backups = {
    async list() {
      try {
        const r = await Filesystem.readdir({ path: BK, directory: Directory.Data });
        return (r.files || []).map((f) => (typeof f === 'string' ? f : f.name)).filter((n) => /\.json$/.test(n));
      } catch (e) { return []; }
    },
    async write(name, data) {
      await Filesystem.writeFile({ path: BK + '/' + name, data: String(data), directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
    },
    async read(name) {
      const r = await Filesystem.readFile({ path: BK + '/' + name, directory: Directory.Data, encoding: Encoding.UTF8 });
      return typeof r.data === 'string' ? r.data : await r.data.text();
    },
    async remove(name) {
      await Filesystem.deleteFile({ path: BK + '/' + name, directory: Directory.Data });
    },
  };

  // Promemoria backup: una notifica locale (nessun server). Si programma a una data,
  // poi si ripete ogni settimana finché non fai un backup (l'app la riprogramma).
  N.haptic = () => { Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); };

  const REM_ID = 4101;
  N.remind = {
    async allowed(ask) {
      try {
        let p = await LocalNotifications.checkPermissions();
        if (p.display === 'granted') return true;
        if (!ask) return false;
        p = await LocalNotifications.requestPermissions();
        return p.display === 'granted';
      } catch (e) { return false; }
    },
    async cancel() {
      try { await LocalNotifications.cancel({ notifications: [{ id: REM_ID }] }); } catch (e) { /* ignora */ }
    },
    async schedule(atMs) {
      await N.remind.cancel();
      await LocalNotifications.schedule({
        notifications: [{
          id: REM_ID,
          title: 'Backup di Registro Cassa',
          body: 'È passato un mese: apri l’app e salva una copia dei tuoi dati.',
          schedule: { at: new Date(atMs), repeats: true, every: 'week' },
          smallIcon: 'ic_stat_rc',
        }],
      });
    },
  };

  // Widget: arriva come link registrocassa://add?t=e (entrata) o ?t=u (spesa), con app già aperta o avvio a freddo.
  let lastQA = 0;
  const quickAdd = (t) => {
    const now = Date.now();
    if (now - lastQA < 1500) return;
    lastQA = now;
    if (N.onQuickAdd) N.onQuickAdd(t); else N.pendingAdd = t;
  };
  const isAdd = (u) => /^registrocassa:\/\/add/i.test(String(u || ''));
  const typeOf = (u) => (/[?&]t=e\b/i.test(String(u || '')) ? 'e' : 'u');
  N.setQuickAdd = (fn) => { N.onQuickAdd = fn; if (N.pendingAdd) { const t = N.pendingAdd; N.pendingAdd = false; fn(t); } };
  App.addListener('appUrlOpen', (e) => { if (e && isAdd(e.url)) quickAdd(typeOf(e.url)); });
  App.getLaunchUrl().then((r) => { if (r && isAdd(r.url)) quickAdd(typeOf(r.url)); }).catch(() => {});

  App.addListener('backButton', () => {
    let handled = false;
    try { handled = !!(N.onBack && N.onBack()); } catch (e) { handled = false; }
    if (!handled) App.minimizeApp();
  });
  App.addListener('appStateChange', (s) => {
    if (s && s.isActive && N.onResume) { try { N.onResume(); } catch (e) { /* ignora */ } }
  });


  // Aggiornamenti in app: plugin nativo "Update" (download APK + installer).
  try {
    const Update = registerPlugin('Update');
    let updCb = null;
    Update.addListener('downloadProgress', (ev) => { if (updCb) updCb({ percent: ev && ev.percent }); });
    Update.addListener('downloadState', (ev) => { if (updCb) updCb(ev || {}); });
    N.update = {
      canInstall: () => Update.canInstall(),
      openInstallSettings: () => Update.openInstallSettings(),
      downloadAndInstall: (o) => Update.downloadAndInstall(o),
      onEvent: (fn) => { updCb = fn; },
    };
  } catch (e) { /* plugin assente: l'app ricade sul browser */ }

  // Privacy: impronta e schermata oscurata (FLAG_SECURE).
  try {
    const Privacy = registerPlugin('Privacy');
    N.privacy = {
      authenticate: (o) => Privacy.authenticate(o || {}),
      setSecure: (o) => Privacy.setSecure(o || {}),
    };
  } catch (e) { /* il PIN resta disponibile */ }

  // Widget Home: saldo e spese del mese nelle SharedPreferences lette dal widget.
  try {
    const WidgetBridge = registerPlugin('WidgetBridge');
    N.widget = { setData: (o) => WidgetBridge.setData(o || {}) };
  } catch (e) { /* widget non aggiornato, nessun blocco */ }

  // Versione installata (per il controllo aggiornamenti).
  N.appInfo = async () => {
    const info = await App.getInfo();
    return { version: info && info.version, build: info && info.build };
  };

  window.RCNative = N;
}
