package com.mohammedalkhafaji.workshop;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "InAppUpdater")
public class InAppUpdaterPlugin extends Plugin {
    private static final int MAX_REDIRECTS = 8;
    private static final int BUFFER_SIZE = 16 * 1024;
    private static final String UPDATES_DIR_NAME = "apk_updates";
    private static final int INSTALL_REQUEST_CODE = 7421;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean cancelled = false;
    private volatile String pendingApkPath = null;
    private volatile boolean receiverRegistered = false;
    private String installStatusAction = null;

    private final BroadcastReceiver installStatusReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);

            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirmIntent = getParcelableIntent(intent, Intent.EXTRA_INTENT);
                if (confirmIntent != null) {
                    confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        if (getActivity() != null) {
                            getActivity().startActivity(confirmIntent);
                        } else {
                            context.startActivity(confirmIntent);
                        }
                        emitProgress("installing", 100, 0L, 0L, null);
                    } catch (Exception ex) {
                        emitProgress("error", 0, 0L, 0L, ex.getMessage());
                    }
                }
            } else if (status == PackageInstaller.STATUS_SUCCESS) {
                emitProgress("installed", 100, 0L, 0L, null);
            } else if (status == PackageInstaller.STATUS_FAILURE_CONFLICT) {
                emitProgress("signature_mismatch", 100, 0L, 0L, msg);
            } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
                emitProgress("cancelled", 0, 0L, 0L, msg);
            } else {
                emitProgress("error", 0, 0L, 0L, msg != null ? msg : ("Install status " + status));
            }
        }
    };

    @Override
    public void load() {
        super.load();
        ensureReceiverRegistered();
    }

    private synchronized void ensureReceiverRegistered() {
        if (receiverRegistered || getContext() == null) return;
        Context ctx = getContext();
        installStatusAction = ctx.getPackageName() + ".IN_APP_UPDATE_STATUS";
        IntentFilter filter = new IntentFilter(installStatusAction);
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                ctx.registerReceiver(installStatusReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                ctx.registerReceiver(installStatusReceiver, filter);
            }
            receiverRegistered = true;
        } catch (Exception ignored) {
            receiverRegistered = false;
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject result = new JSObject();
        result.put("allowed", hasInstallPermission(getContext()));
        result.put("hasPendingApk", hasValidPendingApk());
        call.resolve(result);
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled = true;
        JSObject result = new JSObject();
        result.put("cancelled", true);
        call.resolve(result);
    }

    @PluginMethod
    public void installPending(PluginCall call) {
        File apkFile = resolvePendingApkFile();
        if (apkFile == null) {
            call.reject("No downloaded update APK found");
            return;
        }
        launchInstallerOrPermission(apkFile, call);
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String initialUrl = call.getString("url", "");
        if (initialUrl == null || !initialUrl.startsWith("https://")) {
            call.reject("Invalid HTTPS update URL");
            return;
        }

        String safeFileName = sanitizeApkFileName(call.getString("fileName", "kahrabji-update.apk"));
        cancelled = false;

        executor.execute(() -> {
            HttpURLConnection conn = null;
            InputStream input = null;
            FileOutputStream output = null;
            File partFile = null;

            try {
                Context context = getContext();
                File updatesDir = new File(context.getCacheDir(), UPDATES_DIR_NAME);
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    call.reject("Failed to create cache directory for update");
                    return;
                }

                // Clean previous update APKs to keep cache small
                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        if (f.isFile()) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }

                File targetFile = new File(updatesDir, safeFileName);
                partFile = new File(updatesDir, safeFileName + ".part");

                emitProgress("downloading", 0, 0L, 0L, null);

                conn = openConnectionFollowingRedirects(initialUrl);
                int statusCode = conn.getResponseCode();
                if (statusCode != HttpURLConnection.HTTP_OK) {
                    call.reject("HTTP error " + statusCode);
                    return;
                }

                long totalBytes = parseContentLength(conn.getHeaderField("Content-Length"));
                input = new BufferedInputStream(conn.getInputStream(), BUFFER_SIZE);
                output = new FileOutputStream(partFile);

                byte[] buffer = new byte[BUFFER_SIZE];
                long downloadedBytes = 0L;
                long lastEmitTime = 0L;
                int bytesRead;

                while ((bytesRead = input.read(buffer)) != -1) {
                    if (cancelled) {
                        closeQuietly(output);
                        output = null;
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                        JSObject cancelledRes = new JSObject();
                        cancelledRes.put("status", "cancelled");
                        emitProgress("cancelled", 0, downloadedBytes, totalBytes, null);
                        call.resolve(cancelledRes);
                        return;
                    }

                    output.write(buffer, 0, bytesRead);
                    downloadedBytes += bytesRead;

                    long now = System.currentTimeMillis();
                    if (now - lastEmitTime >= 120L) {
                        lastEmitTime = now;
                        int percent = totalBytes > 0
                            ? (int) Math.min(99L, (downloadedBytes * 100L) / totalBytes)
                            : 0;
                        emitProgress("downloading", percent, downloadedBytes, totalBytes, null);
                    }
                }

                output.flush();
                closeQuietly(output);
                output = null;

                if (totalBytes > 0 && downloadedBytes != totalBytes) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("Incomplete download");
                    return;
                }

                if (downloadedBytes < 10 * 1024) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("Downloaded file is too small to be a valid APK");
                    return;
                }

                if (targetFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                }
                if (!partFile.renameTo(targetFile)) {
                    call.reject("Failed to finalize update file");
                    return;
                }

                pendingApkPath = targetFile.getAbsolutePath();
                emitProgress("downloading", 100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes, null);

                launchInstallerOrPermission(targetFile, call);
            } catch (Exception ex) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                emitProgress("error", 0, 0L, 0L, ex.getMessage());
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Download failed", ex);
            } finally {
                closeQuietly(output);
                closeQuietly(input);
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    private void launchInstallerOrPermission(File apkFile, PluginCall call) {
        Context context = getContext();
        pendingApkPath = apkFile.getAbsolutePath();

        // Check signing certificate BEFORE launching Android's installer so user gets an immediate clear explanation
        if (hasSignatureMismatch(context, apkFile)) {
            emitProgress("signature_mismatch", 100, apkFile.length(), apkFile.length(), null);
            JSObject mismatchRes = new JSObject();
            mismatchRes.put("status", "signature_mismatch");
            mismatchRes.put("filePath", apkFile.getAbsolutePath());
            call.resolve(mismatchRes);
            return;
        }

        if (!hasInstallPermission(context)) {
            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    try {
                        Intent permIntent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + context.getPackageName())
                        );
                        permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(permIntent);
                    } catch (Exception ignored) {
                        // User can still enable it manually from Android settings
                    }
                });
            }
            emitProgress("permission_needed", 100, apkFile.length(), apkFile.length(), null);
            JSObject result = new JSObject();
            result.put("status", "permission_needed");
            result.put("filePath", apkFile.getAbsolutePath());
            call.resolve(result);
            return;
        }

        if (getActivity() == null) {
            call.reject("Activity unavailable");
            return;
        }

        // Prefer modern PackageInstaller Session API (in-app update session + real status callbacks)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && installViaPackageInstaller(context, apkFile, call)) {
            return;
        }

        // Fallback to FileProvider ACTION_VIEW on legacy / unusual ROMs
        launchLegacyFileProviderInstaller(context, apkFile, call);
    }

    private boolean installViaPackageInstaller(Context context, File apkFile, PluginCall call) {
        ensureReceiverRegistered();
        PackageInstaller.Session session = null;
        InputStream in = null;
        OutputStream out = null;
        try {
            PackageInstaller packageInstaller = context.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                PackageInstaller.SessionParams.MODE_FULL_INSTALL
            );
            params.setAppPackageName(context.getPackageName());
            params.setSize(apkFile.length());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            }

            int sessionId = packageInstaller.createSession(params);
            session = packageInstaller.openSession(sessionId);

            in = new FileInputStream(apkFile);
            out = session.openWrite("kahrabji_update.apk", 0, apkFile.length());
            byte[] buf = new byte[BUFFER_SIZE];
            int len;
            while ((len = in.read(buf)) != -1) {
                out.write(buf, 0, len);
            }
            session.fsync(out);
            closeQuietly(out);
            out = null;
            closeQuietly(in);
            in = null;

            Intent statusIntent = new Intent(installStatusAction != null ? installStatusAction : (context.getPackageName() + ".IN_APP_UPDATE_STATUS"));
            statusIntent.setPackage(context.getPackageName());
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                piFlags |= PendingIntent.FLAG_MUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                context,
                INSTALL_REQUEST_CODE,
                statusIntent,
                piFlags
            );

            session.commit(pendingIntent.getIntentSender());
            session.close();
            session = null;

            emitProgress("installing", 100, apkFile.length(), apkFile.length(), null);
            JSObject result = new JSObject();
            result.put("status", "installing");
            result.put("filePath", apkFile.getAbsolutePath());
            call.resolve(result);
            return true;
        } catch (Exception ignored) {
            closeQuietly(out);
            closeQuietly(in);
            if (session != null) {
                try {
                    session.abandon();
                } catch (Exception ignored2) {
                    // ignore
                }
            }
            return false;
        }
    }

    private void launchLegacyFileProviderInstaller(Context context, File apkFile, PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(installIntent);

                emitProgress("installing", 100, apkFile.length(), apkFile.length(), null);
                JSObject result = new JSObject();
                result.put("status", "installing");
                result.put("filePath", apkFile.getAbsolutePath());
                call.resolve(result);
            } catch (Exception ex) {
                emitProgress("error", 0, 0L, 0L, ex.getMessage());
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Failed to launch installer", ex);
            }
        });
    }

    @SuppressWarnings("deprecation")
    private boolean hasSignatureMismatch(Context context, File apkFile) {
        try {
            PackageManager pm = context.getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo installedInfo = pm.getPackageInfo(context.getPackageName(), flags);
            PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
            if (installedInfo == null || archiveInfo == null) return false;

            Set<String> installedSigs = extractSignatureSet(installedInfo);
            Set<String> archiveSigs = extractSignatureSet(archiveInfo);
            if (installedSigs.isEmpty() || archiveSigs.isEmpty()) return false;

            for (String s : archiveSigs) {
                if (installedSigs.contains(s)) return false;
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private static Set<String> extractSignatureSet(PackageInfo info) {
        Set<String> out = new HashSet<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
            Signature[] sigs = info.signingInfo.hasMultipleSigners()
                ? info.signingInfo.getApkContentsSigners()
                : info.signingInfo.getSigningCertificateHistory();
            if (sigs != null) {
                for (Signature sig : sigs) {
                    if (sig != null) out.add(Arrays.toString(sig.toByteArray()));
                }
            }
        } else if (info.signatures != null) {
            for (Signature sig : info.signatures) {
                if (sig != null) out.add(Arrays.toString(sig.toByteArray()));
            }
        }
        return out;
    }

    @SuppressWarnings("deprecation")
    private static Intent getParcelableIntent(Intent src, String key) {
        if (Build.VERSION.SDK_INT >= 33) {
            return src.getParcelableExtra(key, Intent.class);
        }
        return src.getParcelableExtra(key);
    }

    private HttpURLConnection openConnectionFollowingRedirects(String initialUrl) throws Exception {
        String currentUrl = initialUrl;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            if (!currentUrl.startsWith("https://")) {
                throw new SecurityException("Only HTTPS update downloads are allowed");
            }
            URL url = new URL(currentUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");
            conn.setRequestProperty("User-Agent", "KahrabjiInAppUpdater/2.0");
            conn.connect();

            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new IllegalStateException("Redirect without Location header");
                }
                currentUrl = new URL(url, location).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("Too many redirects while downloading update");
    }

    private boolean hasInstallPermission(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return context.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private File resolvePendingApkFile() {
        if (pendingApkPath != null) {
            File f = new File(pendingApkPath);
            if (f.exists() && f.length() > 10 * 1024) {
                return f;
            }
        }
        File dir = new File(getContext().getCacheDir(), UPDATES_DIR_NAME);
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isFile() && f.getName().toLowerCase().endsWith(".apk") && f.length() > 10 * 1024) {
                    pendingApkPath = f.getAbsolutePath();
                    return f;
                }
            }
        }
        return null;
    }

    private boolean hasValidPendingApk() {
        return resolvePendingApkFile() != null;
    }

    private void emitProgress(String phase, int percent, long downloadedBytes, long totalBytes, String message) {
        JSObject data = new JSObject();
        data.put("phase", phase);
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        if (message != null && !message.isEmpty()) {
            data.put("message", message);
        }
        notifyListeners("downloadProgress", data);
    }

    private static String sanitizeApkFileName(String raw) {
        String name = raw == null ? "" : raw.trim();
        name = name.replace('\\', '/');
        int slash = name.lastIndexOf('/');
        if (slash >= 0) {
            name = name.substring(slash + 1);
        }
        name = name.replaceAll("[^a-zA-Z0-9._-]", "");
        if (name.isEmpty()) {
            return "kahrabji-update.apk";
        }
        if (!name.toLowerCase().endsWith(".apk")) {
            name += ".apk";
        }
        return name;
    }

    private static long parseContentLength(String header) {
        if (header == null || header.trim().isEmpty()) {
            return 0L;
        }
        try {
            long val = Long.parseLong(header.trim());
            return Math.max(0L, val);
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static void closeQuietly(java.io.Closeable c) {
        if (c != null) {
            try {
                c.close();
            } catch (Exception ignored) {
                // ignore
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancelled = true;
        if (receiverRegistered && getContext() != null) {
            try {
                getContext().unregisterReceiver(installStatusReceiver);
            } catch (Exception ignored) {
                // ignore
            }
            receiverRegistered = false;
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
