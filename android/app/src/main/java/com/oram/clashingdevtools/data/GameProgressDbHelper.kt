package com.oram.clashingdevtools.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.util.Log

/**
 * SQLite storage for the native Android screens (syllabus item 6).
 *
 * Tables:
 * - player_progress: one row (id = 1) with the player's totals.
 * - missions: one row per daily mission with progress and claimed flag.
 * - chapters: one row per completed chapter.
 *
 * NOTE: this is the *native* progress store for the Learn / Missions /
 * Profile tabs. The WebView village keeps its own save in the browser's
 * localStorage (the web game's save schema v9); the two stores are not
 * synced — the report and demo say so explicitly.
 */
class GameProgressDbHelper(context: Context) :
    SQLiteOpenHelper(context, DATABASE_NAME, null, DATABASE_VERSION) {

    companion object {
        private const val TAG = "CDT:DB"
        const val DATABASE_NAME = "clashing_devtools.db"
        const val DATABASE_VERSION = 1
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE player_progress (" +
                "id INTEGER PRIMARY KEY, " +
                "build_power INTEGER NOT NULL, " +
                "gold INTEGER NOT NULL, " +
                "elixir INTEGER NOT NULL, " +
                "data INTEGER NOT NULL, " +
                "xp INTEGER NOT NULL)"
        )
        db.execSQL(
            "CREATE TABLE missions (" +
                "id TEXT PRIMARY KEY, " +
                "title TEXT NOT NULL, " +
                "progress INTEGER NOT NULL, " +
                "target INTEGER NOT NULL, " +
                "claimed INTEGER NOT NULL)"
        )
        db.execSQL(
            "CREATE TABLE chapters (" +
                "id TEXT PRIMARY KEY, " +
                "completed INTEGER NOT NULL)"
        )

        // Seed: same starting totals as the web game's new-village state.
        val start = ContentValues().apply {
            put("id", 1)
            put("build_power", 500)
            put("gold", 400)
            put("elixir", 300)
            put("data", 0)
            put("xp", 0)
        }
        db.insert("player_progress", null, start)

        for (mission in DAILY_MISSIONS) {
            val row = ContentValues().apply {
                put("id", mission.id)
                put("title", mission.title)
                put("progress", 0)
                put("target", mission.target)
                put("claimed", 0)
            }
            db.insert("missions", null, row)
        }
        Log.i(TAG, "Database created and seeded")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Version 1 is the first release; keep the data on future upgrades
        // by migrating here instead of dropping tables.
        Log.i(TAG, "onUpgrade $oldVersion -> $newVersion (no migration yet)")
    }

    fun getPlayerProgress(): PlayerProgress {
        readableDatabase.query(
            "player_progress", null, "id = 1", null, null, null, null
        ).use { cursor ->
            cursor.moveToFirst()
            return PlayerProgress(
                buildPower = cursor.getInt(cursor.getColumnIndexOrThrow("build_power")),
                gold = cursor.getInt(cursor.getColumnIndexOrThrow("gold")),
                elixir = cursor.getInt(cursor.getColumnIndexOrThrow("elixir")),
                data = cursor.getInt(cursor.getColumnIndexOrThrow("data")),
                xp = cursor.getInt(cursor.getColumnIndexOrThrow("xp"))
            )
        }
    }

    /** Adds deltas to the totals and returns the new values. */
    fun addProduction(buildPower: Int, gold: Int, elixir: Int): PlayerProgress {
        val current = getPlayerProgress()
        val values = ContentValues().apply {
            put("build_power", current.buildPower + buildPower)
            put("gold", current.gold + gold)
            put("elixir", current.elixir + elixir)
        }
        writableDatabase.update("player_progress", values, "id = 1", null)
        Log.d(TAG, "Production added: +$buildPower BP, +$gold gold, +$elixir elixir")
        return getPlayerProgress()
    }

    fun getMissions(): List<Mission> {
        val result = mutableListOf<Mission>()
        readableDatabase.query(
            "missions", null, null, null, null, null, "id ASC"
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result.add(
                    Mission(
                        id = cursor.getString(cursor.getColumnIndexOrThrow("id")),
                        title = cursor.getString(cursor.getColumnIndexOrThrow("title")),
                        progress = cursor.getInt(cursor.getColumnIndexOrThrow("progress")),
                        target = cursor.getInt(cursor.getColumnIndexOrThrow("target")),
                        claimed = cursor.getInt(cursor.getColumnIndexOrThrow("claimed")) == 1
                    )
                )
            }
        }
        return result
    }

    fun updateMissionProgress(id: String, progress: Int) {
        val values = ContentValues().apply { put("progress", progress) }
        writableDatabase.update("missions", values, "id = ?", arrayOf(id))
    }

    fun markChapterCompleted(id: String) {
        val values = ContentValues().apply {
            put("id", id)
            put("completed", 1)
        }
        writableDatabase.insertWithOnConflict(
            "chapters", null, values, SQLiteDatabase.CONFLICT_REPLACE
        )
        Log.i(TAG, "Chapter completed: $id")
    }

    fun isChapterCompleted(id: String): Boolean {
        readableDatabase.query(
            "chapters", arrayOf("completed"), "id = ?", arrayOf(id), null, null, null
        ).use { cursor ->
            return cursor.moveToFirst() &&
                cursor.getInt(cursor.getColumnIndexOrThrow("completed")) == 1
        }
    }
}
