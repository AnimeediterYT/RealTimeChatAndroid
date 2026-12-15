package com.dropchat.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private String pendingAuthUrl;
  private boolean authUrlDispatched = false;
  private int authDispatchAttempts = 0;

  @Override public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    Uri launchUri = getIntent() != null ? getIntent().getData() : null;
    if (isBubbleAuthCallback(launchUri)) pendingAuthUrl = launchUri.toString();
    requestOverlayPermissionIfNeeded();
  }

  private boolean isBubbleAuthCallback(Uri uri) {
    return uri != null
      && "bubblechat".equals(uri.getScheme())
      && "auth".equals(uri.getHost())
      && "/callback".equals(uri.getPath());
  }

  private void dispatchPendingAuthUrl() {
    if (pendingAuthUrl == null || authUrlDispatched) return;
    mainHandler.postDelayed(new Runnable() {
      @Override public void run() {
        if (pendingAuthUrl == null || authUrlDispatched) return;
        if (getBridge() == null || getBridge().getWebView() == null || getBridge().getWebView().getProgress() < 100) {
          if (authDispatchAttempts++ < 50) mainHandler.postDelayed(this, 200);
          return;
        }
        String javascript = "window.__BUBBLE_PENDING_AUTH_URL=" + JSONObject.quote(pendingAuthUrl)
          + ";window.dispatchEvent(new CustomEvent('bubblechat:appUrlOpen',{detail:{url:"
          + JSONObject.quote(pendingAuthUrl) + "}}));";
        getBridge().getWebView().evaluateJavascript(javascript, null);
        authUrlDispatched = true;
        pendingAuthUrl = null;
      }
    }, 200);
  }

  @Override protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    Uri callback = intent != null ? intent.getData() : null;
    if (isBubbleAuthCallback(callback)) {
      pendingAuthUrl = callback.toString();
      authUrlDispatched = false;
      authDispatchAttempts = 0;
      dispatchPendingAuthUrl();
    }
  }

  private void requestOverlayPermissionIfNeeded() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
      new AlertDialog.Builder(this)
        .setTitle("Enable floating chat?")
        .setMessage("Bubble Chat can show a movable chat bubble over other apps. This permission is optional; the main app works without it.")
        .setPositiveButton("Continue", (dialog, which) ->
          startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())))
        )
        .setNegativeButton("Not now", null)
        .show();
      return;
    }
  }

  @Override public void onResume() {
    super.onResume();
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)) {
      startService(new Intent(this, OverlayService.class));
    }
    dispatchPendingAuthUrl();
  }
}
