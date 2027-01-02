package io.github.miroslave11.hadashboard;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Aktualizace aplikace z vydání na GitHubu: kontrola, stažení APK, ověření a instalace.
 * Cizí APK nainstalovat nejde: Android přijme jen soubor podepsaný stejným klíčem jako nainstalovaná aplikace.
 */
final class Updater {

    static final String LATEST_URL = "https://api.github.com/repos/miroslave11/ha-wall-dashboard/releases/latest";
    static final String APK_NAME = "ha-dashboard.apk";
    /** Jak často se kontroluje nová verze (a nejdřív opakuje neúspěšná instalace). */
    static final long CHECK_MS = 6 * 60 * 60 * 1000L;

    private static final long MAX_APK_BYTES = 200L * 1024 * 1024;
    private static final int MAX_JSON_BYTES = 2 * 1024 * 1024;

    /** Je aplikace právě na obrazovce? Tichá instalace ji ukončí, proto se dělá jen na pozadí. */
    static volatile boolean foreground = false;

    private Updater() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("updater", Context.MODE_PRIVATE);
    }

    private static File apkFile(Context c) {
        // jen tuhle složku smí číst systémový instalátor (res/xml/file_paths.xml)
        File dir = new File(c.getCacheDir(), "update");
        dir.mkdirs();
        return new File(dir, "update.apk");
    }

    static PackageInfo installed(Context c) throws PackageManager.NameNotFoundException {
        return c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
    }

    /** Porovná "1.2.3" nebo "v1.2.3"; jiný tvar se bere jako ne-novější. */
    static boolean isNewer(String candidate, String current) {
        int[] a = parse(candidate);
        int[] b = parse(current);
        if (a == null || b == null) return false;
        for (int i = 0; i < 3; i++) if (a[i] != b[i]) return a[i] > b[i];
        return false;
    }

    private static int[] parse(String v) {
        if (v == null || !v.matches("v?\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}")) return null;
        String[] p = (v.startsWith("v") ? v.substring(1) : v).split("\\.");
        return new int[] { Integer.parseInt(p[0]), Integer.parseInt(p[1]), Integer.parseInt(p[2]) };
    }

    /** Je stažená verze novější než nainstalovaná a připravená k instalaci? */
    static boolean isReady(Context c) {
        try {
            return apkFile(c).isFile() && isNewer(prefs(c).getString("ready", null), installed(c).versionName);
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static boolean isCheckDue(Context c) {
        return Math.abs(System.currentTimeMillis() - prefs(c).getLong("checkedAt", 0)) >= CHECK_MS;
    }

    /** Zjistí poslední vydání a novější APK stáhne a ověří. Volat mimo hlavní vlákno. */
    static synchronized void checkAndDownload(Context c) {
        try {
            JSONObject release = new JSONObject(readText(LATEST_URL));
            String version = release.getString("tag_name").replaceFirst("^v", "");
            prefs(c).edit().putString("latest", version).putLong("checkedAt", System.currentTimeMillis()).remove("error").apply();
            if (!isNewer(version, installed(c).versionName)) return;
            if (isReady(c) && version.equals(prefs(c).getString("ready", null))) return;

            JSONObject asset = findApk(release.getJSONArray("assets"));
            if (asset == null) throw new IOException("Vydání " + version + " zatím nemá aplikaci pro telefon.");
            prefs(c).edit().remove("ready").remove("needsUser").remove("installTriedAt").apply();
            download(asset.getString("browser_download_url"), asset.optString("digest", ""), apkFile(c));
            verify(c, apkFile(c), version);
            prefs(c).edit().putString("ready", version).apply();
        } catch (Exception e) {
            fail(c, e.getMessage());
        }
    }

    private static void fail(Context c, String message) {
        prefs(c).edit().putString("error", message == null ? "Aktualizace se nepovedla." : message).apply();
    }

    private static JSONObject findApk(JSONArray assets) {
        for (int i = 0; i < assets.length(); i++) {
            JSONObject a = assets.optJSONObject(i);
            if (a != null && APK_NAME.equals(a.optString("name"))) return a;
        }
        return null;
    }

    private static HttpURLConnection open(String url) throws IOException {
        if (!url.startsWith("https://")) throw new IOException("Nezabezpečená adresa aktualizace.");
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(30000);
        con.setRequestProperty("User-Agent", "ha-dashboard-android");
        int code = con.getResponseCode();
        if (code != 200) {
            con.disconnect();
            throw new IOException("GitHub odpověděl chybou " + code + ".");
        }
        return con;
    }

    private static String readText(String url) throws IOException {
        HttpURLConnection con = open(url);
        try (InputStream in = con.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > MAX_JSON_BYTES) throw new IOException("Nečekaná odpověď GitHubu.");
            }
            return out.toString("UTF-8");
        } finally {
            con.disconnect();
        }
    }

    private static void download(String url, String digest, File target) throws Exception {
        File tmp = new File(target.getPath() + ".part");
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        HttpURLConnection con = open(url);
        long total = 0;
        try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > MAX_APK_BYTES) throw new IOException("Soubor aktualizace je příliš velký.");
                sha.update(buf, 0, n);
                out.write(buf, 0, n);
            }
        } finally {
            con.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : sha.digest()) hex.append(String.format("%02x", b));
        if (digest.startsWith("sha256:") && !digest.equalsIgnoreCase("sha256:" + hex)) {
            tmp.delete();
            throw new IOException("Stažený soubor je poškozený, zkusí se znovu.");
        }
        target.delete();
        if (!tmp.renameTo(target)) throw new IOException("Soubor aktualizace nejde uložit.");
    }

    /** Je to opravdu tato aplikace v očekávané novější verzi? (Podpis kontroluje Android při instalaci.) */
    private static void verify(Context c, File apk, String version) throws Exception {
        PackageInfo info = c.getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
        boolean ok =
            info != null &&
            c.getPackageName().equals(info.packageName) &&
            version.equals(info.versionName) &&
            code(info) > code(installed(c));
        if (!ok) {
            apk.delete();
            throw new IOException("Stažený soubor není nová verze této aplikace.");
        }
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    /** Tichá instalace na pozadí: jen když je povolená, aplikace není na obrazovce a systém nechtěl potvrzení. */
    static synchronized void installIfPossible(Context c) {
        SharedPreferences p = prefs(c);
        boolean recentlyTried = Math.abs(System.currentTimeMillis() - p.getLong("installTriedAt", 0)) < CHECK_MS;
        if (Build.VERSION.SDK_INT < 31 || foreground || recentlyTried || p.getBoolean("needsUser", false)) return;
        if (!isReady(c) || !c.getPackageManager().canRequestPackageInstalls()) return;
        installSilently(c);
    }

    /**
     * Instalace na tlačítko: otevře stažené APK v systémovém instalátoru, stejně jako správce souborů.
     * Relace PackageInstalleru s potvrzením na HyperOS (Xiaomi) po potvrzení tiše skončí, proto se tu nepoužívá.
     */
    static void openInstaller(Context c) {
        // otevřený instalátor pošle aplikaci na pozadí; tichá instalace se do toho nesmí plést
        prefs(c).edit().putLong("installTriedAt", System.currentTimeMillis()).remove("error").apply();
        Uri apk = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apkFile(c));
        c.startActivity(
            new Intent(Intent.ACTION_VIEW)
                .setDataAndType(apk, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK)
        );
    }

    /** Tichá instalace přes relaci. Výsledek přijde do UpdateReceiver, po úspěchu systém aplikaci ukončí. */
    private static void installSilently(Context c) {
        prefs(c).edit().putLong("installTriedAt", System.currentTimeMillis()).remove("error").apply();
        PackageInstaller installer = c.getPackageManager().getPackageInstaller();
        int id = -1;
        try {
            File apk = apkFile(c);
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(c.getPackageName());
            params.setSize(apk.length());
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            id = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(id)) {
                try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("apk", 0, apk.length())) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    session.fsync(out);
                }
                // systém do záměru doplňuje výsledek, proto musí být měnitelný; příjemce je pevně daný a neexportovaný
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                Intent result = new Intent(c, UpdateReceiver.class);
                session.commit(PendingIntent.getBroadcast(c, id, result, flags).getIntentSender());
            }
        } catch (Exception e) {
            if (id != -1) {
                try {
                    installer.abandonSession(id);
                } catch (RuntimeException ignored) {
                    // relace už neexistuje
                }
            }
            prefs(c).edit().putBoolean("needsUser", true).apply();
            fail(c, "Instalace na pozadí se nepovedla: " + e.getMessage());
        }
    }
}
