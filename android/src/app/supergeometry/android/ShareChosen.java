package app.supergeometry.android;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

/**
 * Told by the system which app a file was sent to from the list (Send to slicer): kept, so the next file goes
 * straight there - sent, or opened, as that app took it.
 */
public class ShareChosen extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        ComponentName chosen = i.getParcelableExtra(Intent.EXTRA_CHOSEN_COMPONENT);
        if (chosen == null) return;
        // (Which way it took it: an app that only opens files was in the list by its "open" intent.)
        String action = Intent.ACTION_SEND;
        try {
            // (Of the kind of file sent: STEP or 3MF, as MainActivity noted it.)
            String type = c.getSharedPreferences("sg-share", Context.MODE_PRIVATE).getString("type", "model/step");
            Intent probe = new Intent(Intent.ACTION_SEND).setType(type).setPackage(chosen.getPackageName());
            if (c.getPackageManager().queryIntentActivities(probe, 0).isEmpty()) action = Intent.ACTION_VIEW;
        } catch (Exception e) {
            // (As sent.)
        }
        c.getSharedPreferences("sg-share", Context.MODE_PRIVATE).edit().putString("pkg", chosen.getPackageName()).putString("action", action).apply();
    }
}
