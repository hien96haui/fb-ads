package com.fbads.track;
import android.app.*;
import android.content.*;
import java.net.*;
import java.util.Scanner;
import org.json.*;

public class Watch extends BroadcastReceiver {
  static void schedule(Context c, long delay) {
    PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Watch.class), PendingIntent.FLAG_IMMUTABLE);
    AlarmManager am = c.getSystemService(AlarmManager.class);
    am.cancel(pi);
    if (delay > 0) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + delay, pi);
  }
  static void show(Context c, int id, String title, String text) {
    NotificationManager nm = c.getSystemService(NotificationManager.class);
    NotificationChannel ch = new NotificationChannel("sale", "Báo sale", NotificationManager.IMPORTANCE_HIGH);
    ch.enableVibration(true);
    ch.setVibrationPattern(new long[]{0, 500, 200, 500});
    nm.createNotificationChannel(ch);
    PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    nm.notify(id, new Notification.Builder(c, "sale").setSmallIcon(android.R.drawable.stat_notify_more)
      .setContentTitle(title).setContentText(text).setContentIntent(open).setAutoCancel(true).build());
  }
  @Override public void onReceive(Context c, Intent i) {
    SharedPreferences p = c.getSharedPreferences("w", 0);
    String token = p.getString("tk", "");
    if (token.isEmpty()) return;
    schedule(c, 300000);
    PendingResult done = goAsync();
    new Thread(() -> {
      try {
        JSONArray accounts = new JSONArray(p.getString("acc", "[]"));
        for (int k = 0; k < accounts.length(); k++) {
          String id = accounts.getJSONObject(k).getString("id");
          HttpURLConnection h = (HttpURLConnection) new URL("https://graph.facebook.com/v27.0/" + id
            + "/insights?date_preset=today&fields=actions&access_token=" + URLEncoder.encode(token, "UTF-8")).openConnection();
          h.setConnectTimeout(4000);
          h.setReadTimeout(4000);
          if (h.getResponseCode() != 200) continue;
          String body = new Scanner(h.getInputStream(), "UTF-8").useDelimiter("\\A").next();
          JSONArray data = new JSONObject(body).getJSONArray("data");
          if (data.length() == 0) continue;
          JSONObject row = data.getJSONObject(0);
          JSONArray acts = row.optJSONArray("actions");
          int n = 0;
          for (int a = 0; acts != null && a < acts.length(); a++)
            if (acts.getJSONObject(a).getString("action_type").equals("omni_purchase")) n = acts.getJSONObject(a).getInt("value");
          String day = row.getString("date_start"), last = p.getString("d" + id, null);
          int old = day.equals(last) ? p.getInt("n" + id, 0) : 0;
          if (last != null && n > old)
            show(c, k + 1, "Có " + (n - old) + " sale mới", accounts.getJSONObject(k).getString("name") + ": hôm nay " + n + " purchase");
          p.edit().putString("d" + id, day).putInt("n" + id, n).apply();
        }
      } catch (Exception e) {
      } finally { done.finish(); }
    }).start();
  }
}
