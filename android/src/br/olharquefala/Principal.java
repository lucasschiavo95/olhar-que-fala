package br.olharquefala;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Mostra as telas (pasta web/) e empresta ao aplicativo a câmera, a voz e o volume do celular. */
public class Principal extends Activity {
    // Endereço reservado pelo Android para arquivos do próprio aplicativo; nunca vai à internet.
    private static final String CASA = "appassets.androidplatform.net";
    private static final int PEDIDO_CAMERA = 1;
    private static final int WEBVIEW_MINIMO = 92;

    // Marca que a tela caiu (celular sem memória, por exemplo) para voltar direto ao uso.
    private static boolean retomar = false;
    private static int quedas = 0;
    private static long ultimaQueda = 0;

    private WebView web;
    private TextToSpeech voz;
    private volatile String situacaoDaVoz = "carregando";
    private PermissionRequest pedidoDaPagina;
    private int recusas = 0;
    private int volumeAntes = -1;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        prepararVoz();

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Ponte(), "Nativo");
        web.setWebViewClient(new ArquivosDoAplicativo());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest pedido) { pedirCamera(pedido); }
        });
        setContentView(web);
        if (webViewAntigo()) avisarWebViewAntigo();
        else web.loadUrl("https://" + CASA + "/index.html" + (retomar ? "#retomar" : ""));
        retomar = false;
    }

    /* ----- arquivos ----- */

    private class ArquivosDoAplicativo extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            return !CASA.equals(q.getUrl().getHost());
        }

        /** Sem isto o Android fecharia o aplicativo e a pessoa ficaria sem voz. */
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            long agora = SystemClock.elapsedRealtime();
            quedas = agora - ultimaQueda < 60000 ? quedas + 1 : 1;
            ultimaQueda = agora;
            retomar = true;
            mudarVolume(false);
            if (quedas > 3) avisarWebViewAntigo(); // caindo sem parar: não adianta insistir
            else recreate();
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            String esquema = u.getScheme();
            if ("data".equals(esquema) || "blob".equals(esquema)) return null;
            if (CASA.equals(u.getHost()) && u.getPath() != null) {
                String caminho = u.getPath().substring(1);
                try {
                    Map<String, String> cab = Collections.singletonMap("Cache-Control", "no-cache");
                    return new WebResourceResponse(tipo(caminho), null, 200, "OK", cab, getAssets().open(caminho));
                } catch (IOException e) { /* cai no "não existe" abaixo */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Nao existe",
                    new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String tipo(String c) {
        if (c.endsWith(".html")) return "text/html";
        if (c.endsWith(".js") || c.endsWith(".mjs")) return "text/javascript";
        if (c.endsWith(".css")) return "text/css";
        if (c.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    /* ----- câmera ----- */

    private void pedirCamera(PermissionRequest pedido) {
        boolean soCamera = CASA.equals(pedido.getOrigin().getHost()) && pedido.getResources().length == 1
                && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(pedido.getResources()[0]);
        if (!soCamera) { pedido.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            pedido.grant(pedido.getResources());
            return;
        }
        pedidoDaPagina = pedido;
        requestPermissions(new String[]{Manifest.permission.CAMERA}, PEDIDO_CAMERA);
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] quais, int[] respostas) {
        if (codigo != PEDIDO_CAMERA || pedidoDaPagina == null) return;
        PermissionRequest pedido = pedidoDaPagina;
        pedidoDaPagina = null;
        if (respostas.length > 0 && respostas[0] == PackageManager.PERMISSION_GRANTED) {
            pedido.grant(pedido.getResources());
            return;
        }
        pedido.deny();
        // Depois de duas recusas o Android para de perguntar: leva direto à tela de permissões.
        if (++recusas >= 2 && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) {
            Toast.makeText(this, "Toque em Permissões e ligue a Câmera", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getPackageName(), null)));
        }
    }

    /* ----- voz ----- */

    private void prepararVoz() {
        voz = new TextToSpeech(this, resultado -> {
            if (resultado != TextToSpeech.SUCCESS) { situacaoDaVoz = "sem_portugues"; return; }
            int r = voz.setLanguage(new Locale("pt", "BR"));
            if (r < TextToSpeech.LANG_AVAILABLE) r = voz.setLanguage(new Locale("pt"));
            voz.setSpeechRate(0.95f);
            situacaoDaVoz = r < TextToSpeech.LANG_AVAILABLE ? "sem_portugues" : "ok";
        });
        voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { avisar(id); }
            @Override public void onError(String id) { avisar(id); }
            private void avisar(String id) {
                runOnUiThread(() -> web.evaluateJavascript("window.__falou('" + id + "')", null));
            }
        });
    }

    /** O que as telas podem pedir ao celular. */
    private class Ponte {
        @JavascriptInterface
        public void falar(String texto, String id) {
            if (id == null || !id.matches("\\d+")) return;
            voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, id);
        }

        @JavascriptInterface
        public void calar() { voz.stop(); }

        @JavascriptInterface
        public String situacaoDaVoz() { return situacaoDaVoz; }

        @JavascriptInterface
        public void volumeMaximo() { runOnUiThread(() -> mudarVolume(true)); }

        @JavascriptInterface
        public void volumeNormal() { runOnUiThread(() -> mudarVolume(false)); }

        @JavascriptInterface
        public void travarGiro(boolean travar) {
            runOnUiThread(() -> setRequestedOrientation(travar
                    ? ActivityInfo.SCREEN_ORIENTATION_LOCKED : ActivityInfo.SCREEN_ORIENTATION_FULL_USER));
        }
    }

    private void mudarVolume(boolean maximo) {
        AudioManager som = (AudioManager) getSystemService(AUDIO_SERVICE);
        try {
            if (maximo) {
                if (volumeAntes < 0) volumeAntes = som.getStreamVolume(AudioManager.STREAM_MUSIC);
                som.setStreamVolume(AudioManager.STREAM_MUSIC, som.getStreamMaxVolume(AudioManager.STREAM_MUSIC), 0);
            } else if (volumeAntes >= 0) {
                som.setStreamVolume(AudioManager.STREAM_MUSIC, volumeAntes, 0);
                volumeAntes = -1;
            }
        } catch (SecurityException e) { /* modo "não perturbe": toca no volume atual */ }
    }

    /* ----- navegador interno velho demais ----- */

    private boolean webViewAntigo() {
        if (Build.VERSION.SDK_INT < 26) return false;
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || p.versionName == null) return false;
        try { return Integer.parseInt(p.versionName.split("\\.")[0]) < WEBVIEW_MINIMO; }
        catch (NumberFormatException e) { return false; }
    }

    private void avisarWebViewAntigo() {
        new AlertDialog.Builder(this)
                .setTitle("Falta uma atualização")
                .setMessage("Abra a Play Store, procure “Android System WebView”, atualize e abra o aplicativo de novo.")
                .setPositiveButton("Entendi", (d, i) -> finish())
                .setCancelable(false).show();
    }

    /* ----- vida do aplicativo ----- */

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__voltar ? window.__voltar() : false", r -> { if (!"true".equals(r)) finish(); });
    }

    @Override protected void onPause() { mudarVolume(false); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() {
        voz.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
