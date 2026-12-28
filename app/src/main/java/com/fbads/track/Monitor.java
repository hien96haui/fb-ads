package com.fbads.track;
import android.app.*;
import android.content.*;
import android.os.*;
import java.util.concurrent.*;
public class Monitor extends Service {
  private ScheduledExecutorService worker;
  private ScheduledFuture<?> task;
  @Override public int onStartCommand(Intent intent,int flags,int startId){
    NotificationManager nm=getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("monitor","Theo dõi Purchase",NotificationManager.IMPORTANCE_LOW));
    PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
    startForeground(42,new Notification.Builder(this,"monitor").setSmallIcon(android.R.drawable.stat_notify_sync).setContentTitle("Ads Tracker đang theo dõi Purchase").setContentText("Kiểm tra sale trên mọi tài khoản đã kết nối").setContentIntent(open).setOngoing(true).build());
    if(getSharedPreferences("w",0).getString("tk","").isEmpty()){stopSelf();return START_NOT_STICKY;}
    if(worker==null)worker=Executors.newSingleThreadScheduledExecutor();
    if(task!=null)task.cancel(false);
    int min=Math.max(5,getSharedPreferences("w",0).getInt("min",5));
    task=worker.scheduleWithFixedDelay(()->{
      PowerManager.WakeLock lock=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"AdsTracker:purchase");
      try{lock.acquire(120000);Watch.check(this);}finally{if(lock.isHeld())lock.release();}
    },0,min,TimeUnit.MINUTES);
    return START_STICKY;
  }
  @Override public void onDestroy(){if(worker!=null)worker.shutdownNow();super.onDestroy();}
  @Override public IBinder onBind(Intent i){return null;}
}
