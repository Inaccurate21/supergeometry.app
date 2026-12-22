package app.supergeometry.android;

import android.app.Activity;
import android.webkit.PermissionRequest;
import android.content.pm.PackageManager;
import android.Manifest;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.database.Cursor;
import android.provider.OpenableColumns;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayDeque;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.MotionEvent;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import android.os.Handler;
import android.os.Looper;

import com.samsung.android.sdk.penremote.AirMotionEvent;
import com.samsung.android.sdk.penremote.ButtonEvent;
import com.samsung.android.sdk.penremote.SpenRemote;
import com.samsung.android.sdk.penremote.SpenUnit;
import com.samsung.android.sdk.penremote.SpenUnitManager;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;

/**
 * superGeometry.app in a window of its own. The page is the site's (so it
 * updates with every deploy, and works offline once Offline mode stored it);
 * this adds what a browser here doesn't give the page:
 * - a pen hovering over the screen (an S Pen): passed on to the page as the
 *   pen's pointer moves, so snap marks show before it touches;
 * - exported files saved into Downloads;
 * - sharing text (a diagnostic report), and facts about the device for it.
 */
public class MainActivity extends Activity {
    static final String HOME = "https://exquisite-eclair-ef47bf.netlify.app/";
    private static final int PICK_FILE = 1;
    /** The system's "Save as" window for a file the page made (an export, a project). */
    private static final int SAVE_FILE = 2;
    /** The file waiting for its place: name, type, bytes. */
    private String saveName;
    private String saveMime;
    private byte[] saveBytes;

    /** The page's wait for the camera, while the system asks. */
    private PermissionRequest cameraRequest;
    private static final int CAMERA_ASK = 7;

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code != CAMERA_ASK || cameraRequest == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            cameraRequest.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        else cameraRequest.deny();
        cameraRequest = null;
    }

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private long lastBack;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new PenWebView(this);
        setContentView(web);
        // Full screen takes the strip by the camera too (it stayed black): the page keeps its buttons clear of it.
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(lp);
        web.setOnApplyWindowInsetsListener((v, insets) -> {
            sendInsets(insets);
            return v.onApplyWindowInsets(insets);
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " SuperGeometryAndroid/" + versionName());
        CookieManager.getInstance().setAcceptCookie(true);

        web.addJavascriptInterface(new Bridge(), "SGAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (Uri.parse(HOME).getHost().equals(u.getHost())) return false;
                // A redirect on the way to the app (a sign-in the site asks for first) stays in the app;
                // only a link tapped to another site (help pages, support links, Reddit) opens in the browser.
                if (!req.hasGesture() || req.isRedirect()) {
                    report("info", "stays in the app: " + u);
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException e) {
                    toast("No app can open " + u);
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript("window.sgFilesWaiting && window.sgFilesWaiting()", null);
                WindowInsets wi = view.getRootWindowInsets();
                if (wi != null) sendInsets(wi);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                String why = String.valueOf(err.getDescription());
                view.loadDataWithBaseURL(HOME, offlinePage(why), "text/html", "utf-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // The page asks for the camera (a QR code scanned: pairing, a project received): the system's own
            // question first, then the page gets it. Nothing but the camera is ever given.
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean camera = false;
                    for (String r : request.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) camera = true;
                    if (!camera) {
                        request.deny();
                        return;
                    }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
                        return;
                    }
                    cameraRequest = request;
                    requestPermissions(new String[] { Manifest.permission.CAMERA }, CAMERA_ASK);
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(Intent.createChooser(i, null), PICK_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        // Links to files on the site (the APK itself): the system's downloader.
        web.setDownloadListener((url, ua, disposition, mime, length) -> {
            if (!url.startsWith("http")) return;
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            String name = url.endsWith(".apk") ? "supergeometry.apk" : Uri.parse(url).getLastPathSegment();
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setMimeType(mime);
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
            toast("Pobieranie: " + name);
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
        takeIntent(getIntent());
        applyFullscreen();
    }

    // ------------------------------------------------------------ fullscreen

    private boolean fullscreen() {
        return getPreferences(MODE_PRIVATE).getBoolean("fullscreen", true);
    }

    /** Full screen: no status bar, no navigation bar (a swipe from an edge shows them for a moment). */
    void applyFullscreen() {
        boolean on = fullscreen();
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(!on);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                if (on) {
                    c.hide(WindowInsets.Type.systemBars());
                    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                } else c.show(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(on
                    ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    : View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    /** Where the camera's cutout is (in full screen): the page keeps clear of it. In the view's pixels, with its width. */
    void sendInsets(WindowInsets wi) {
        int t = 0, l = 0, r = 0, b = 0;
        // The camera's hole at the top edge (in full screen): the page leaves a gap in its top bar there.
        int hl = -1, ht = 0, hr = -1, hb = 0;
        DisplayCutout dc = wi.getDisplayCutout();
        if (fullscreen() && dc != null) {
            t = dc.getSafeInsetTop();
            l = dc.getSafeInsetLeft();
            r = dc.getSafeInsetRight();
            b = dc.getSafeInsetBottom();
            for (android.graphics.Rect box : dc.getBoundingRects()) {
                if (box.top <= 0 && box.bottom < web.getHeight() / 3) {
                    hl = box.left;
                    ht = box.top;
                    hr = box.right;
                    hb = box.bottom;
                }
            }
        }
        String js = "window.sgNativeInsets&&sgNativeInsets(" + t + "," + l + "," + r + "," + b + "," + web.getWidth() + "," + hl + "," + ht + "," + hr + "," + hb + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) applyFullscreen();
    }

    private String offlinePage(String why) {
        return "<!doctype html><meta name=viewport content='width=device-width'>"
                + "<body style='background:#1f2125;color:#e8e9ec;font:16px system-ui;padding:24px'>"
                + "<h2>Brak połączenia</h2><p>Aplikacja nie mogła wczytać strony (" + why.replace("<", "") + ").</p>"
                + "<p>Po pierwszym uruchomieniu z internetem włącz <b>Więcej → Tryb offline</b>: wtedy działa też bez połączenia.</p>"
                + "<p><button onclick=\"location.replace('" + HOME + "')\" style='font:inherit;padding:10px 18px'>Spróbuj ponownie</button></p></body>";
    }

    /** Into Downloads (no "Save as" window on this device). */
    /** The file opened in another app (most slicers take a file so, not sent). */
    static Intent viewIntent(Uri uri, String type) {
        Intent v = new Intent(Intent.ACTION_VIEW);
        v.setDataAndType(uri, type);
        v.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return v;
    }

    void toDownloads(String name, String mime, byte[] bytes) {
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, mime);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new Exception("no place in Downloads");
            try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                os.write(bytes);
            }
            toast("Zapisano w Pobranych: " + name);
        } catch (Exception e) {
            toast("Nie udało się zapisać: " + e.getMessage());
            report("error", "saveFile " + name + ": " + e);
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == SAVE_FILE) {
            byte[] bytes = saveBytes;
            String name = saveName;
            saveBytes = null;
            if (bytes == null) return;
            if (result != RESULT_OK || data == null || data.getData() == null) {
                toast("Nie zapisano: " + name);
                return;
            }
            try (OutputStream os = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (os == null) throw new Exception("no place to write");
                os.write(bytes);
                Uri uri = data.getData();
                String shown = nameOf(uri);
                toast("Zapisano: " + shown);
                // (Kept: File > Save writes over it from now on, after a restart too.)
                try {
                    getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                } catch (Exception ignored) {
                }
                String js = "window.sgSavedAt&&sgSavedAt(" + org.json.JSONObject.quote(uri.toString()) + "," + org.json.JSONObject.quote(shown == null ? name : shown) + ")";
                web.post(() -> web.evaluateJavascript(js, null));
            } catch (Exception e) {
                toast("Nie udało się zapisać: " + e.getMessage());
                report("error", "saveFile " + name + ": " + e);
            }
            return;
        }
        if (request != PICK_FILE || fileCallback == null) {
            super.onActivityResult(request, result, data);
            return;
        }
        Uri[] out = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                out = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < out.length; i++) out[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) out = new Uri[] {data.getData()};
        }
        fileCallback.onReceiveValue(out);
        fileCallback = null;
    }

    /** Back: Esc in the app (steps back out of what is open); twice quickly leaves it. */
    @Override
    public void onBackPressed() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 1500) {
            super.onBackPressed();
            return;
        }
        lastBack = now;
        web.evaluateJavascript("(function(){var t=document.activeElement||document.body;['keydown','keyup'].forEach(function(n){t.dispatchEvent(new KeyboardEvent(n,{key:'Escape',code:'Escape',bubbles:true}))})})()", null);
        toast("Wstecz jeszcze raz, aby zamknąć");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        remoteOff();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        remoteOn();
    }

    // ------------------------------------------------------------ the S Pen from afar (Samsung's S Pen Remote, over Bluetooth)
    // Its button and the pen's motion in the air, while the app is in front (as PenMouseS does it). Made into
    // presses the page acts on: one, two or three quick presses, a hold, and a hold while waving the pen (a drag).

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpenUnitManager spen;
    /** When the pen was last over or on the screen: its button then works through the screen, not from afar. */
    long lastStylus;
    private boolean rDown, rDragging, rHolding, rIgnored;
    private int rClicks;
    private float rMoved;

    private void remote(String kind, float dx, float dy) {
        web.evaluateJavascript("window.sgPenRemote&&sgPenRemote('" + kind + "'," + dx + "," + dy + ")", null);
    }

    private final Runnable rHold = () -> {
        if (!rDown || rDragging) return;
        rHolding = true;
        remote("hold", 0, 0);
    };
    private final Runnable rClick = () -> {
        if (rClicks > 0) remote("click" + Math.min(rClicks, 3), 0, 0);
        rClicks = 0;
    };

    private void onRemoteButton(int action) {
        if (action == ButtonEvent.ACTION_DOWN) {
            rIgnored = System.currentTimeMillis() - lastStylus < 400;
            if (rIgnored) return;
            rDown = true;
            rDragging = rHolding = false;
            rMoved = 0;
            main.removeCallbacks(rClick);
            main.postDelayed(rHold, 450);
        } else if (action == ButtonEvent.ACTION_UP) {
            if (rIgnored || !rDown) return;
            rDown = false;
            main.removeCallbacks(rHold);
            if (rDragging) remote("drag-end", 0, 0);
            else if (rHolding) remote("hold-end", 0, 0);
            else {
                rClicks++;
                main.postDelayed(rClick, 350);
            }
        }
    }

    private void onRemoteMotion(float dx, float dy) {
        if (!rDown || rHolding) return;
        if (!rDragging) {
            rMoved += Math.abs(dx) + Math.abs(dy);
            if (rMoved < 0.02f) return;
            rDragging = true;
            main.removeCallbacks(rHold);
            remote("drag-start", 0, 0);
        }
        remote("move", dx, dy);
    }

    private void remoteOn() {
        try {
            SpenRemote r = SpenRemote.getInstance();
            if (!r.isFeatureEnabled(SpenRemote.FEATURE_TYPE_BUTTON)) {
                report("info", "S Pen remote: this device has none");
                return;
            }
            if (r.isConnected()) return;
            r.connect(this, new SpenRemote.ConnectionResultCallback() {
                @Override
                public void onSuccess(SpenUnitManager m) {
                    spen = m;
                    // (As PenMouseS: listening right away after connecting can miss.)
                    main.postDelayed(() -> {
                        if (spen == null) return;
                        try {
                            spen.registerSpenEventListener(e -> main.post(() -> onRemoteButton(new ButtonEvent(e).getAction())), spen.getUnit(SpenUnit.TYPE_BUTTON));
                            if (r.isFeatureEnabled(SpenRemote.FEATURE_TYPE_AIR_MOTION)) {
                                spen.registerSpenEventListener(e -> {
                                    AirMotionEvent a = new AirMotionEvent(e);
                                    float dx = a.getDeltaX(), dy = a.getDeltaY();
                                    main.post(() -> onRemoteMotion(dx, dy));
                                }, spen.getUnit(SpenUnit.TYPE_AIR_MOTION));
                            }
                            report("info", "S Pen remote: connected");
                        } catch (Throwable t) {
                            report("warn", "S Pen remote: can't listen - " + t);
                        }
                    }, 1000);
                }

                @Override
                public void onFailure(int code) {
                    report("warn", "S Pen remote: connection failed (" + code + ")");
                }
            });
        } catch (Throwable t) {
            report("info", "S Pen remote unavailable: " + t);
        }
    }

    private void remoteOff() {
        main.removeCallbacks(rHold);
        main.removeCallbacks(rClick);
        rDown = false;
        try {
            if (spen != null) {
                spen.unregisterSpenEventListener(spen.getUnit(SpenUnit.TYPE_BUTTON));
                spen.unregisterSpenEventListener(spen.getUnit(SpenUnit.TYPE_AIR_MOTION));
            }
            spen = null;
            SpenRemote.getInstance().disconnect(this);
        } catch (Throwable t) {
            // not connected
        }
    }

    void toast(String text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_SHORT).show());
    }

    String versionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    long versionCode() {
        try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    // ------------------------------------------------------------ files opened with the app

    /** Files opened with the app, each {name, data in base64}, until the page takes them (SGAndroid.takeFile). */
    private final ArrayDeque<JSONObject> opened = new ArrayDeque<>();

    /** The app is running already (one copy of it): a file opened with it now goes to the page, into a tab. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        takeIntent(intent);
    }

    /** A file the app was opened with (View) or shared to (Send): read, and the page told it is waiting. */
    private void takeIntent(Intent intent) {
        if (intent == null) return;
        String act = intent.getAction();
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(act)) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(act)) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return;
        // (Once: the same intent is not taken again when the window is made anew, as on turning the phone.)
        intent.setAction(null);
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new Exception("nothing to read");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            JSONObject o = new JSONObject();
            o.put("name", nameOf(uri));
            o.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            synchronized (opened) {
                opened.add(o);
            }
            if (web != null) web.post(() -> web.evaluateJavascript("window.sgFilesWaiting && window.sgFilesWaiting()", null));
        } catch (Exception e) {
            toast("Nie udało się otworzyć pliku: " + e.getMessage());
            report("error", "open " + uri + ": " + e);
        }
    }

    /** A file's name as the system shows it (its address may say nothing of it). */
    private String nameOf(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (Exception e) {
            // the address's end instead
        }
        String last = uri.getLastPathSegment();
        return last == null ? "file" : last.substring(last.lastIndexOf('/') + 1);
    }

    void answerLan(String id, String json) {
        final String js = "window.__sgLan && window.__sgLan(" + JSONObject.quote(id) + "," + JSONObject.quote(json) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    /** What the page can ask of the app (window.SGAndroid). */
    class Bridge {
        /**
         * A request to the receiver on a computer in this network (Send to slicer › computer): GET, or POST with
         * `base64` as the body. Answers later, on window.__sgLan(id, json): {status, body} or {status: 0, error}.
         * (The page can't: it is https, the receiver plain http in the home network.)
         */
        @JavascriptInterface
        public void lanRequest(final String id, final String url, final String base64, final int timeoutMs) {
            new Thread(() -> {
                JSONObject res = new JSONObject();
                HttpURLConnection c = null;
                try {
                    URL u = new URL(url);
                    String host = u.getHost();
                    InetAddress a = InetAddress.getByName(host);
                    // (Only the home network: never a host on the internet.)
                    if (!"http".equals(u.getProtocol()) || !(a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress())) throw new SecurityException("not a home network address: " + host);
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(timeoutMs);
                    c.setReadTimeout(Math.max(timeoutMs, 60000));
                    if (base64 != null && !base64.isEmpty()) {
                        byte[] body = Base64.decode(base64, Base64.DEFAULT);
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        c.setRequestProperty("Content-Type", "application/octet-stream");
                        c.setFixedLengthStreamingMode(body.length);
                        try (OutputStream o = c.getOutputStream()) {
                            o.write(body);
                        }
                    }
                    int code = c.getResponseCode();
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    ByteArrayOutputStream buf = new ByteArrayOutputStream();
                    if (in != null) {
                        byte[] b = new byte[8192];
                        int n;
                        while ((n = in.read(b)) > 0 && buf.size() < 1 << 20) buf.write(b, 0, n);
                        in.close();
                    }
                    res.put("status", code);
                    res.put("body", buf.toString("UTF-8"));
                } catch (Exception e) {
                    try {
                        res.put("status", 0);
                        res.put("error", e.toString());
                    } catch (Exception ignored) {
                    }
                } finally {
                    if (c != null) c.disconnect();
                }
                answerLan(id, res.toString());
            }).start();
        }

        /** Finds the paired computer when its address changed: a broadcast "SGR?id" in this network, its answer's address. */
        @JavascriptInterface
        public void lanFind(final String id, final String receiver, final int port, final int timeoutMs) {
            new Thread(() -> {
                JSONObject res = new JSONObject();
                try (DatagramSocket sock = new DatagramSocket()) {
                    sock.setBroadcast(true);
                    sock.setSoTimeout(timeoutMs);
                    byte[] ask = ("SGR?" + receiver).getBytes("UTF-8");
                    sock.send(new DatagramPacket(ask, ask.length, InetAddress.getByName("255.255.255.255"), port));
                    byte[] buf = new byte[256];
                    DatagramPacket got = new DatagramPacket(buf, buf.length);
                    while (true) {
                        sock.receive(got);
                        String text = new String(got.getData(), 0, got.getLength(), "UTF-8");
                        if (text.startsWith("SGR!" + receiver + "|")) {
                            res.put("address", got.getAddress().getHostAddress());
                            res.put("port", Integer.parseInt(text.substring(text.indexOf('|') + 1)));
                            break;
                        }
                    }
                } catch (Exception e) {
                    try {
                        res.put("error", e.toString());
                    } catch (Exception ignored) {
                    }
                }
                answerLan(id, res.toString());
            }).start();
        }

        /** The next file opened with the app ({name, data}), or "" when none waits. */
        @JavascriptInterface
        public String takeFile() {
            JSONObject o;
            synchronized (opened) {
                o = opened.poll();
            }
            return o == null ? "" : o.toString();
        }

        @JavascriptInterface
        public String info() {
            try {
                JSONObject o = new JSONObject();
                o.put("versionName", versionName());
                o.put("versionCode", versionCode());
                o.put("android", Build.VERSION.RELEASE);
                o.put("sdk", Build.VERSION.SDK_INT);
                o.put("device", Build.MANUFACTURER + " " + Build.MODEL);
                PackageInfo wv = WebView.getCurrentWebViewPackage();
                if (wv != null) o.put("webview", wv.packageName + " " + wv.versionName);
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        /**
         * A file the page made (an export, a saved project, a report): the system's "Save as" window asks where (the
         * device's folders, Drive and the other places it knows); closed, nothing is saved. Where there is no such
         * window, into Downloads as before.
         */
        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (Exception e) {
                toast("Nie udało się zapisać: " + e.getMessage());
                return;
            }
            final String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
            runOnUiThread(() -> {
                saveName = name;
                saveMime = type;
                saveBytes = bytes;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(type);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, SAVE_FILE);
                } catch (ActivityNotFoundException e) {
                    toDownloads(name, type, bytes);
                    saveBytes = null;
                }
            });
        }
        /**
         * Send to slicer: the file handed to another app. `pkg`: the app chosen last time (straight to it); empty or
         * not installed: the system's list of apps that take it (this app left out), and the one picked is
         * remembered (shareTarget). False: nothing could take it.
         */
        @JavascriptInterface
        public boolean shareFile(String name, String mime, String base64, String pkg) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String safe = name.replaceAll("[/\\\\:*?\"<>|]", "_");
                java.io.File dir = ShareProvider.folder(MainActivity.this);
                java.io.File[] old = dir.listFiles();
                if (old != null) for (java.io.File f : old) f.delete();
                try (OutputStream os = new java.io.FileOutputStream(new java.io.File(dir, safe))) {
                    os.write(bytes);
                }
                final Uri uri = ShareProvider.uriFor(safe);
                final String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(type);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(android.content.ClipData.newRawUri(safe, uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                if (pkg != null && !pkg.isEmpty()) {
                    // The one picked last time: as it took the file then (sent, or opened).
                    String how = getSharedPreferences("sg-share", MODE_PRIVATE).getString("action", Intent.ACTION_SEND);
                    Intent direct = Intent.ACTION_VIEW.equals(how) ? viewIntent(uri, type) : new Intent(send);
                    direct.setPackage(pkg);
                    if (direct.resolveActivity(getPackageManager()) != null) {
                        runOnUiThread(() -> {
                            try {
                                startActivity(direct);
                            } catch (Exception e) {
                                toast("Nie udało się otworzyć: " + e.getMessage());
                            }
                        });
                        return true;
                    }
                }
                // The list: apps that take it sent, and those that only open it (most slicers), this app left out.
                getSharedPreferences("sg-share", MODE_PRIVATE).edit().putString("type", type).apply();
                Intent pick = new Intent(MainActivity.this, ShareChosen.class);
                android.app.PendingIntent pi = android.app.PendingIntent.getBroadcast(MainActivity.this, 0, pick,
                    android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_MUTABLE);
                Intent chooser = Intent.createChooser(send, "Wyślij do slicera", pi.getIntentSender());
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] {viewIntent(uri, type)});
                chooser.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new android.content.ComponentName[] {new android.content.ComponentName(MainActivity.this, MainActivity.class)});
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> {
                    try {
                        startActivity(chooser);
                    } catch (ActivityNotFoundException e) {
                        toast("Żadna aplikacja nie przyjmuje tego pliku");
                    }
                });
                return true;
            } catch (Exception e) {
                report("error", "shareFile: " + e);
                return false;
            }
        }
        /** The app the last file was sent to: {"pkg", "label"}, or {} when none (or it is gone). */
        @JavascriptInterface
        public String shareTarget() {
            String pkg = getSharedPreferences("sg-share", MODE_PRIVATE).getString("pkg", "");
            JSONObject o = new JSONObject();
            try {
                if (!pkg.isEmpty()) {
                    android.content.pm.ApplicationInfo ai = getPackageManager().getApplicationInfo(pkg, 0);
                    o.put("pkg", pkg);
                    o.put("label", String.valueOf(getPackageManager().getApplicationLabel(ai)));
                }
            } catch (Exception e) {
                // (Uninstalled since: none.)
            }
            return o.toString();
        }
        /** Forget the app chosen last time: the next file asks again. */
        @JavascriptInterface
        public void forgetShareTarget() {
            getSharedPreferences("sg-share", MODE_PRIVATE).edit().clear().apply();
        }
        /** File > Save: written over a document saved before (Save as). False: it could not be - Save as asks again. */
        @JavascriptInterface
        public boolean writeTo(String uri, String base64) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                Uri u = Uri.parse(uri);
                try (OutputStream os = getContentResolver().openOutputStream(u, "wt")) {
                    if (os == null) return false;
                    os.write(bytes);
                }
                String shown = nameOf(u);
                runOnUiThread(() -> toast("Zapisano: " + shown));
                return true;
            } catch (Exception e) {
                report("error", "writeTo: " + e);
                return false;
            }
        }
        /** The web app's settings, kept here too: they come back if the WebView's own storage is lost. */
        @JavascriptInterface
        public void savePrefs(String json) {
            getSharedPreferences("sg-prefs", MODE_PRIVATE).edit().putString("prefs", json).apply();
        }

        @JavascriptInterface
        public String loadPrefs() {
            return getSharedPreferences("sg-prefs", MODE_PRIVATE).getString("prefs", "");
        }

        @JavascriptInterface
        public boolean isFullscreen() {
            return fullscreen();
        }

        @JavascriptInterface
        public void setFullscreen(boolean on) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("fullscreen", on).apply();
            runOnUiThread(() -> {
                applyFullscreen();
                web.postDelayed(() -> {
                    WindowInsets wi = web.getRootWindowInsets();
                    if (wi != null) sendInsets(wi);
                }, 300);
            });
        }

        @JavascriptInterface
        public void shareText(String text) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_SUBJECT, "superGeometry.app");
            i.putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
        }
    }

    /** A line for the page's log (Settings → Diagnostics). */
    void report(String level, String text) {
        String js = "window.sgLog&&sgLog(" + JSONObject.quote(level) + "," + JSONObject.quote(text) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /**
     * Passes a pen's hover on to the page: a browser here gives the page no
     * pointer moves while the pen is over the screen and not touching it.
     * At most once a frame, in the view's own pixels with its width (the page scales them to its own).
     */
    class PenWebView extends WebView {
        private float hx, hy;
        private boolean pending, gone;
        private int seen;

        PenWebView(Context c) {
            super(c);
        }

        private final Runnable send = () -> {
            pending = false;
            evaluateJavascript(gone ? "window.sgNativeHover&&sgNativeHover(null)" : "window.sgNativeHover&&sgNativeHover(" + hx + "," + hy + "," + getWidth() + ")", null);
        };

        /** The pen's side button: held while touching (the touch is the button's, not the page's), or pressed while hovering. */
        private boolean touchButton, hoverButton;

        private boolean stylus(MotionEvent e) {
            int t = e.getToolType(0);
            return t == MotionEvent.TOOL_TYPE_STYLUS || t == MotionEvent.TOOL_TYPE_ERASER;
        }

        private boolean sideButton(MotionEvent e) {
            return (e.getButtonState() & (MotionEvent.BUTTON_STYLUS_PRIMARY | MotionEvent.BUTTON_SECONDARY)) != 0;
        }

        private void button(String kind, float x, float y) {
            evaluateJavascript("window.sgPenButton&&sgPenButton('" + kind + "'," + x + "," + y + "," + getWidth() + ")", null);
        }

        private void button(String kind, MotionEvent e) {
            button(kind, e.getX(), e.getY());
        }

        /** Which of the event's pointers is the pen (-1: none) - with the palm already resting on the screen, the
         *  pen comes as the second pointer, and the first is the palm. */
        private int penIndex(MotionEvent e) {
            for (int i = 0; i < e.getPointerCount(); i++) {
                int t = e.getToolType(i);
                if (t == MotionEvent.TOOL_TYPE_STYLUS || t == MotionEvent.TOOL_TYPE_ERASER) return i;
            }
            return -1;
        }

        /** The pointer id of the pen whose touch is the side button's (-1: none). */
        private int penId = -1;

        @Override
        public boolean dispatchTouchEvent(MotionEvent e) {
            int pi = penIndex(e);
            if (pi >= 0) lastStylus = System.currentTimeMillis();
            int a = e.getActionMasked();
            // The pen put down with its side button held: the touch is the button's - also as a second pointer, the
            // palm already down (it went to the page as an ordinary touch before).
            if (!touchButton && pi >= 0 && sideButton(e)) {
                boolean first = a == MotionEvent.ACTION_DOWN;
                boolean second = a == MotionEvent.ACTION_POINTER_DOWN && e.getActionIndex() == pi;
                if (first || second) {
                    touchButton = true;
                    penId = e.getPointerId(pi);
                    report("info", "pen side button: touch down" + (second ? " (palm on the screen)" : ""));
                    button("touch-down", e.getX(pi), e.getY(pi));
                    return true;
                }
            }
            if (touchButton) {
                int at = penId >= 0 ? e.findPointerIndex(penId) : -1;
                boolean penUp = a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL || (a == MotionEvent.ACTION_POINTER_UP && at >= 0 && e.getActionIndex() == at);
                if (penUp) {
                    touchButton = false;
                    penId = -1;
                    float x = at >= 0 ? e.getX(at) : e.getX(), y = at >= 0 ? e.getY(at) : e.getY();
                    button(a == MotionEvent.ACTION_CANCEL ? "touch-cancel" : "touch-up", x, y);
                } else if (a == MotionEvent.ACTION_MOVE && at >= 0) button("touch-move", e.getX(at), e.getY(at));
                // (The palm's own moves meanwhile are nothing to the page either.)
                return true;
            }
            return super.dispatchTouchEvent(e);
        }

        @Override
        public boolean dispatchGenericMotionEvent(MotionEvent e) {
            if (stylus(e)) lastStylus = System.currentTimeMillis();
            if (stylus(e)) {
                boolean b = sideButton(e);
                if (b != hoverButton) {
                    hoverButton = b;
                    report("info", "pen side button while hovering: " + (b ? "pressed" : "released"));
                    button(b ? "hover-down" : "hover-up", e);
                }
            }
            return super.dispatchGenericMotionEvent(e);
        }

        @Override
        public boolean onHoverEvent(MotionEvent e) {
            int tool = e.getToolType(0);
            if (tool == MotionEvent.TOOL_TYPE_STYLUS || tool == MotionEvent.TOOL_TYPE_ERASER) {
                int a = e.getActionMasked();
                gone = a == MotionEvent.ACTION_HOVER_EXIT;
                hx = e.getX();
                hy = e.getY();
                if (seen++ == 0) report("info", "pen hover seen by the app (tool " + tool + ")");
                if (!pending) {
                    pending = true;
                    postOnAnimation(send);
                }
            }
            return super.onHoverEvent(e);
        }
    }
}
