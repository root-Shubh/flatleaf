package com.rootshubh.flatleaf;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Keeps finished PDFs in Downloads/Flatleaf through MediaStore, which needs no storage permission.
 * The app sees only the files it created itself.
 */
@CapacitorPlugin(name = "Documents")
public class DocumentsPlugin extends Plugin {

    private static final String FOLDER = Environment.DIRECTORY_DOWNLOADS + "/Flatleaf/";
    private static final String PDF = "application/pdf";
    private static final String[] COLUMNS = {
        MediaStore.Downloads._ID,
        MediaStore.Downloads.DISPLAY_NAME,
        MediaStore.Downloads.SIZE,
        MediaStore.Downloads.DATE_MODIFIED
    };

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String path = call.getString("path");
        String name = call.getString("name");
        if (path == null || name == null) {
            call.reject("A file and a name are required.");
            return;
        }
        File source = new File(Uri.parse(path).getPath());
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, PDF);
        values.put(MediaStore.Downloads.RELATIVE_PATH, FOLDER);
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri target = resolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (target == null) {
            call.reject("The PDF could not be created on this device.");
            return;
        }
        try (InputStream in = new FileInputStream(source);
                OutputStream out = resolver().openOutputStream(target)) {
            if (out == null) throw new IOException("No output stream");
            byte[] buffer = new byte[65536];
            for (int read = in.read(buffer); read > 0; read = in.read(buffer)) {
                out.write(buffer, 0, read);
            }
        } catch (IOException error) {
            resolver().delete(target, null, null);
            call.reject("The PDF could not be saved. Check the free space on the device.", error);
            return;
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.Downloads.IS_PENDING, 0);
        resolver().update(target, done, null, null);
        // Android renames duplicates, so read the final name back.
        try (Cursor cursor = resolver().query(target, COLUMNS, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                call.resolve(describe(cursor, target));
                return;
            }
        }
        call.reject("The PDF was saved but could not be read back.");
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSArray files = new JSArray();
        try (Cursor cursor = resolver().query(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                COLUMNS,
                MediaStore.Downloads.RELATIVE_PATH + "=?",
                new String[] {FOLDER},
                MediaStore.Downloads.DATE_MODIFIED + " DESC")) {
            while (cursor != null && cursor.moveToNext()) {
                Uri uri = ContentUris.withAppendedId(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getLong(0));
                files.put(describe(cursor, uri));
            }
        }
        JSObject result = new JSObject();
        result.put("files", files);
        call.resolve(result);
    }

    private JSObject describe(Cursor cursor, Uri uri) {
        JSObject file = new JSObject();
        file.put("uri", uri.toString());
        file.put("name", cursor.getString(1));
        file.put("size", cursor.getLong(2));
        file.put("modified", cursor.getLong(3) * 1000);
        return file;
    }

    /** Copies a saved PDF into the cache, where the app's own page can load it. */
    @PluginMethod
    public void read(PluginCall call) {
        Uri source = Uri.parse(call.getString("uri", ""));
        File copy = new File(getContext().getCacheDir(), "open.pdf");
        try (InputStream in = resolver().openInputStream(source);
                OutputStream out = new FileOutputStream(copy)) {
            if (in == null) throw new IOException("No input stream");
            byte[] buffer = new byte[65536];
            for (int count = in.read(buffer); count > 0; count = in.read(buffer)) {
                out.write(buffer, 0, count);
            }
        } catch (IOException | RuntimeException error) {
            call.reject("The file could not be read.");
            return;
        }
        JSObject result = new JSObject();
        result.put("path", Uri.fromFile(copy).toString());
        call.resolve(result);
    }

    @PluginMethod
    public void open(PluginCall call) {
        Uri uri = Uri.parse(call.getString("uri", ""));
        Intent view = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, PDF)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        start(call, view, "No app on this device can open PDF files.");
    }

    /** Shares a copy that carries the real file name, which a MediaStore address does not show. */
    @PluginMethod
    public void share(PluginCall call) {
        Uri source = Uri.parse(call.getString("uri", ""));
        String name = new File(call.getString("name", "Scan.pdf")).getName();
        File folder = new File(getContext().getCacheDir(), "share");
        File copy = new File(folder, name);
        // Only the file being shared is kept.
        File[] old = folder.listFiles();
        if (old != null) {
            for (File stale : old) stale.delete();
        }
        folder.mkdirs();
        try (InputStream in = resolver().openInputStream(source);
                OutputStream out = new FileOutputStream(copy)) {
            if (in == null) throw new IOException("No input stream");
            byte[] buffer = new byte[65536];
            for (int read = in.read(buffer); read > 0; read = in.read(buffer)) {
                out.write(buffer, 0, read);
            }
        } catch (IOException | RuntimeException error) {
            call.reject("The file could not be read.");
            return;
        }
        Uri uri = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", copy);
        Intent send = new Intent(Intent.ACTION_SEND)
                .setType(PDF)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(ClipData.newRawUri(name, uri));
        start(call, Intent.createChooser(send, null), "No app on this device can share the file.");
    }

    private void start(PluginCall call, Intent intent, String failure) {
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject(failure, error);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        try {
            resolver().delete(Uri.parse(call.getString("uri", "")), null, null);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("The file could not be deleted.", error);
        }
    }
}
