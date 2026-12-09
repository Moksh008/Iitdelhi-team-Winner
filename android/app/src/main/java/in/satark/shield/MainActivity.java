package in.satark.shield;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int NOTIFICATION_REQUEST = 3202;
    private static final int MAX_SHARED_CHARS = 5000;
    /** Set on notification taps: which screen to open ("home"). */
    public static final String EXTRA_OPEN = "satark_open";

    /** True while the Satark screen is visible; the overlay stays a small bubble then. */
    public static volatile boolean isInForeground = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SatarkNativePlugin.class);
        super.onCreate(savedInstanceState);
        requestNotificationPermission();
        if (savedInstanceState == null) handleShare(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (handleShare(intent)) return;
        // The overlay's "Details & nearby help" brings the app forward with a pending alert.
        SatarkNativePlugin plugin = SatarkNativePlugin.Companion.getInstance();
        if (plugin == null) return;
        String screen = intent.getStringExtra(EXTRA_OPEN);
        // A threat notification opens the protection dashboard; the overlay opens its alert.
        if (screen != null) plugin.notifyOpenScreen(screen);
        else plugin.notifyAlertOpened();
    }

    @Override
    public void onResume() {
        super.onResume();
        isInForeground = true;
        SatarkOverlayService.Companion.onAppVisibilityChanged(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && Settings.canDrawOverlays(this)) {
            startSatarkOverlayService();
        }
    }

    @Override
    public void onPause() {
        isInForeground = false;
        SatarkOverlayService.Companion.onAppVisibilityChanged(false);
        super.onPause();
    }

    /**
     * A message or link shared to Satark from another app ("Check with Satark").
     * The text stays on the phone: it is handed to the app's own message check.
     */
    private boolean handleShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return false;
        String type = intent.getType();
        if (type == null || !type.startsWith("text/")) return false;
        CharSequence subject = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
        CharSequence body = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        StringBuilder text = new StringBuilder();
        if (subject != null && subject.length() > 0) text.append(subject).append('\n');
        if (body != null) text.append(body);
        String shared = text.toString().trim();
        if (shared.isEmpty()) return true;
        if (shared.length() > MAX_SHARED_CHARS) shared = shared.substring(0, MAX_SHARED_CHARS);
        SatarkNativePlugin.Companion.setPendingSharedText(shared);
        SatarkNativePlugin plugin = SatarkNativePlugin.Companion.getInstance();
        if (plugin != null) plugin.notifySharedText();
        return true;
    }

    private void startSatarkOverlayService() {
        Intent intent = new Intent(this, SatarkOverlayService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent);
        } else {
            startService(intent);
        }
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                    new String[]{android.Manifest.permission.POST_NOTIFICATIONS},
                    NOTIFICATION_REQUEST
            );
        }
    }
}
