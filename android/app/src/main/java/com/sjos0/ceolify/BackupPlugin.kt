package com.sjos0.ceolify

import android.app.Activity
import android.content.Intent
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

// Backup pelo seletor de arquivos do Android (inclui o Google Drive), sem login no app.
@CapacitorPlugin(name = "Backup")
class BackupPlugin : Plugin() {

    @PluginMethod
    fun exportBackup(call: PluginCall) {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "ceolify-backup.json"))
        startActivityForResult(call, intent, "onExport")
    }

    @PluginMethod
    fun importBackup(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
        startActivityForResult(call, intent, "onImport")
    }

    @ActivityCallback
    private fun onExport(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) return call.reject("Backup cancelado.")
        try {
            context.contentResolver.openOutputStream(uri, "wt")!!.use {
                it.write(call.getString("data", "{}")!!.toByteArray())
            }
            call.resolve()
        } catch (e: Exception) {
            call.reject("Falha ao salvar o backup.", e)
        }
    }

    @ActivityCallback
    private fun onImport(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) return call.reject("Restauração cancelada.")
        try {
            val text = context.contentResolver.openInputStream(uri)!!.bufferedReader().use { it.readText() }
            call.resolve(JSObject().put("data", text))
        } catch (e: Exception) {
            call.reject("Falha ao ler o backup.", e)
        }
    }
}
