package com.oram.clashingdevtools

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import com.google.android.material.bottomnavigation.BottomNavigationView
import com.oram.clashingdevtools.data.GameProgressDbHelper

/**
 * Single-activity host for the four native screens.
 *
 * Syllabus coverage:
 * - Fragments + bottom navigation (item 5, Fragment class).
 * - Runtime permission request for POST_NOTIFICATIONS (item 8).
 * - Logcat tags "CDT:Main" (item 9).
 *
 * The 3D village itself lives in VillageFragment's WebView; the other
 * three tabs are fully native and read/write the SQLite database.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "CDT:Main"
        const val EXTRA_OPEN_TAB = "open_tab"
        const val TAB_VILLAGE = "village"
    }

    private lateinit var dbHelper: GameProgressDbHelper

    /** Runtime permission launcher for POST_NOTIFICATIONS (Android 13+). */
    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                Log.i(TAG, "POST_NOTIFICATIONS granted")
                Toast.makeText(this, R.string.permission_granted, Toast.LENGTH_SHORT).show()
            } else {
                Log.w(TAG, "POST_NOTIFICATIONS denied; service runs without notifications")
                Toast.makeText(this, R.string.permission_denied, Toast.LENGTH_SHORT).show()
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        dbHelper = GameProgressDbHelper(this)
        Log.i(TAG, "MainActivity created; database ready")

        val bottomNav = findViewById<BottomNavigationView>(R.id.bottom_nav)
        bottomNav.setOnItemSelectedListener { item ->
            when (item.itemId) {
                R.id.nav_village -> showFragment(VillageFragment())
                R.id.nav_learn -> showFragment(LearnFragment())
                R.id.nav_missions -> showFragment(MissionsFragment())
                R.id.nav_profile -> showFragment(ProfileFragment())
                else -> false
            }
        }

        if (savedInstanceState == null) {
            val startTab = intent.getStringExtra(EXTRA_OPEN_TAB) ?: TAB_VILLAGE
            if (startTab == TAB_VILLAGE) {
                bottomNav.selectedItemId = R.id.nav_village
            } else {
                showFragment(VillageFragment())
            }
        }

        requestNotificationPermissionIfNeeded()
    }

    private fun showFragment(fragment: Fragment): Boolean {
        supportFragmentManager.beginTransaction()
            .replace(R.id.nav_host_fragment, fragment)
            .commit()
        return true
    }

    /** Asks for POST_NOTIFICATIONS once, only on Android 13+. */
    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val granted = ContextCompat.checkSelfPermission(
            this, Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            Log.i(TAG, "Requesting POST_NOTIFICATIONS permission")
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    /** Lets VillageFragment's WebView go back before the activity finishes. */
    override fun onBackPressed() {
        val fragment = supportFragmentManager.findFragmentById(R.id.nav_host_fragment)
        if (fragment is VillageFragment && fragment.goBack()) return
        super.onBackPressed()
    }
}
