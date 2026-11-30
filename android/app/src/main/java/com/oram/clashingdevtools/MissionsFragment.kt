package com.oram.clashingdevtools

import android.os.Bundle
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TableLayout
import android.widget.TableRow
import android.widget.TextView
import androidx.fragment.app.Fragment
import com.oram.clashingdevtools.data.GameProgressDbHelper

/**
 * Missions tab: the eight daily missions in a TableLayout (syllabus
 * items 4 and 6 — table layout + SQLite). Rows are built in code from
 * the database so progress survives app restarts.
 */
class MissionsFragment : Fragment() {

    companion object {
        private const val TAG = "CDT:Missions"
    }

    private lateinit var dbHelper: GameProgressDbHelper

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        return inflater.inflate(R.layout.fragment_missions, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        dbHelper = GameProgressDbHelper(requireContext())
        val table = view.findViewById<TableLayout>(R.id.missions_table)
        val missions = dbHelper.getMissions()
        Log.i(TAG, "Showing ${missions.size} missions from SQLite")

        for (mission in missions) {
            val row = TableRow(requireContext())
            val title = TextView(requireContext()).apply {
                text = mission.title
                textSize = 16f
                setPadding(8, 12, 8, 12)
            }
            val progress = TextView(requireContext()).apply {
                text = "${mission.progress} / ${mission.target}"
                textSize = 16f
                setPadding(8, 12, 8, 12)
            }
            row.addView(title)
            row.addView(progress)
            table.addView(row)
        }
    }
}
