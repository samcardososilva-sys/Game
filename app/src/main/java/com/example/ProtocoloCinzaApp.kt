package com.example

import android.app.Application
import com.example.data.db.DossierDatabase

class ProtocoloCinzaApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Pre-warm Room singleton reference lazily without blocking main thread
        DossierDatabase.getInstance(this)
    }
}
