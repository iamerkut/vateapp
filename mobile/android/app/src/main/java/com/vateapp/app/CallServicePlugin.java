package com.vateapp.app;

import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web layer say when a call is running; see CallService. */
@CapacitorPlugin(name = "CallService")
public class CallServicePlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        Intent intent = new Intent(getContext(), CallService.class)
            .putExtra(CallService.TITLE, call.getString("title"))
            .putExtra(CallService.TEXT, call.getString("text"))
            .putExtra(CallService.CHANNEL, call.getString("channel"));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (IllegalStateException | SecurityException e) {
            // Android refuses this from the background; the call still works while the app is open.
            call.reject("Call service not started", e);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), CallService.class));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        getContext().stopService(new Intent(getContext(), CallService.class));
    }
}
