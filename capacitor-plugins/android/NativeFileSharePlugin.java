package com.mohammedalkhafaji.workshop;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.List;

@CapacitorPlugin(name = "NativeFileShare")
public class NativeFileSharePlugin extends Plugin {
    private static final String EXPORT_FOLDER = "Kahrabji";
    private static final String SHARE_CACHE_DIR = "shared_exports";

    private static final List<String> WHATSAPP_PACKAGES = Arrays.asList(
        "com.whatsapp",
        "com.whatsapp.w4b"
    );

    private static final List<String> TELEGRAM_PACKAGES = Arrays.asList(
        "org.telegram.messenger",
        "org.telegram.messenger.web",
        "org.thunderdog.challegram"
    );

    private String sanitizeFileName(String raw, String fallbackExt) {
        String name = raw == null ? "" : raw.trim();
        name = name.replaceAll("[\\\\/:*?\"<>|]+", "_");
        if (name.isEmpty()) {
            name = "file_" + System.currentTimeMillis() + fallbackExt;
        }
        return name;
    }

    private String guessExtension(String mimeType) {
        if (mimeType == null) return ".pdf";
        if (mimeType.contains("pdf")) return ".pdf";
        if (mimeType.contains("png")) return ".png";
        if (mimeType.contains("jpeg") || mimeType.contains("jpg")) return ".jpg";
        if (mimeType.contains("webp")) return ".webp";
        if (mimeType.contains("csv")) return ".csv";
        return "";
    }

    private boolean isPackageInstalled(Context ctx, String pkg) {
        try {
            ctx.getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException ignored) {
            return false;
        } catch (Exception ignored) {
            return false;
        }
    }

    private String findInstalledPackage(Context ctx, List<String> candidates) {
        for (String pkg : candidates) {
            if (isPackageInstalled(ctx, pkg)) {
                return pkg;
            }
        }
        return null;
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String base64 = call.getString("base64");
        String mimeType = call.getString("mimeType", "application/pdf");
        String fileName = sanitizeFileName(call.getString("fileName"), guessExtension(mimeType));

        if (base64 == null || base64.isEmpty()) {
            call.reject("Missing file data");
            return;
        }

        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Context ctx = getContext();
            if (ctx == null) {
                call.reject("Context unavailable");
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = ctx.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + EXPORT_FOLDER);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    throw new IllegalStateException("MediaStore insert returned null");
                }
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) {
                        throw new IllegalStateException("Could not open output stream");
                    }
                    out.write(bytes);
                    out.flush();
                }
                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, doneValues, null, null);

                JSObject res = new JSObject();
                res.put("saved", true);
                res.put("uri", uri.toString());
                res.put("location", "Downloads/" + EXPORT_FOLDER + "/" + fileName);
                call.resolve(res);
                return;
            }

            File downloadsRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            File targetDir = new File(downloadsRoot, EXPORT_FOLDER);
            if (!targetDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                targetDir.mkdirs();
            }
            File outFile = new File(targetDir, fileName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }

            JSObject res = new JSObject();
            res.put("saved", true);
            res.put("uri", Uri.fromFile(outFile).toString());
            res.put("location", "Downloads/" + EXPORT_FOLDER + "/" + fileName);
            call.resolve(res);
        } catch (Exception ex) {
            call.reject("Save failed: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String base64 = call.getString("base64");
        String mimeType = call.getString("mimeType", "application/pdf");
        String fileName = sanitizeFileName(call.getString("fileName"), guessExtension(mimeType));
        String title = call.getString("title", "مشاركة الملف");
        String text = call.getString("text", "");
        String target = call.getString("target", "system");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Missing file data");
            return;
        }

        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Context ctx = getContext();
            if (ctx == null) {
                call.reject("Context unavailable");
                return;
            }

            File shareDir = new File(ctx.getCacheDir(), SHARE_CACHE_DIR);
            if (!shareDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                shareDir.mkdirs();
            }

            File outFile = new File(shareDir, fileName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }

            Uri contentUri = FileProvider.getUriForFile(
                ctx,
                ctx.getPackageName() + ".fileprovider",
                outFile
            );

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType);
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            if (title != null && !title.isEmpty()) {
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
            }
            if (text != null && !text.isEmpty()) {
                shareIntent.putExtra(Intent.EXTRA_TEXT, text);
            }
            shareIntent.setClipData(ClipData.newRawUri(fileName, contentUri));
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            String targetPkg = null;
            if ("whatsapp".equals(target)) {
                targetPkg = findInstalledPackage(ctx, WHATSAPP_PACKAGES);
            } else if ("telegram".equals(target)) {
                targetPkg = findInstalledPackage(ctx, TELEGRAM_PACKAGES);
            }

            boolean usedTarget = false;
            if (targetPkg != null) {
                shareIntent.setPackage(targetPkg);
                shareIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    if (getActivity() != null) {
                        getActivity().startActivity(shareIntent);
                    } else {
                        ctx.startActivity(shareIntent);
                    }
                    usedTarget = true;
                } catch (ActivityNotFoundException ignored) {
                    shareIntent.setPackage(null);
                }
            }

            if (!usedTarget) {
                Intent chooser = Intent.createChooser(shareIntent, title != null && !title.isEmpty() ? title : "مشاركة الملف");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                if (getActivity() != null) {
                    getActivity().startActivity(chooser);
                } else {
                    ctx.startActivity(chooser);
                }
            }

            JSObject res = new JSObject();
            res.put("shared", true);
            res.put("targetUsed", usedTarget ? targetPkg : "chooser");
            call.resolve(res);
        } catch (Exception ex) {
            call.reject("Share failed: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void openExternalShareApp(PluginCall call) {
        String target = call.getString("target", "whatsapp");
        String text = call.getString("text", "");
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("text/plain");
            intent.putExtra(Intent.EXTRA_TEXT, text);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            String pkg = null;
            if ("whatsapp".equals(target)) {
                pkg = findInstalledPackage(ctx, WHATSAPP_PACKAGES);
            } else if ("telegram".equals(target)) {
                pkg = findInstalledPackage(ctx, TELEGRAM_PACKAGES);
            }

            if (pkg != null) {
                intent.setPackage(pkg);
                if (getActivity() != null) {
                    getActivity().startActivity(intent);
                } else {
                    ctx.startActivity(intent);
                }
            } else if ("telegram".equals(target)) {
                Intent tg = new Intent(Intent.ACTION_VIEW, Uri.parse("tg://msg?text=" + Uri.encode(text)));
                tg.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    if (getActivity() != null) {
                        getActivity().startActivity(tg);
                    } else {
                        ctx.startActivity(tg);
                    }
                } catch (ActivityNotFoundException ignored) {
                    Intent chooser = Intent.createChooser(intent, "مشاركة النص");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(chooser);
                }
            } else {
                Intent chooser = Intent.createChooser(intent, "مشاركة النص");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(chooser);
            }

            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception ex) {
            call.reject("Open app failed: " + ex.getMessage(), ex);
        }
    }
}
