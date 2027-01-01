package it.registrocassa.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/* Copia automatica di backup in una cartella scelta dall'utente con il
   selettore di sistema (Storage Access Framework). Android non permette
   piu' la scrittura diretta in Documenti pubblici (EACCES con lo scoped
   storage): qui l'utente sceglie la cartella una volta sola, il permesso
   resta salvato (takePersistableUriPermission) e l'app scrive i file li'
   dentro tramite ContentResolver/DocumentsContract, senza permessi
   aggiuntivi nel manifest. */
@CapacitorPlugin(name = "BackupFolder")
public class BackupFolderPlugin extends Plugin {

    private static final String PREFS = "rc_backup_folder";
    private static final String KEY_URI = "treeUri";
    private static final String KEY_NAME = "treeName";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private Uri savedTree() {
        String s = prefs().getString(KEY_URI, null);
        if (s == null || s.isEmpty()) return null;
        Uri uri = Uri.parse(s);
        // Il permesso deve risultare ancora concesso in scrittura.
        for (UriPermission p : getContext().getContentResolver().getPersistedUriPermissions()) {
            if (p.getUri().equals(uri) && p.isWritePermission()) return uri;
        }
        return null;
    }

    private String displayName(Uri treeUri) {
        try {
            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(
                    treeUri, DocumentsContract.getTreeDocumentId(treeUri));
            try (Cursor c = getContext().getContentResolver().query(
                    docUri, new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                    null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String n = c.getString(0);
                    if (n != null && !n.isEmpty()) return n;
                }
            }
        } catch (Exception ignored) { /* si ricade sul nome salvato */ }
        String saved = prefs().getString(KEY_NAME, "");
        return saved == null ? "" : saved;
    }

    @PluginMethod
    public void status(PluginCall call) {
        Uri tree = savedTree();
        JSObject ret = new JSObject();
        ret.put("chosen", tree != null);
        ret.put("name", tree != null ? displayName(tree) : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call, intent, "pickFolderResult");
    }

    @ActivityCallback
    private void pickFolderResult(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("chosen", savedTree() != null);
            ret.put("cancelled", true);
            ret.put("name", savedTree() != null ? displayName(savedTree()) : "");
            call.resolve(ret);
            return;
        }
        Uri tree = data.getData();
        int flags = data.getFlags()
                & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try {
            getContext().getContentResolver().takePersistableUriPermission(tree, flags);
        } catch (SecurityException e) {
            call.reject("Permesso sulla cartella non concesso", "NO_PERMISSION");
            return;
        }
        prefs().edit().putString(KEY_URI, tree.toString()).apply();
        String name = displayName(tree);
        prefs().edit().putString(KEY_NAME, name).apply();
        JSObject ret = new JSObject();
        ret.put("chosen", true);
        ret.put("cancelled", false);
        ret.put("name", name);
        call.resolve(ret);
    }

    /* Scrive (o sovrascrive) un file di testo nella cartella scelta. */
    @PluginMethod
    public void writeFile(PluginCall call) {
        String name = call.getString("name", "");
        String data = call.getString("data", "");
        String mime = call.getString("mime", "application/json");
        if (name == null || name.isEmpty() || name.contains("/")) {
            call.reject("Nome file non valido", "BAD_NAME");
            return;
        }
        Uri tree = savedTree();
        if (tree == null) {
            call.reject("Nessuna cartella di backup scelta", "NO_FOLDER");
            return;
        }
        new Thread(() -> {
            try {
                ContentResolver cr = getContext().getContentResolver();
                String treeId = DocumentsContract.getTreeDocumentId(tree);
                Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, treeId);
                Uri fileUri = null;
                try (Cursor c = cr.query(childrenUri, new String[]{
                        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
                    if (c != null) {
                        while (c.moveToNext()) {
                            if (name.equals(c.getString(1))) {
                                fileUri = DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0));
                                break;
                            }
                        }
                    }
                }
                if (fileUri == null) {
                    Uri parentUri = DocumentsContract.buildDocumentUriUsingTree(tree, treeId);
                    fileUri = DocumentsContract.createDocument(cr, parentUri, mime, name);
                    if (fileUri == null) throw new IllegalStateException("createDocument null");
                }
                try (OutputStream out = cr.openOutputStream(fileUri, "wt")) {
                    if (out == null) throw new IllegalStateException("openOutputStream null");
                    out.write((data == null ? "" : data).getBytes(StandardCharsets.UTF_8));
                    out.flush();
                }
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("name", name);
                call.resolve(ret);
            } catch (SecurityException e) {
                call.reject("Permesso sulla cartella scaduto", "NO_PERMISSION");
            } catch (Exception e) {
                call.reject("Salvataggio nella cartella non riuscito", "WRITE_FAILED");
            }
        }).start();
    }
}
