@file:Suppress("DEPRECATION")
package com.focusiq

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.os.*
import android.provider.Settings
import android.view.*
import android.widget.*
import java.net.URI
import org.json.JSONObject

class MainActivity:Activity(){
    private lateinit var body:LinearLayout
    private lateinit var status:TextView
    private lateinit var live:Button
    private val handler=Handler(Looper.getMainLooper())
    private var wasLinked=false
    private var running=false
    private val ink=Color.rgb(16,50,47)
    private val green=Color.rgb(8,103,85)
    private fun dp(i:Int)=(i*resources.displayMetrics.density).toInt()
    private fun shape(color:Int)=GradientDrawable().apply{setColor(color);cornerRadius=dp(16).toFloat()}
    private fun text(value:String,size:Int=16,bold:Boolean=false):TextView{
        return TextView(this).apply{
            text=value;setTextColor(ink);textSize=size.toFloat()
            if(bold) setTypeface(Typeface.DEFAULT_BOLD)
            setPadding(0,dp(9),0,dp(9))
            body.addView(this)
        }
    }
    private fun button(label:String,primary:Boolean=false,action:()->Unit):Button{
        return Button(this).apply{
            text=label;isAllCaps=false;textSize=16f
            background=shape(if(primary)green else Color.WHITE)
            setTextColor(if(primary) Color.WHITE else green)
            setOnClickListener{if(!running)action()}
            body.addView(this,LinearLayout.LayoutParams(-1,dp(54)).apply{topMargin=dp(12)})
        }
    }
    private fun message(note:String)=Toast.makeText(this,note,Toast.LENGTH_LONG).show()
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        body=LinearLayout(this).apply{
            orientation=LinearLayout.VERTICAL
            setPadding(dp(24),dp(52),dp(24),dp(52))
        }
        setContentView(ScrollView(this).apply{setBackgroundColor(Color.rgb(243,248,246));addView(body)})
        render()
    }
    private fun render(){
        body.removeAllViews()
        wasLinked=token.isNotEmpty()
        text("FocusIQ   /   PHONE LINK",15,true).setTextColor(green)
        text(if(wasLinked)"Your phone is linked" else "Connect your day",30,true)
        status=text("",16,true).apply{
            background=shape(Color.rgb(213,241,228));setPadding(dp(18),dp(18),dp(18),dp(18))
        }
        if(!wasLinked){
            text("1   Sign in on the website",19,true)
            text("Verify your mobile number and choose Connect phone. Show the QR on another screen.")
            text("2   Allow usage access",19,true)
            text("FocusIQ reads app names and foreground time since midnight in India. No messages, contacts or camera images are uploaded.")
            button("Open usage settings"){settings()}
            text("3   Scan your own QR",19,true)
            text("Check the account and server before sharing. Never scan a link sent by another person.")
            button("Scan QR",true){
                when{
                    !allowed()->settings()
                    checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED->
                        requestPermissions(arrayOf(Manifest.permission.CAMERA),10)
                    else->scan()
                }
            }
        }else{
            text("Account •••• "+prefs.getString("ending","")+"\n"+api,15,true)
            text("A live session sends today's app names and durations about every 10 seconds for up to one hour. It continues while you use other apps.")
            live=button("Start live sync",true){
                if(LiveService.active)stopService(Intent(this,LiveService::class.java))
                else startLive()
            }
            button("Sync now"){Thread{upload()}.start()}
            body.addView(CheckBox(this).apply{
                text="Also sync in the background about every 15 minutes, even after live sync ends."
                setTextColor(ink);setPadding(dp(6),dp(14),0,dp(14))
                isChecked=prefs.getBoolean("periodic",false)
                setOnCheckedChangeListener{_,checked->this@MainActivity.periodic(checked)}
            })
            button("Usage settings"){settings()}
            button("Disconnect phone"){
                AlertDialog.Builder(this).setTitle("Stop sharing?")
                    .setMessage("This removes the link on this phone. Past snapshots stay in your web account.")
                    .setNegativeButton("Cancel",null).setPositiveButton("Disconnect"){_,_->
                        val key=token
                        val origin=api
                        stopSharing()
                        prefs.edit().clear().apply()
                        render()
                        Thread{
                            try{send(origin,"/device",null,key)}
                            catch(_:Exception){runOnUiThread{message("Disconnected locally. Also click Disconnect on the website.")}}
                        }.start()
                    }.show()
            }
        }
        redraw()
    }
    private fun settings(){
        try{startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))}
        catch(_:Exception){message("Open Usage access in Android Settings.")}
    }
    private fun scan(){startActivityForResult(Intent(this,Scanner::class.java),21)}
    private fun startLive(){
        if(!allowed()){message("Enable Usage access first.");return}
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),11)
            return
        }
        try{startForegroundService(Intent(this,LiveService::class.java))}
        catch(_:Exception){message("Live session unavailable. Tap Sync now.")}
    }
    override fun onRequestPermissionsResult(request:Int,permissions:Array<out String>,results:IntArray){
        super.onRequestPermissionsResult(request,permissions,results)
        if(results.firstOrNull()==PackageManager.PERMISSION_GRANTED){
            if(request==10) scan() else if(request==11)startLive()
        }else message("Permission denied. You can enable it in app settings.")
    }
    override fun onActivityResult(request:Int,result:Int,data:Intent?){
        super.onActivityResult(request,result,data)
        if(request!=21||result!=RESULT_OK||token.isNotBlank())return
        try{
            val raw=data?.getStringExtra("qr")?:return
            require(raw.length<900)
            val obj=JSONObject(raw)
            val origin=obj.getString("api")
            val uri=URI(origin)
            val ending=obj.getString("ending")
            val account=obj.getString("account")
            val ticket=obj.getString("ticket")
            require(obj.getInt("v")==2&&uri.scheme=="https"&&uri.host!=null&&origin=="https://"+uri.host&&
                uri.host.matches(Regex("[a-zA-Z0-9.-]+"))&&ending.matches(Regex("[0-9]{4}"))&&
                account.matches(Regex("[0-9a-f]{64}"))&&ticket.matches(Regex("[A-Za-z0-9_-]{43}")))
            AlertDialog.Builder(this).setTitle("Link to •••• $ending?")
                .setMessage("Check the exact server shown on your own dashboard:\n\n$origin\n\nI agree to share today's app names and durations with this account and start live sync. I can stop sharing anytime.")
                .setNegativeButton("Cancel",null).setPositiveButton("Link & share"){_,_->
                    running=true
                    Thread{
                        val outcome=runCatching{
                            val link=send(origin,"/pair/redeem",JSONObject().put("account",account).put("ticket",ticket))
                            val key=link.getString("token")
                            require(key.matches(Regex(account+"[.][a-zA-Z0-9_-]{43}")))
                            prefs.edit().clear().putString("device",key).putString("api",origin).putString("ending",ending).apply()
                        }
                        runOnUiThread{
                            running=false
                            if(!isDestroyed&&!isFinishing){
                                render()
                                if(outcome.isSuccess)startLive()
                                else message("Could not link. Check your network and scan a fresh QR.")
                            }
                        }
                    }.start()
                }.show()
        }catch(_:Exception){message("Use a valid FocusIQ QR from your HTTPS dashboard.")}
    }
    private fun redraw(){
        if(wasLinked!=token.isNotEmpty()){render();return}
        val note=prefs.getString("note","")
        if(!wasLinked){
            status.text=when{
                running->"Connecting securely…"
                !note.isNullOrBlank()->note
                allowed()->"Usage access enabled • Ready to scan"
                else->"Waiting for usage access"
            }
            return
        }
        val seconds=prefs.getInt("seconds",0)
        val last=prefs.getLong("last",0L)
        val time=if(last==0L)"No upload yet" else java.text.DateFormat.getDateTimeInstance().format(java.util.Date(last))
        live.text=if(LiveService.active)"End live session" else "Start live sync"
        status.text=(if(LiveService.active)"Live sync on" else "Live sync off")+"\nLast snapshot • "+seconds/3600+"h "+seconds%3600/60+"m\n"+time+"\n"+note
    }
    private val timer=object:Runnable{override fun run(){redraw();handler.postDelayed(this,1000)}}
    override fun onResume(){super.onResume();handler.post(timer)}
    override fun onPause(){handler.removeCallbacks(timer);super.onPause()}
}
