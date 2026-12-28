package com.fbads.track;
import android.app.*;
import android.content.*;
import java.net.*;
import java.util.Scanner;
import org.json.*;

public class Watch extends BroadcastReceiver {
  static void schedule(Context c,long delay){
    Intent i=new Intent(c,Monitor.class);
    if(delay<=0)c.stopService(i); else c.startForegroundService(i);
  }
  static void show(Context c,int id,String title,String text,int sec){
    sec=Math.max(5,Math.min(10,sec));
    String channel="sale_"+sec;
    NotificationManager nm=c.getSystemService(NotificationManager.class);
    NotificationChannel ch=new NotificationChannel(channel,"Báo sale "+sec+" giây",NotificationManager.IMPORTANCE_HIGH);
    ch.enableVibration(true);
    ch.setSound(android.net.Uri.parse("android.resource://"+c.getPackageName()+"/"+c.getResources().getIdentifier("beep"+sec,"raw",c.getPackageName())),new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).build());
    long[] v=new long[sec*2];for(int j=1;j<v.length;j++)v[j]=j%2==1?700:300;ch.setVibrationPattern(v);nm.createNotificationChannel(ch);
    PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
    nm.notify(id,new Notification.Builder(c,channel).setSmallIcon(android.R.drawable.stat_notify_more).setContentTitle(title).setContentText(text).setContentIntent(open).setAutoCancel(true).build());
  }
  @Override public void onReceive(Context c,Intent i){}
  static int purchases(JSONArray a){
    if(a!=null)for(String type:new String[]{"omni_purchase","purchase","offsite_conversion.fb_pixel_purchase"})for(int j=0;j<a.length();j++){JSONObject x=a.optJSONObject(j);if(x!=null&&type.equals(x.optString("action_type")))return (int)x.optDouble("value",0);}
    return 0;
  }
  static void check(Context c){
    SharedPreferences p=c.getSharedPreferences("w",0);String token=p.getString("tk","");if(token.isEmpty())return;
    JSONArray accounts;try{accounts=new JSONArray(p.getString("acc","[]"));}catch(Exception e){return;}
    for(int k=0;k<accounts.length();k++){
      if(Thread.currentThread().isInterrupted()||!token.equals(p.getString("tk","")))return;
      HttpURLConnection h=null;
      try{
        JSONObject account=accounts.getJSONObject(k);String id=account.getString("id");
        h=(HttpURLConnection)new URL("https://graph.facebook.com/v27.0/"+id+"/insights?date_preset=today&fields=actions,date_start&access_token="+URLEncoder.encode(token,"UTF-8")).openConnection();
        h.setConnectTimeout(10000);h.setReadTimeout(10000);if(h.getResponseCode()!=200)continue;
        String body;try(Scanner sc=new Scanner(h.getInputStream(),"UTF-8")){body=sc.useDelimiter("\\A").next();}
        JSONArray data=new JSONObject(body).getJSONArray("data");if(data.length()==0)continue;
        JSONObject row=data.getJSONObject(0);int n=purchases(row.optJSONArray("actions"));String day=row.getString("date_start"),last=p.getString("d"+id,null);
        int old=day.equals(last)?p.getInt("n"+id,0):0;
        if(!token.equals(p.getString("tk",""))||Thread.currentThread().isInterrupted())return;
        if(last!=null&&n>old)show(c,1000+(id.hashCode()&0x3fffffff),"Có "+(n-old)+" purchase mới",account.optString("name",id)+": hôm nay "+n+" purchase",p.getInt("sec",5));
        p.edit().putString("d"+id,day).putInt("n"+id,Math.max(old,n)).apply();
      }catch(Exception e){android.util.Log.w("AdsTracker","Purchase check failed");}finally{if(h!=null)h.disconnect();}
    }
  }
}
