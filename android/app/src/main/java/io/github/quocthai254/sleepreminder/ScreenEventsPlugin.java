package io.github.quocthai254.sleepreminder;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;

/**
 * Screen, lock and power events for the hidden sleep diary (ARCHITECTURE sections 7 and 9).
 * Nothing runs in the background: the app reads Android's own usage log when it is opened, and notes the
 * moments the screen turned off while the app itself was open (fallback without usage access).
 */
@CapacitorPlugin(name = "ScreenEvents")
public class ScreenEventsPlugin extends Plugin {

    private static final String PREFS = "screen_events";
    private static final String KEY_MARKS = "foreground_screen_offs";
    private static final Object MARKS_LOCK = new Object();

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.P);
        result.put("granted", hasUsageAccess());
        call.resolve(result);
    }

    /** Opens the system "Usage access" screen, on this app's page where the system supports it. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent forApp = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        try {
            getActivity().startActivity(forApp);
        } catch (ActivityNotFoundException | SecurityException perAppUnsupported) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
            } catch (ActivityNotFoundException | SecurityException error) {
                call.reject("Usage access settings are not available on this device.", error);
                return;
            }
        }
        call.resolve();
    }

    /** Device-state events with `from <= at < to`, as `{ type, at }` (usage-event code, epoch ms). */
    @PluginMethod
    public void query(PluginCall call) {
        Long from = readTime(call, "from");
        Long to = readTime(call, "to");
        if (from == null || to == null || to < from) {
            call.reject("query needs numeric from <= to.");
            return;
        }
        JSArray events = new JSArray();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hasUsageAccess()) {
            UsageStatsManager manager = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
            UsageEvents log = manager == null ? null : manager.queryEvents(from, to);
            UsageEvents.Event event = new UsageEvents.Event();
            while (log != null && log.hasNextEvent()) {
                log.getNextEvent(event);
                int type = event.getEventType();
                if (!ScreenEventRules.isDeviceStateEvent(type)) continue;
                JSObject item = new JSObject();
                item.put("type", type);
                item.put("at", event.getTimeStamp());
                events.put(item);
            }
        }
        JSObject result = new JSObject();
        result.put("events", events);
        call.resolve(result);
    }

    /** Returns and forgets the screen-off marks recorded while the app was open. */
    @PluginMethod
    public void consumeForegroundScreenOffs(PluginCall call) {
        List<Long> marks;
        synchronized (MARKS_LOCK) {
            marks = readMarks();
            prefs().edit().remove(KEY_MARKS).apply();
        }
        JSArray array = new JSArray();
        for (Long mark : marks) array.put(mark);
        JSObject result = new JSObject();
        result.put("marks", array);
        call.resolve(result);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        recordIfScreenOff();
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        recordIfScreenOff();
    }

    /** The app went to the background because the screen turned off (fallback C, ARCHITECTURE 7.5). */
    private void recordIfScreenOff() {
        PowerManager power = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (power == null || power.isInteractive()) return;
        long now = System.currentTimeMillis();
        synchronized (MARKS_LOCK) {
            List<Long> marks = ScreenEventRules.appendMark(readMarks(), now);
            JSONArray array = new JSONArray();
            for (Long mark : marks) array.put(mark);
            prefs().edit().putString(KEY_MARKS, array.toString()).apply();
        }
    }

    private boolean hasUsageAccess() {
        Context context = getContext();
        AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName())
            : appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return context.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED;
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private List<Long> readMarks() {
        List<Long> marks = new ArrayList<>();
        try {
            JSONArray array = new JSONArray(prefs().getString(KEY_MARKS, "[]"));
            for (int i = 0; i < array.length(); i++) marks.add(array.getLong(i));
        } catch (org.json.JSONException corrupt) {
            marks.clear();
        }
        return marks;
    }

    /** JS numbers arrive as Integer, Long or Double depending on their size. */
    private static Long readTime(PluginCall call, String name) {
        Object value = call.getData().opt(name);
        return value instanceof Number ? ((Number) value).longValue() : null;
    }
}
