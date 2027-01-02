package io.github.miroslave11.hadashboard;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import java.time.ZoneId;
import org.junit.Test;

public class WidgetFormatTest {

    @Test
    public void gridFitsTiles() {
        assertArrayEquals(new int[] { 1, 1 }, WidgetFormat.grid(1, 60, 40));
        assertArrayEquals(new int[] { 2, 2 }, WidgetFormat.grid(4, 320, 120));
        assertArrayEquals(new int[] { 3, 1 }, WidgetFormat.grid(3, 320, 60));
        assertArrayEquals(new int[] { 3, 2 }, WidgetFormat.grid(5, 320, 120));
        // co se nevejde, se neukáže
        assertArrayEquals(new int[] { 1, 1 }, WidgetFormat.grid(12, 60, 40));
        assertArrayEquals(new int[] { 3, 2 }, WidgetFormat.grid(12, 320, 120));
    }

    @Test
    public void czechNumbers() {
        assertEquals("21,4", WidgetFormat.number("21.4375"));
        assertEquals("-0,35", WidgetFormat.number("-0.352"));
        assertEquals("100", WidgetFormat.number("100"));
        assertEquals("Praní", WidgetFormat.number("Praní"));
        assertEquals("22,5\u00a0°C", WidgetFormat.withUnit("22.5", "°C"));
        assertEquals("5", WidgetFormat.withUnit("5", ""));
    }

    @Test
    public void localTime() {
        assertEquals("2.\u00a01. 15:05", WidgetFormat.time("2027-01-02T14:05:00+00:00", ZoneId.of("Europe/Prague")));
        assertEquals("zítra", WidgetFormat.time("zítra", ZoneId.of("Europe/Prague")));
    }
}
