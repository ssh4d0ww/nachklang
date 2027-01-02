package fake

import android.app.Activity
import android.app.Service
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.util.Log
import android.widget.TextView

class Question : Activity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        setContentView(TextView(this).apply { text = "Do you allow this app?"; textSize = 30f; setPadding(80, 400, 80, 80) })
    }
}

class Silent : Service() {
    private val ear: Messenger = Messenger(object : Handler(Looper.getMainLooper()) {
        override fun handleMessage(m: Message) {
            val text = m.data.getByteArray("MESSAGE_BODY")?.decodeToString()
            Log.i("StandIn", "heard ${text ?: "a knock"}")
            if (text == null) m.replyTo.send(Message.obtain(null, 1).apply { replyTo = shareEar() })
            // the real one asks here, and if it cannot, nothing ever happens again
            else startActivity(Intent(this@Silent, Question::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    })

    private fun shareEar() = ear

    override fun onBind(by: Intent) = ear.binder

    override fun onUnbind(by: Intent): Boolean {
        Log.i("StandIn", "let go")
        return false
    }
}
