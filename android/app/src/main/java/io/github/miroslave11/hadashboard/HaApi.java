package io.github.miroslave11.hadashboard;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** REST API Home Assistantu pro widgety (webová část aplikace má vlastní spojení přes WebSocket). Volat mimo hlavní vlákno. */
final class HaApi {

    /** Přihlášení chybí nebo ho HA odmítl. */
    static final class LoginException extends IOException {

        LoginException() {
            super("Přihlaste se v aplikaci");
        }
    }

    private static final int CONNECT_MS = 4000;
    private static final int READ_MS = 6000;
    private static final int MAX_BYTES = 4 * 1024 * 1024;

    private static final class Response {

        final int code;
        final String body;

        Response(int code, String body) {
            this.code = code;
            this.body = body;
        }
    }

    private HaApi() {}

    /** Stav entity ve tvaru pro WidgetStore; entita, která v HA není, má stav „missing“. */
    static JSONObject fetchState(Context c, String entity) throws IOException, JSONException {
        Response r = request(c, "GET", "/api/states/" + entity, null);
        if (r.code == 404) return new JSONObject().put("state", "missing");
        check(r);
        return compact(new JSONObject(r.body));
    }

    /** Zavolá službu („light.toggle“) a vrátí nový stav entity, pokud ho HA poslal hned v odpovědi. */
    static JSONObject callService(Context c, String service, String entity) throws IOException, JSONException {
        if (!service.matches("[a-z0-9_]+\\.[a-z0-9_]+")) throw new IOException("Neplatná služba.");
        String body = new JSONObject().put("entity_id", entity).toString();
        Response r = request(c, "POST", "/api/services/" + service.replace('.', '/'), body);
        check(r);
        JSONArray changed = new JSONArray(r.body);
        for (int i = 0; i < changed.length(); i++) {
            JSONObject s = changed.optJSONObject(i);
            if (s != null && entity.equals(s.optString("entity_id"))) return compact(s);
        }
        return null;
    }

    private static JSONObject compact(JSONObject s) throws JSONException {
        JSONObject a = s.optJSONObject("attributes");
        JSONObject out = new JSONObject().put("state", s.getString("state"));
        if (a == null) return out;
        return out.putOpt("unit", a.opt("unit_of_measurement")).putOpt("current_temperature", a.opt("current_temperature"));
    }

    private static void check(Response r) throws IOException {
        if (r.code < 200 || r.code > 299) throw new IOException("Home Assistant odpověděl chybou " + r.code);
    }

    private static Response request(Context c, String method, String path, String json) throws IOException, JSONException {
        JSONObject auth = WidgetStore.auth(c);
        if (auth == null || WidgetStore.loginNeeded(c)) throw new LoginException();
        String url = auth.getString("url") + path;
        Response r = send(method, url, accessToken(c, auth, false), "application/json", json);
        if (r.code == 401) r = send(method, url, accessToken(c, auth, true), "application/json", json);
        if (r.code == 401) throw new IOException("Uživatel nemá k zařízení přístup");
        return r;
    }

    /** Přístupový token platí půl hodiny, nový se získá obnovovacím tokenem z přihlášení v aplikaci. */
    private static synchronized String accessToken(Context c, JSONObject auth, boolean renew) throws IOException, JSONException {
        String current = WidgetStore.accessToken(c);
        if (current != null && !renew) return current;
        String form =
            "grant_type=refresh_token&refresh_token=" +
            URLEncoder.encode(auth.getString("refreshToken"), "UTF-8") +
            "&client_id=" +
            URLEncoder.encode(auth.getString("clientId"), "UTF-8");
        Response r = send("POST", auth.getString("url") + "/auth/token", null, "application/x-www-form-urlencoded", form);
        if (r.code == 400 || r.code == 403) {
            WidgetStore.setLoginNeeded(c);
            throw new LoginException();
        }
        check(r);
        JSONObject o = new JSONObject(r.body);
        String token = o.getString("access_token");
        WidgetStore.setAccessToken(c, token, System.currentTimeMillis() + (o.optLong("expires_in", 1800) - 60) * 1000);
        return token;
    }

    private static Response send(String method, String url, String token, String type, String body) throws IOException {
        if (!url.startsWith("https://")) throw new IOException("Widget se připojuje jen přes https");
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(CONNECT_MS);
        con.setReadTimeout(READ_MS);
        con.setInstanceFollowRedirects(false); // token nesmí odejít na jinou adresu
        con.setRequestMethod(method);
        if (token != null) con.setRequestProperty("Authorization", "Bearer " + token);
        if (body != null) {
            con.setRequestProperty("Content-Type", type);
            con.setDoOutput(true);
            try (OutputStream out = con.getOutputStream()) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
            }
        }
        int code = con.getResponseCode();
        // přečtená a zavřená odpověď nechá spojení otevřené pro další dotaz
        try (InputStream in = code < 400 ? con.getInputStream() : con.getErrorStream()) {
            return new Response(code, in == null ? "" : read(in));
        }
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            if (out.size() > MAX_BYTES) throw new IOException("Nečekaně dlouhá odpověď");
        }
        return out.toString("UTF-8");
    }
}
