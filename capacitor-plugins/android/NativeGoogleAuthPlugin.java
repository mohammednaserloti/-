package com.mohammedalkhafaji.workshop;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.util.Log;

import androidx.activity.result.ActivityResult;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import java.security.MessageDigest;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/**
 * Native Google Sign-In for Android APK:
 * 1) Primary: Android Credential Manager (GetSignInWithGoogleOption) — shows the modern
 *    in-app bottom sheet listing all Google emails on the device with zero browser redirect.
 * 2) Fallback: Legacy Play Services GoogleSignInClient picker — supports older Android devices
 *    and ROMs that do not expose Credential Manager.
 * 3) Secondary fallback: System browser handoff (openAuthUrl + kahrabji://auth deep link)
 *    for devices without Google Play Services or before SHA-1 is added in Firebase Console.
 */
@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {
    private static final String TAG = "NativeGoogleAuth";
    private static final String CALLBACK_SCHEME = "kahrabji";
    private static final String CALLBACK_HOST = "auth";

    private String pendingCallbackUrl = null;
    private final Executor executor = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        super.load();
        if (getActivity() != null) {
            captureCallbackIntent(getActivity().getIntent(), false);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureCallbackIntent(intent, true);
    }

    private void captureCallbackIntent(Intent intent, boolean notify) {
        if (intent == null) {
            return;
        }
        Uri data = intent.getData();
        if (data == null) {
            return;
        }
        if (!CALLBACK_SCHEME.equalsIgnoreCase(data.getScheme())
                || !CALLBACK_HOST.equalsIgnoreCase(data.getHost())) {
            return;
        }

        String fullUrl = data.toString();
        pendingCallbackUrl = fullUrl;
        intent.setData(null);

        if (notify) {
            JSObject payload = new JSObject();
            payload.put("url", fullUrl);
            notifyListeners("authCallback", payload, true);
        }
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        String serverClientId = call.getString("serverClientId", "");
        if (serverClientId == null || serverClientId.trim().isEmpty()) {
            call.reject("Missing serverClientId", "MISSING_CLIENT_ID");
            return;
        }
        final String clientId = serverClientId.trim();
        final Activity activity = getActivity();
        if (activity == null || getContext() == null) {
            call.reject("Missing Android activity", "NO_ACTIVITY");
            return;
        }

        activity.runOnUiThread(() -> startCredentialManagerSignIn(call, activity, clientId));
    }

    private void startCredentialManagerSignIn(PluginCall call, Activity activity, String serverClientId) {
        try {
            CredentialManager credentialManager = CredentialManager.create(activity);
            GetSignInWithGoogleOption googleOption = new GetSignInWithGoogleOption.Builder(serverClientId)
                    .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(googleOption)
                    .build();

            final long requestStartedAt = SystemClock.elapsedRealtime();
            CancellationSignal cancellationSignal = new CancellationSignal();
            credentialManager.getCredentialAsync(
                    activity,
                    request,
                    cancellationSignal,
                    executor,
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse response) {
                            Credential credential = response.getCredential();
                            if (credential instanceof CustomCredential) {
                                CustomCredential custom = (CustomCredential) credential;
                                if (GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(custom.getType())) {
                                    try {
                                        GoogleIdTokenCredential tokenCred =
                                                GoogleIdTokenCredential.createFrom(custom.getData());
                                        JSObject ret = new JSObject();
                                        ret.put("idToken", tokenCred.getIdToken());
                                        ret.put("email", tokenCred.getId());
                                        ret.put("displayName", tokenCred.getDisplayName());
                                        ret.put("method", "credential_manager");
                                        call.resolve(ret);
                                        return;
                                    } catch (Exception parseErr) {
                                        Log.e(TAG, "Failed to parse Google ID token", parseErr);
                                    }
                                }
                            }
                            activity.runOnUiThread(() ->
                                    startLegacyGoogleSignIn(call, activity, serverClientId, "Unexpected CredentialManager result"));
                        }

                        @Override
                        public void onError(GetCredentialException e) {
                            String errType = e.getType() != null ? e.getType() : "";
                            String rawMsg = e.getMessage() != null ? e.getMessage() : "";
                            String lower = rawMsg.toLowerCase();
                            long elapsedMs = SystemClock.elapsedRealtime() - requestStartedAt;
                            Log.w(TAG, "Credential Manager error (" + elapsedMs + "ms): " + errType + " - " + rawMsg);

                            // Android Credential Manager sometimes wraps unregistered SHA-1 / reauth
                            // failures inside GetCredentialCancellationException (e.g., [28436],
                            // "Cannot find a matching credential", or an instant abort under ~1.2s).
                            // Only abort immediately when it looks like a genuine user dismiss;
                            // otherwise try legacy GoogleSignInClient to succeed or reveal ApiException 10.
                            boolean looksLikeConfigError =
                                    elapsedMs < 1200L
                                    || lower.contains("28436")
                                    || lower.contains("28433")
                                    || lower.contains("developer")
                                    || lower.contains("reauth")
                                    || lower.contains("10:")
                                    || lower.contains("cannot find")
                                    || lower.contains("no credential")
                                    || lower.contains("not allowed")
                                    || lower.contains("caller");

                            if (e instanceof GetCredentialCancellationException && !looksLikeConfigError) {
                                // Still attach SHA-1 so the app can display it if Play Services silently cancelled due to SHA-1.
                                JSObject errData = new JSObject();
                                errData.put("sha1", getSigningSha1());
                                errData.put("packageName", getContext() != null ? getContext().getPackageName() : "");
                                errData.put("rawError", errType + (rawMsg.isEmpty() ? "" : (": " + rawMsg)));
                                call.reject("Sign-in cancelled", "CANCELLED", errData);
                                return;
                            }

                            activity.runOnUiThread(() ->
                                    startLegacyGoogleSignIn(call, activity, serverClientId, errType + (rawMsg.isEmpty() ? "" : (": " + rawMsg))));
                        }
                    }
            );
        } catch (Exception err) {
            Log.w(TAG, "Credential Manager unavailable, falling back to GoogleSignInClient", err);
            startLegacyGoogleSignIn(call, activity, serverClientId, err.getMessage() != null ? err.getMessage() : "CredentialManager unavailable");
        }
    }

    private void startLegacyGoogleSignIn(PluginCall call, Activity activity, String serverClientId, String prevError) {
        try {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                    .requestIdToken(serverClientId)
                    .requestEmail()
                    .requestProfile()
                    .build();
            GoogleSignInClient client = GoogleSignIn.getClient(activity, gso);
            Intent signInIntent = client.getSignInIntent();
            startActivityForResult(call, signInIntent, "handleLegacySignInResult");
        } catch (Exception err) {
            JSObject errData = new JSObject();
            errData.put("sha1", getSigningSha1());
            errData.put("packageName", getContext() != null ? getContext().getPackageName() : "");
            errData.put("rawError", (prevError != null ? prevError + " | " : "") + (err.getMessage() != null ? err.getMessage() : ""));
            call.reject("Google Play Services sign-in unavailable", "PLAY_SERVICES_ERROR", errData);
        }
    }

    @ActivityCallback
    private void handleLegacySignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        String sha1 = getSigningSha1();
        String pkg = getContext() != null ? getContext().getPackageName() : "";
        Intent data = result != null ? result.getData() : null;
        if (result == null || (result.getResultCode() == Activity.RESULT_CANCELED && data == null)) {
            JSObject errData = new JSObject();
            errData.put("sha1", sha1);
            errData.put("packageName", pkg);
            errData.put("rawError", "RESULT_CANCELED (no intent data)");
            call.reject("User cancelled sign-in", "CANCELLED", errData);
            return;
        }

        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            if (account == null || account.getIdToken() == null || account.getIdToken().isEmpty()) {
                JSObject errData = new JSObject();
                errData.put("sha1", sha1);
                errData.put("packageName", pkg);
                errData.put("rawError", "NO_ID_TOKEN");
                call.reject("No ID token returned from Google", "NO_ID_TOKEN", errData);
                return;
            }
            JSObject ret = new JSObject();
            ret.put("idToken", account.getIdToken());
            ret.put("email", account.getEmail());
            ret.put("displayName", account.getDisplayName());
            ret.put("method", "play_services");
            call.resolve(ret);
        } catch (ApiException e) {
            int code = e.getStatusCode();
            Log.e(TAG, "Legacy GoogleSignIn ApiException code=" + code, e);
            JSObject errData = new JSObject();
            errData.put("statusCode", code);
            errData.put("sha1", sha1);
            errData.put("packageName", pkg);
            errData.put("rawError", "ApiException " + code + (e.getMessage() != null ? (": " + e.getMessage()) : ""));
            if (code == GoogleSignInStatusCodes.SIGN_IN_CANCELLED || code == 12501) {
                call.reject("User cancelled sign-in", "CANCELLED", errData);
            } else if (code == 10 || code == 12500) {
                call.reject("SHA-1 not registered in Firebase Console", "SHA1_NOT_REGISTERED", errData);
            } else if (code == GoogleSignInStatusCodes.SIGN_IN_CURRENTLY_IN_PROGRESS) {
                call.reject("Sign-in already in progress", "IN_PROGRESS", errData);
            } else if (code == 7) {
                call.reject("Network error", "NETWORK_ERROR", errData);
            } else {
                call.reject("Google Sign-In failed (code " + code + ")", "API_ERROR_" + code, errData);
            }
        }
    }

    @PluginMethod
    public void getAppSignatureInfo(PluginCall call) {
        JSObject res = new JSObject();
        res.put("packageName", getContext() != null ? getContext().getPackageName() : "");
        res.put("sha1", getSigningSha1());
        call.resolve(res);
    }

    private String getSigningSha1() {
        try {
            if (getContext() == null) {
                return "";
            }
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            Signature[] signatures;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                if (info.signingInfo == null) {
                    return "";
                }
                signatures = info.signingInfo.hasMultipleSigners()
                        ? info.signingInfo.getApkContentsSigners()
                        : info.signingInfo.getSigningCertificateHistory();
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                signatures = info.signatures;
            }
            if (signatures == null || signatures.length == 0) {
                return "";
            }
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(signatures[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < digest.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format("%02X", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    @PluginMethod
    public void openAuthUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Invalid auth URL");
            return;
        }
        if (getContext() == null) {
            call.reject("Missing Android context");
            return;
        }

        try {
            Uri uri = Uri.parse(url);
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            if (isPackageInstalled("com.android.chrome")) {
                intent.setPackage("com.android.chrome");
            }

            try {
                getContext().startActivity(intent);
            } catch (Exception chromeErr) {
                intent.setPackage(null);
                getContext().startActivity(intent);
            }

            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception err) {
            call.reject("Could not open browser for Google sign-in", err);
        }
    }

    @PluginMethod
    public void getPendingCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("url", pendingCallbackUrl);
        call.resolve(res);
    }

    @PluginMethod
    public void clearPendingCallback(PluginCall call) {
        pendingCallbackUrl = null;
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    private boolean isPackageInstalled(String packageName) {
        if (getContext() == null) {
            return false;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            pm.getPackageInfo(packageName, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
