package com.oram.clashingdevtools

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import com.oram.clashingdevtools.data.GameProgressDbHelper
import com.oram.clashingdevtools.service.ProductionService

/**
 * Profile tab: player totals in a GridLayout (syllabus item 4) plus
 * controls for the ProductionService and the notification permission
 * status (syllabus items 7 and 8).
 */
class ProfileFragment : Fragment() {

    private lateinit var dbHelper: GameProgressDbHelper

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        return inflater.inflate(R.layout.fragment_profile, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        dbHelper = GameProgressDbHelper(requireContext())
        refreshTotals(view)
        refreshPermissionStatus(view)

        view.findViewById<Button>(R.id.button_start_service).setOnClickListener {
            val intent = Intent(requireContext(), ProductionService::class.java).apply {
                action = ProductionService.ACTION_START
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                requireContext().startForegroundService(intent)
            } else {
                requireContext().startService(intent)
            }
            view.findViewById<TextView>(R.id.service_status)
                .text = getString(R.string.service_running)
        }

        view.findViewById<Button>(R.id.button_stop_service).setOnClickListener {
            val intent = Intent(requireContext(), ProductionService::class.java).apply {
                action = ProductionService.ACTION_STOP
            }
            requireContext().startService(intent)
            view.findViewById<TextView>(R.id.service_status)
                .text = getString(R.string.service_stopped)
        }

        view.findViewById<Button>(R.id.button_refresh).setOnClickListener {
            refreshTotals(view)
        }
    }

    private fun refreshTotals(view: View) {
        val progress = dbHelper.getPlayerProgress()
        view.findViewById<TextView>(R.id.value_build_power).text = "${progress.buildPower}"
        view.findViewById<TextView>(R.id.value_gold).text = "${progress.gold}"
        view.findViewById<TextView>(R.id.value_elixir).text = "${progress.elixir}"
        view.findViewById<TextView>(R.id.value_data).text = "${progress.data}"
        view.findViewById<TextView>(R.id.value_xp).text = "${progress.xp}"
    }

    private fun refreshPermissionStatus(view: View) {
        val status = view.findViewById<TextView>(R.id.permission_status)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            status.text = getString(R.string.permission_not_needed)
            return
        }
        val granted = ContextCompat.checkSelfPermission(
            requireContext(), Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        status.text = if (granted) {
            getString(R.string.permission_granted)
        } else {
            getString(R.string.permission_not_granted)
        }
    }
}
