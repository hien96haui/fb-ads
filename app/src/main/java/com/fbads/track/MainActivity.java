package com.fbads.track;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
public class MainActivity extends Activity {
  private WebView w;
  @Override public void onBackPressed() {
    w.evaluateJavascript("back()", r -> { if (!"true".equals(r)) finish(); });
  }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    w = new WebView(this);
    w.getSettings().setJavaScriptEnabled(true);
    w.getSettings().setDomStorageEnabled(true);
    w.setWebChromeClient(new WebChromeClient());
    w.addJavascriptInterface(this, "A");
    w.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, r.getUrl()));
        return true;
      }
    });
    w.setFitsSystemWindows(true);
    setContentView(w);
    w.loadUrl("file:///android_asset/index.html");
  }
  @JavascriptInterface public void bg(String token, String accounts, int minutes, int seconds) {
    getSharedPreferences("w", 0).edit().putString("tk", token).putString("acc", accounts).putInt("min", Math.max(5, minutes)).putInt("sec", seconds).apply();
    if (!token.isEmpty() && android.os.Build.VERSION.SDK_INT >= 33)
      runOnUiThread(() -> { if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1); });
    Watch.schedule(this, token.isEmpty() ? 0 : 1000);
  }
  @JavascriptInterface public void testNotify(int seconds) { Watch.show(this, 99, "Thử báo sale", "Kêu " + seconds + " giây", seconds); }
  @JavascriptInterface public void keepOn(boolean on) {
    runOnUiThread(() -> { if (on) getWindow().addFlags(128); else getWindow().clearFlags(128); });
  }
  @JavascriptInterface public void beep() {
    ((android.os.Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(android.os.VibrationEffect.createOneShot(1000, -1));
    new android.media.ToneGenerator(android.media.AudioManager.STREAM_NOTIFICATION, 100).startTone(android.media.ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 1000);
  }
}
