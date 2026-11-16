package com.oram.clashingdevtools

import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.fragment.app.Fragment
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.oram.clashingdevtools.data.CHAPTERS

/**
 * Learn tab: a native list of the four DevOps chapters.
 * Tapping a chapter opens ChapterDetailActivity with an explicit Intent
 * carrying the chapter id as an extra (syllabus item 5).
 */
class LearnFragment : Fragment() {

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        return inflater.inflate(R.layout.fragment_learn, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        val recycler = view.findViewById<RecyclerView>(R.id.chapter_list)
        recycler.layoutManager = LinearLayoutManager(requireContext())
        recycler.adapter = ChapterAdapter(CHAPTERS) { chapter ->
            val intent = Intent(requireContext(), ChapterDetailActivity::class.java).apply {
                putExtra(ChapterDetailActivity.EXTRA_CHAPTER_ID, chapter.id)
            }
            startActivity(intent)
        }
    }
}
