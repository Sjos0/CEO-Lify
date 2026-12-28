package com.sjos0.ceolify

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

// Atualização dentro do app: baixa o APK do release e chama o instalador do Android.
// O Android só instala por cima se o pacote e a assinatura forem os mesmos.
@CapacitorPlugin(name = "Update")
class UpdatePlugin : Plugin() {

    private val apk get() = File(context.cacheDir, "update.apk")

    @PluginMethod
    fun download(call: PluginCall) {
        val url = call.getString("url")
        if (url == null || !url.startsWith("https://github.com/Sjos0/", ignoreCase = true)) {
            return call.reject("Endereço de atualização inválido.")
        }
        thread {
            val parcial = File(context.cacheDir, "update.part")
            var conexao: HttpURLConnection? = null
            try {
                conexao = URL(url).openConnection() as HttpURLConnection
                conexao.connectTimeout = 20000
                conexao.readTimeout = 30000
                if (conexao.responseCode != 200) throw Exception("HTTP ${conexao.responseCode}")
                val total = conexao.contentLengthLong
                var lido = 0L
                var ultimo = -1
                conexao.inputStream.use { entrada ->
                    parcial.outputStream().use { saida ->
                        val buffer = ByteArray(32 * 1024)
                        while (true) {
                            val n = entrada.read(buffer)
                            if (n < 0) break
                            saida.write(buffer, 0, n)
                            lido += n
                            val p = if (total > 0) (lido * 100 / total).toInt() else 0
                            if (p != ultimo) {
                                ultimo = p
                                notifyListeners("progress", JSObject().put("percent", p))
                            }
                        }
                    }
                }
                if (total > 0 && lido != total) throw Exception("download incompleto")
                apk.delete()
                if (!parcial.renameTo(apk)) throw Exception("não foi possível salvar")
                call.resolve()
            } catch (e: Exception) {
                parcial.delete()
                call.reject("Falha no download: ${e.message}")
            } finally {
                conexao?.disconnect()
            }
        }
    }

    private fun podeInstalar() =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()

    @PluginMethod
    fun install(call: PluginCall) {
        if (!apk.exists()) return call.reject("Baixe a atualização primeiro.")
        if (podeInstalar()) return abrirInstalador(call)
        val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
        startActivityForResult(call, intent, "onPermissao")
    }

    @ActivityCallback
    private fun onPermissao(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (podeInstalar()) abrirInstalador(call)
        else call.reject("Permita instalar apps desta fonte e toque em Instalar.")
    }

    private fun abrirInstalador(call: PluginCall) {
        try {
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", apk)
            val intent = Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            call.resolve()
        } catch (e: Exception) {
            call.reject("Não foi possível abrir o instalador: ${e.message}")
        }
    }
}
