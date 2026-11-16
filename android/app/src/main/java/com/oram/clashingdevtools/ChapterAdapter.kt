package com.oram.clashingdevtools

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import com.oram.clashingdevtools.data.Chapter

/** RecyclerView adapter for the chapter list in LearnFragment. */
class ChapterAdapter(
    private val chapters: List<Chapter>,
    private val onClick: (Chapter) -> Unit
) : RecyclerView.Adapter<ChapterAdapter.ChapterViewHolder>() {

    class ChapterViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
        val title: TextView = itemView.findViewById(R.id.chapter_title)
        val topic: TextView = itemView.findViewById(R.id.chapter_topic)
        val summary: TextView = itemView.findViewById(R.id.chapter_summary)
        val badge: TextView = itemView.findViewById(R.id.chapter_badge)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ChapterViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_chapter, parent, false)
        return ChapterViewHolder(view)
    }

    override fun onBindViewHolder(holder: ChapterViewHolder, position: Int) {
        val chapter = chapters[position]
        holder.title.text = chapter.title
        holder.topic.text = chapter.topic
        holder.summary.text = chapter.summary
        holder.badge.text = if (chapter.isPreview) {
            holder.itemView.context.getString(R.string.badge_preview)
        } else {
            holder.itemView.context.getString(R.string.badge_playable)
        }
        holder.itemView.setOnClickListener { onClick(chapter) }
    }

    override fun getItemCount(): Int = chapters.size
}
