package com.mohammedalkhafaji.workshop;

import android.content.Context;
import android.content.Intent;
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
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "InAppUpdater")
public class InAppUpdaterPlugin extends Plugin {
    private static final int MAX_REDIRECTS = 8;
    private static final int BUFFER_SIZE = 16 * 1024;
    private static final String UPDATES_DIR_NAME = "apk_updates";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean cancelled = false;
    private volatile String pendingApkPath = null;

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

                emitProgress("downloading", 0, 0L, 0L);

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
                        emitProgress("cancelled", 0, downloadedBytes, totalBytes);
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
                        emitProgress("downloading", percent, downloadedBytes, totalBytes);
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
                emitProgress("downloading", 100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);

                launchInstallerOrPermission(targetFile, call);
            } catch (Exception ex) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                emitProgress("error", 0, 0L, 0L);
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
            emitProgress("permission_needed", 100, apkFile.length(), apkFile.length());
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

                emitProgress("installing", 100, apkFile.length(), apkFile.length());
                JSObject result = new JSObject();
                result.put("status", "installing");
                result.put("filePath", apkFile.getAbsolutePath());
                call.resolve(result);
            } catch (Exception ex) {
                emitProgress("error", 0, 0L, 0L);
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Failed to launch installer", ex);
            }
        });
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
            conn.setRequestProperty("User-Agent", "KahrabjiInAppUpdater/1.0");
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

    private void emitProgress(String phase, int percent, long downloadedBytes, long totalBytes) {
        JSObject data = new JSObject();
        data.put("phase", phase);
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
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
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
