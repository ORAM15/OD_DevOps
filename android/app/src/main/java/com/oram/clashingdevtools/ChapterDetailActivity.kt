package com.oram.clashingdevtools

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.oram.clashingdevtools.data.CHAPTERS
import com.oram.clashingdevtools.data.GameProgressDbHelper

/**
 * Chapter detail screen, opened by an explicit Intent from LearnFragment.
 *
 * Syllabus coverage (item 5, Intent class):
 * - Explicit Intent in: chapter id arrives as an extra.
 * - Explicit Intent out: "Open in village" returns to MainActivity's
 *   Village tab with an extra naming the tab.
 * - Implicit Intent out: "Share progress" uses ACTION_SEND so the user
 *   picks any sharing app.
 * Marking a chapter complete writes to SQLite (item 6).
 */
class ChapterDetailActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "CDT:Chapter"
        const val EXTRA_CHAPTER_ID = "chapter_id"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_chapter_detail)

        val chapterId = intent.getStringExtra(EXTRA_CHAPTER_ID)
        val chapter = CHAPTERS.firstOrNull { it.id == chapterId }
        if (chapter == null) {
            Log.w(TAG, "Unknown chapter id: $chapterId")
            finish()
            return
        }
        Log.i(TAG, "Showing chapter: ${chapter.id}")

        findViewById<TextView>(R.id.detail_title).text = chapter.title
        findViewById<TextView>(R.id.detail_topic).text = chapter.topic
        findViewById<TextView>(R.id.detail_summary).text = chapter.summary
        findViewById<TextView>(R.id.detail_objectives).text = chapter.objectives

        val dbHelper = GameProgressDbHelper(this)
        val completeButton = findViewById<Button>(R.id.button_complete)
        val refreshCompleteState = {
            completeButton.isEnabled = !dbHelper.isChapterCompleted(chapter.id)
            completeButton.text = if (dbHelper.isChapterCompleted(chapter.id)) {
                getString(R.string.chapter_completed)
            } else {
                getString(R.string.mark_complete)
            }
        }
        refreshCompleteState()
        completeButton.setOnClickListener {
            dbHelper.markChapterCompleted(chapter.id)
            refreshCompleteState()
        }

        findViewById<Button>(R.id.button_open_village).setOnClickListener {
            val intent = Intent(this, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_OPEN_TAB, MainActivity.TAB_VILLAGE)
                addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            startActivity(intent)
        }

        findViewById<Button>(R.id.button_share).setOnClickListener {
            val text = getString(
                R.string.share_text, chapter.title, getString(R.string.app_name)
            )
            val share = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, text)
            }
            startActivity(Intent.createChooser(share, getString(R.string.share_chooser_title)))
        }
    }
}
