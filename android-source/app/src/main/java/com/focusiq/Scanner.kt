@file:Suppress("DEPRECATION")
package com.focusiq

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.hardware.Camera
import android.os.Bundle
import android.view.*
import android.widget.*
import com.google.zxing.*
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

// Local decoding only. Frames are never saved or transmitted.
class Scanner:Activity(),SurfaceHolder.Callback {
    private var camera:Camera?=null
    private val work=Executors.newSingleThreadExecutor()
    private val busy=AtomicBoolean(false)
    private lateinit var surface:SurfaceView
    private var finished=false
    override fun onCreate(b:Bundle?){
        super.onCreate(b)
        val root=FrameLayout(this)
        root.setBackgroundColor(Color.BLACK)
        surface=SurfaceView(this)
        root.addView(surface)
        surface.holder.addCallback(this)
        val label=TextView(this).apply{
            text="Scan the QR on your FocusIQ dashboard\nKeep the entire square in view"
            textSize=17f
            setTextColor(Color.WHITE)
            setBackgroundColor(0xCC104F47.toInt())
            gravity=Gravity.CENTER
            setPadding(20,60,20,30)
        }
        root.addView(label,FrameLayout.LayoutParams(-1,-2,Gravity.TOP))
        root.addView(Button(this).apply{
            text="Cancel";setOnClickListener{finish()}
        },FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM))
        setContentView(root)
    }
    private fun open(holder:SurfaceHolder){
        if(camera!=null||finished||!holder.surface.isValid)return
        try{
            val cam=Camera.open()
            camera=cam
            val params=cam.parameters
            val size=params.supportedPreviewSizes.minByOrNull { kotlin.math.abs(it.width-1280)+kotlin.math.abs(it.height-720) }!!
            val w=size.width
            val h=size.height
            params.setPreviewSize(w,h)
            params.previewFormat=android.graphics.ImageFormat.NV21
            if(params.supportedFocusModes?.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)==true)
                params.focusMode=Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE
            cam.parameters=params
            cam.setDisplayOrientation(90)
            cam.setPreviewDisplay(holder)
            cam.setPreviewCallback { bytes,_ ->
                if(!finished&&bytes!=null&&busy.compareAndSet(false,true)){
                    val y=bytes.copyOf(w*h)
                    work.execute {
                        try {
                            val src=PlanarYUVLuminanceSource(y,w,h,0,0,w,h,false)
                            val text=QRCodeReader().decode(BinaryBitmap(HybridBinarizer(src))).text
                            runOnUiThread {
                                if(!finished&&camera===cam){
                                    finished=true
                                    setResult(RESULT_OK,Intent().putExtra("qr",text))
                                    finish()
                                }
                            }
                        }catch(_:Exception){}finally{busy.set(false)}
                    }
                }
            }
            cam.startPreview()
        }catch(_:Exception){
            Toast.makeText(this,"Camera unavailable. Check permission and try again.",Toast.LENGTH_LONG).show()
            finish()
        }
    }
    private fun release(){
        camera?.apply {setPreviewCallback(null);stopPreview();release()}
        camera=null
    }
    override fun surfaceCreated(h:SurfaceHolder)=open(h)
    override fun surfaceChanged(h:SurfaceHolder,f:Int,w:Int,height:Int){}
    override fun surfaceDestroyed(h:SurfaceHolder)=release()
    override fun onResume(){super.onResume();open(surface.holder)}
    override fun onPause(){release();super.onPause()}
    override fun onDestroy(){work.shutdownNow();super.onDestroy()}
}
