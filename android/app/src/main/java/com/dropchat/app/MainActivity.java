package com.dropchat.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    startOrRequestOverlay();
  }

  private void startOrRequestOverlay() {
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
    startService(new Intent(this, OverlayService.class));
  }

  @Override protected void onResume() {
    super.onResume();
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)) {
      startService(new Intent(this, OverlayService.class));
    }
  }
}
