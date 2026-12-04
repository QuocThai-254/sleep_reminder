package io.github.quocthai254.sleepreminder;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Same pastel splash on every Android version (the system one only exists from Android 12).
        SplashScreen.installSplashScreen(this);
        // Local plugins must be registered before the bridge starts (ARCHITECTURE section 9).
        registerPlugin(ScreenEventsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
