# ProGuard / R8 keep rules for كهربجي (com.lightplus.kahrabji)
# Keeps Capacitor bridge, native plugins, Credential Manager, Google Sign-In, and FCM intact.

# Preserve source file names and line numbers for readable crash reports
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Capacitor core, bridge, annotations, and plugin reflection
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}

# App package (MainActivity, native plugins, and Firebase messaging service)
-keep class com.lightplus.kahrabji.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keep class * extends com.google.firebase.messaging.FirebaseMessagingService { *; }

# Keep WebView JavaScript interfaces
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# AndroidX Credential Manager & Google Identity (NativeGoogleAuthPlugin)
-keep class androidx.credentials.** { *; }
-keep interface androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# Google Play Services Auth & Common
-keep class com.google.android.gms.auth.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.gms.tasks.** { *; }

# Firebase Messaging & core components
-keep class com.google.firebase.messaging.** { *; }
-keep class com.google.firebase.iid.** { *; }
-keep class com.google.firebase.FirebaseApp { *; }
-keep class com.google.firebase.components.** { *; }

# Apache Cordova compatibility classes referenced optionally by Capacitor
-dontwarn org.apache.cordova.**
-dontwarn com.getcapacitor.**
-dontwarn androidx.credentials.**
-dontwarn com.google.android.libraries.identity.googleid.**
-dontwarn com.google.android.gms.**
-dontwarn com.google.firebase.**
-dontwarn javax.annotation.**
-dontwarn com.google.errorprone.annotations.**
