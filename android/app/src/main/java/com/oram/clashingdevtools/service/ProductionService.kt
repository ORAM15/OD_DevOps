package com.oram.clashingdevtools.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log
import com.oram.clashingdevtools.R
import com.oram.clashingdevtools.data.GameProgressDbHelper

/**
 * Background production service (syllabus item 7: Android Service class
 * + a worker thread = multithreading).
 *
 * Every 30 seconds the worker thread adds a small production tick to the
 * SQLite totals and updates the foreground notification. The service is
 * started/stopped from the Profile tab. It is a foreground service so the
 * system does not kill it while the demo is running.
 *
 * This is a simulation of production, not a real build: nothing here talks
 * to a CI server, a Docker daemon or any external infrastructure.
 */
class ProductionService : Service() {

    companion object {
        private const val TAG = "CDT:Service"
        private const val CHANNEL_ID = "production_channel"
        private const val NOTIFICATION_ID = 1
        private const val TICK_MS = 30_000L
        const val ACTION_START = "com.oram.clashingdevtools.START_PRODUCTION"
        const val ACTION_STOP = "com.oram.clashingdevtools.STOP_PRODUCTION"
    }

    @Volatile
    private var running = false
    private var worker: Thread? = null
    private lateinit var dbHelper: GameProgressDbHelper

    override fun onCreate() {
        super.onCreate()
        dbHelper = GameProgressDbHelper(this)
        createNotificationChannel()
        Log.i(TAG, "Service created")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopProduction()
                stopSelf()
                return START_NOT_STICKY
            }
            else -> startProduction()
        }
        return START_STICKY
    }

    private fun startProduction() {
        if (running) return
        running = true
        startForeground(NOTIFICATION_ID, buildNotification("Production running"))
        worker = Thread {
            Log.i(TAG, "Worker thread started")
            while (running) {
                try {
                    Thread.sleep(TICK_MS)
                } catch (e: InterruptedException) {
                    break
                }
                if (!running) break
                val progress = dbHelper.addProduction(
                    buildPower = 10, gold = 5, elixir = 5
                )
                val text = "Gold ${progress.gold} · Elixir ${progress.elixir} · " +
                    "Build Power ${progress.buildPower}"
                updateNotification(text)
                Log.d(TAG, "Tick: $text")
            }
            Log.i(TAG, "Worker thread stopped")
        }.also { it.start() }
    }

    private fun stopProduction() {
        running = false
        worker?.interrupt()
        worker = null
        Log.i(TAG, "Production stopped")
    }

    override fun onDestroy() {
        stopProduction()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.production_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.production_channel_description)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun buildNotification(text: String): Notification {
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        return builder
            .setContentTitle(getString(R.string.production_notification_title))
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .build()
    }

    private fun updateNotification(text: String) {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, buildNotification(text))
    }
}
