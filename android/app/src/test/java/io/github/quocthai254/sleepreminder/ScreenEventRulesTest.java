package io.github.quocthai254.sleepreminder;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class ScreenEventRulesTest {

    @Test
    public void keepsOnlyTheSixDeviceStateEvents() {
        for (int type : new int[] { 15, 16, 17, 18, 26, 27 }) {
            assertTrue("type " + type, ScreenEventRules.isDeviceStateEvent(type));
        }
        // ACTIVITY_RESUMED, ACTIVITY_PAUSED, CONFIGURATION_CHANGE, NOTIFICATION_INTERRUPTION, ...
        for (int type : new int[] { 0, 1, 2, 5, 7, 12, 19, 23, 24, 25, 28 }) {
            assertFalse("type " + type, ScreenEventRules.isDeviceStateEvent(type));
        }
    }

    @Test
    public void mergesThePauseAndStopMarksOfOneScreenOff() {
        List<Long> marks = ScreenEventRules.appendMark(new ArrayList<>(), 1_000_000L);
        marks = ScreenEventRules.appendMark(marks, 1_000_300L);
        assertEquals(Arrays.asList(1_000_000L), marks);
        marks = ScreenEventRules.appendMark(marks, 1_000_000L + ScreenEventRules.MERGE_MS);
        assertEquals(Arrays.asList(1_000_000L, 1_005_000L), marks);
    }

    @Test
    public void keepsTheNewestMarksOnly() {
        List<Long> marks = new ArrayList<>();
        for (int i = 0; i < ScreenEventRules.MAX_MARKS + 10; i++) {
            marks = ScreenEventRules.appendMark(marks, i * 60_000L);
        }
        assertEquals(ScreenEventRules.MAX_MARKS, marks.size());
        assertEquals(Long.valueOf(10 * 60_000L), marks.get(0));
    }

    @Test
    public void aClockSetBackStillRecordsTheMark() {
        List<Long> marks = ScreenEventRules.appendMark(Arrays.asList(5_000_000L), 4_000_000L);
        assertEquals(Arrays.asList(5_000_000L, 4_000_000L), marks);
    }
}
