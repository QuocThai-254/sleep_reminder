package io.github.quocthai254.sleepreminder;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure rules of the ScreenEvents plugin, kept free of Android classes so JVM unit tests cover them.
 */
final class ScreenEventRules {

    /** UsageEvents.Event types read for the sleep diary (API 28: 15-18, API 29: 26-27). */
    static final int SCREEN_INTERACTIVE = 15;
    static final int SCREEN_NON_INTERACTIVE = 16;
    static final int KEYGUARD_SHOWN = 17;
    static final int KEYGUARD_HIDDEN = 18;
    static final int DEVICE_SHUTDOWN = 26;
    static final int DEVICE_STARTUP = 27;

    /** onPause and onStop report the same screen-off: marks closer than this are one mark. */
    static final long MERGE_MS = 5000;
    /** Marks kept until the app consumes them (a few weeks of nights). */
    static final int MAX_MARKS = 64;

    private ScreenEventRules() {}

    /** Only device-state events leave the plugin; app usage and package names never do. */
    static boolean isDeviceStateEvent(int type) {
        switch (type) {
            case SCREEN_INTERACTIVE:
            case SCREEN_NON_INTERACTIVE:
            case KEYGUARD_SHOWN:
            case KEYGUARD_HIDDEN:
            case DEVICE_SHUTDOWN:
            case DEVICE_STARTUP:
                return true;
            default:
                return false;
        }
    }

    /** `marks` plus `now` unless the last mark is less than MERGE_MS older; keeps the newest MAX_MARKS. */
    static List<Long> appendMark(List<Long> marks, long now) {
        List<Long> next = new ArrayList<>(marks);
        if (!next.isEmpty()) {
            long last = next.get(next.size() - 1);
            if (now >= last && now - last < MERGE_MS) return next;
        }
        next.add(now);
        while (next.size() > MAX_MARKS) next.remove(0);
        return next;
    }
}
