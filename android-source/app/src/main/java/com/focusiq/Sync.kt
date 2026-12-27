package com.focusiq

import android.app.*
import android.app.job.*
import android.app.usage.UsageEvents.Event
import android.app.usage.UsageStatsManager
import android.content.*
import android.os.*
import org.json.JSONObject
import java.net.*
import java.time.*
import java.util.concurrent.Executors

val Context.prefs get() = getSharedPreferences("focusiq2", Context.MODE_PRIVATE)
val Context.token get() = prefs.getString("device","").orEmpty()
val Context.api get() = prefs.getString("api","").orEmpty()
fun Context.allowed() = getSystemService(AppOpsManager::class.java).unsafeCheckOpNoThrow(
    AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), packageName
) == AppOpsManager.MODE_ALLOWED
class ResponseError(val status:Int): Exception(when(status){
    401 -> "Link expired or revoked. Scan a fresh QR."
    422 -> "Check the phone date and usage totals."
    429 -> "Waiting before the next update."
    else -> "Server response $status. Try again."
})
fun send(base:String, path:String, body:JSONObject?, credential:String=""):JSONObject {
    val c=URL(base+path).openConnection() as HttpURLConnection
    try {
        c.instanceFollowRedirects=false
        c.connectTimeout=10000
        c.readTimeout=25000
        c.requestMethod=if(body==null) "DELETE" else "POST"
        c.setRequestProperty("Content-Type","application/json")
        if(credential.isNotEmpty()) c.setRequestProperty("Authorization","Device $credential")
        if(body!=null) {
            c.doOutput=true
            c.outputStream.use {it.write(body.toString().toByteArray())}
        }
        val status=c.responseCode
        if(status !in 200..299) throw ResponseError(status)
        return c.inputStream.bufferedReader().use {JSONObject(it.readText())}
    } finally { c.disconnect() }
}

fun Context.periodic(enabled:Boolean){
    val jobs=getSystemService(JobScheduler::class.java)
    jobs.cancel(21)
    if(enabled) {
        val job=JobInfo.Builder(21,ComponentName(this,RefreshJob::class.java))
            .setPeriodic(15*60*1000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build()
        if(jobs.schedule(job)!=JobScheduler.RESULT_SUCCESS) return
    }
    prefs.edit().putBoolean("periodic",enabled).apply()
}
fun Context.stopSharing(){
    periodic(false)
    stopService(Intent(this,LiveService::class.java))
}
fun Context.upload(){
    synchronized(UploadLock){
        val key=token
        val origin=api
        if(key.isBlank())return
        try {
            val day=LocalDate.now(ZoneId.of("Asia/Kolkata")).toString()
            val apps=snapshot()
            if(token!=key)return
            val response=send(origin,"/usage",JSONObject().put("day",day).put("apps",apps),key)
            if(token==key) prefs.edit().putLong("last",System.currentTimeMillis())
                .putInt("seconds",response.getInt("seconds")).putString("note","Synced successfully").apply()
        }catch(e:Exception){
            if(token!=key)return
            if(e is ResponseError && e.status==401){
                stopSharing()
                prefs.edit().clear().putString("note",e.message).apply()
            }else{
                if(!allowed())stopSharing()
                val message=when{
                    !allowed()->"Enable Usage access, then restart live sync."
                    e is ResponseError -> e.message
                    else -> "Sync interrupted. Check your connection and try again."
                }
                prefs.edit().putString("note",message).apply()
            }
        }
    }
}
private object UploadLock

class RefreshJob:JobService(){
    override fun onStartJob(params:JobParameters):Boolean{
        Thread {
            if(prefs.getBoolean("periodic",false)&& !LiveService.active) upload()
            jobFinished(params,false)
        }.start()
        return true
    }
    override fun onStopJob(params:JobParameters)=false
}

class LiveService:Service(){
    companion object { @Volatile var active=false }
    private val worker=Executors.newSingleThreadScheduledExecutor()
    private val handler=Handler(Looper.getMainLooper())
    override fun onBind(i:Intent?)=null
    override fun onStartCommand(i:Intent?,flags:Int,id:Int):Int{
        if(i?.action=="pause"){stopSelf();return START_NOT_STICKY}
        if(active)return START_NOT_STICKY
        val channel="live2"
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(channel,"Live usage sync",NotificationManager.IMPORTANCE_LOW))
        val back=PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)
        val pause=PendingIntent.getService(this,1,Intent(this,LiveService::class.java).setAction("pause"),PendingIntent.FLAG_IMMUTABLE)
        val notice=Notification.Builder(this,channel).setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("FocusIQ • Live sync")
            .setContentText("Sharing app durations for up to one hour.")
            .setContentIntent(back).setOngoing(true)
            .addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?,"End live session",pause).build()).build()
        try {startForeground(15,notice)}catch(e:Exception){
            prefs.edit().putString("note","Live sync unavailable. Use Sync now.").apply()
            stopSelf();return START_NOT_STICKY
        }
        active=true
        handler.postDelayed({stopSelf()},3600000L)
        worker.scheduleWithFixedDelay({if(active) upload()},0,10,java.util.concurrent.TimeUnit.SECONDS)
        return START_NOT_STICKY
    }
    override fun onTimeout(startId:Int,fgsType:Int){stopSelf()}
    override fun onDestroy(){
        active=false
        handler.removeCallbacksAndMessages(null)
        worker.shutdownNow()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
    fun Context.snapshot(): JSONObject {
        val ops = getSystemService(AppOpsManager::class.java)
        check(ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
            android.os.Process.myUid(), packageName) == AppOpsManager.MODE_ALLOWED) {
            "Enable FocusIQ under Usage access first."
        }
        val zone = ZoneId.of("Asia/Kolkata")
        val start = LocalDate.now(zone).atStartOfDay(zone).toInstant().toEpochMilli()
        val end = System.currentTimeMillis()
        val events = getSystemService(UsageStatsManager::class.java).queryEvents(start, end)
        val event = Event()
        val totals = mutableMapOf<String, Long>()
        var active: String? = null
        var since = start
        fun finish(time: Long) {
            active?.let { pkg ->
                if (pkg != packageName) totals[pkg] = (totals[pkg] ?: 0L) + (time - since).coerceAtLeast(0L)
            }
            active = null
        }
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            when (event.eventType) {
                Event.ACTIVITY_RESUMED -> {
                    finish(event.timeStamp)
                    active = event.packageName
                    since = event.timeStamp
                }
                Event.ACTIVITY_PAUSED -> if (event.packageName == active) finish(event.timeStamp)
                Event.SCREEN_NON_INTERACTIVE, Event.DEVICE_SHUTDOWN -> finish(event.timeStamp)
            }
        }
        finish(end)
        val result = JSONObject()
        for ((pkg, ms) in totals) {
            val name = runCatching {
                packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
            }.getOrDefault("Other").trim().take(150).ifBlank { "Other" }
            if (ms >= 1000) result.put(name, result.optLong(name) + ms / 1000)
        }
        return result
    }
