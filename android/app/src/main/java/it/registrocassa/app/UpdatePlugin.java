package it.registrocassa.app;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/* Aggiornamenti in-app: permesso installazione, download APK, installer.
   L'APK arriva dalla release pubblica apk-latest e si installa sopra
   la versione attuale (stessa chiave di firma): i dati restano. */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    private long downloadId = -1;
    private BroadcastReceiver receiver;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable progressTask;

    @PluginMethod
    public void canInstall(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName()));
            } else {
                intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Impostazioni non apribili");
        }
    }

    private File apkFile() {
        File dir = getContext().getExternalFilesDir(null);
        if (dir == null) dir = getContext().getFilesDir();
        return new File(dir, "Registro-Cassa.apk");
    }

    private void emitState(String state, String message) {
        JSObject data = new JSObject();
        data.put("state", state);
        if (message != null) data.put("message", message);
        notifyListeners("downloadState", data);
    }

    private void launchInstaller() {
        Context ctx = getContext();
        File apk = apkFile();
        if (!apk.exists() || apk.length() == 0) {
            emitState("error", "File scaricato non trovato. Riprova.");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            ctx.startActivity(intent);
            emitState("installing", null);
        } catch (Exception e) {
            emitState("error", "Installer non apribile. Riprova.");
        }
    }

    private void stopWatching() {
        if (progressTask != null) {
            handler.removeCallbacks(progressTask);
            progressTask = null;
        }
        if (receiver != null) {
            try { getContext().unregisterReceiver(receiver); } catch (Exception ignored) {}
            receiver = null;
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final Context ctx = getContext();
        String url = call.getString("url");
        long expectedSize = call.getData().optLong("size", 0L);
        if (url == null || !url.startsWith("https://")) {
            call.reject("URL di download non valido");
            return;
        }
        File apk = apkFile();
        /* Gia' scaricato per intero (es. installer chiuso per sbaglio): riusa. */
        if (expectedSize > 0 && apk.exists() && apk.length() == expectedSize) {
            launchInstaller();
            call.resolve();
            return;
        }
        if (apk.exists() && !apk.delete()) {
            call.reject("Impossibile preparare il download");
            return;
        }
        stopWatching();
        final DownloadManager dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) {
            call.reject("Servizio di download non disponibile");
            return;
        }
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setTitle("Registro Cassa - aggiornamento");
        request.setDescription("Download della nuova versione");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
        request.setDestinationInExternalFilesDir(ctx, null, "Registro-Cassa.apk");
        try {
            downloadId = dm.enqueue(request);
        } catch (Exception e) {
            call.reject("Download non avviabile");
            return;
        }

        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id != downloadId) return;
                stopWatching();
                int status = -1;
                Cursor c = dm.query(new DownloadManager.Query().setFilterById(downloadId));
                if (c != null) {
                    if (c.moveToFirst()) {
                        status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    }
                    c.close();
                }
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    launchInstaller();
                } else {
                    emitState("error", "Download non riuscito. Controlla la connessione e riprova.");
                }
            }
        };
        ContextCompat.registerReceiver(ctx, receiver,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED);

        progressTask = new Runnable() {
            @Override
            public void run() {
                Cursor c = dm.query(new DownloadManager.Query().setFilterById(downloadId));
                if (c != null) {
                    if (c.moveToFirst()) {
                        long done = c.getLong(c.getColumnIndexOrThrow(
                                DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                        long total = c.getLong(c.getColumnIndexOrThrow(
                                DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                        if (total > 0) {
                            JSObject data = new JSObject();
                            data.put("percent", (done * 100.0) / total);
                            notifyListeners("downloadProgress", data);
                        }
                    }
                    c.close();
                }
                handler.postDelayed(this, 500);
            }
        };
        handler.post(progressTask);
        call.resolve();
    }
}
