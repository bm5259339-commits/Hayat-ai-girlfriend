package com.hayat.assistant

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * Quick Settings Tile so the user can toggle/launch HAYAT with one tap
 * without any background permission bypass.
 */
class HayatQuickTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        qsTile?.apply {
            if (state != Tile.STATE_ACTIVE && state != Tile.STATE_INACTIVE) {
                state = Tile.STATE_INACTIVE
            }
            label = "HAYAT AI"
            updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        val tile = qsTile ?: return
        val nextActive = tile.state != Tile.STATE_ACTIVE
        tile.state = if (nextActive) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.label = if (nextActive) "HAYAT On" else "HAYAT AI"
        tile.updateTile()

        if (nextActive) {
            val launchIntent = Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            if (Build.VERSION.SDK_INT >= 34) {
                val pendingIntent = PendingIntent.getActivity(
                    this,
                    0,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                startActivityAndCollapse(pendingIntent)
            } else {
                @Suppress("DEPRECATION")
                startActivityAndCollapse(launchIntent)
            }
        }
    }
}
