package com.oram.clashingdevtools

import android.os.Bundle
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.fragment.app.Fragment

/**
 * The 3D village, hosted in a WebView.
 *
 * The game is the web production build bundled into the APK by the
 * `copyWebGame` Gradle task (see app/build.gradle.kts), loaded from
 * file:///android_asset/game/index.html. It runs in local demo mode:
 * no Google sign-in is attempted inside the app, and the village save
 * lives in the WebView's DOM storage. The Express pipeline simulation
 * is not running in the app, so the pipeline lights stay hidden — the
 * web game already handles that case gracefully.
 *
 * First launch shows the web game's entry screen after a short
 * "Connecting…" wait (its Firebase check times out offline); tap
 * "Play local demo" to enter the village.
 */
class VillageFragment : Fragment() {

    companion object {
        private const val TAG = "CDT:Village"
        private const val GAME_URL = "file:///android_asset/game/index.html"
    }

    private var webView: WebView? = null

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        return inflater.inflate(R.layout.fragment_village, container, false)
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        val webView = view.findViewById<WebView>(R.id.village_webview)
        this.webView = webView
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = true
        webView.webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView?,
                errorCode: Int,
                description: String?,
                failingUrl: String?
            ) {
                Log.e(TAG, "WebView error $errorCode: $description ($failingUrl)")
                Toast.makeText(
                    requireContext(),
                    getString(R.string.village_load_error),
                    Toast.LENGTH_LONG
                ).show()
            }
        }
        webView.webChromeClient = WebChromeClient()
        Log.i(TAG, "Loading bundled village from assets")
        webView.loadUrl(GAME_URL)
    }

    /** Returns true when the WebView consumed the back press. */
    fun goBack(): Boolean {
        val webView = webView ?: return false
        return if (webView.canGoBack()) {
            webView.goBack()
            true
        } else {
            false
        }
    }

    override fun onDestroyView() {
        webView?.destroy()
        webView = null
        super.onDestroyView()
    }
}
