package io.github.miroslave11.hadashboard;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DateTimeException;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** Výpočty widgetu bez závislosti na Androidu (testy ve WidgetFormatTest). */
final class WidgetFormat {

    private static final int TILE_WIDTH_DP = 84;
    private static final int TILE_HEIGHT_DP = 54;

    private WidgetFormat() {}

    /** Mřížka {sloupce, řádky} pro daný počet dlaždic a velikost; co se nevejde, se neukáže. */
    static int[] grid(int count, int widthDp, int heightDp) {
        int maxCols = Math.max(1, widthDp / TILE_WIDTH_DP);
        int maxRows = Math.max(1, heightDp / TILE_HEIGHT_DP);
        int cols = Math.max(Math.min(count, 2), (count + maxRows - 1) / maxRows);
        cols = Math.max(1, Math.min(cols, maxCols));
        return new int[] { cols, Math.min(maxRows, (count + cols - 1) / cols) };
    }

    /** Číslo s desetinnou čárkou a nejvýš jedním desetinným místem (pod 10 dvěma), jiný text beze změny. */
    static String number(String state) {
        if (!state.matches("-?\\d{1,15}(\\.\\d{1,20})?")) return state;
        BigDecimal n = new BigDecimal(state);
        int places = n.abs().compareTo(BigDecimal.TEN) < 0 ? 2 : 1;
        if (n.scale() > places) n = n.setScale(places, RoundingMode.HALF_UP);
        return n.toPlainString().replace('.', ',');
    }

    static String withUnit(String state, String unit) {
        String n = number(state);
        return unit == null || unit.isEmpty() ? n : n + "\u00a0" + unit;
    }

    /** Čas z HA (ISO 8601) v pásmu telefonu; co časem není, zůstane beze změny. */
    static String time(String state, ZoneId zone) {
        try {
            return OffsetDateTime.parse(state).atZoneSameInstant(zone).format(DateTimeFormatter.ofPattern("d.\u00a0M. H:mm"));
        } catch (DateTimeException e) {
            return state;
        }
    }
}
