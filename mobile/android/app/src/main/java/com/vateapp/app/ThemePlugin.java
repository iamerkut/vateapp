package com.vateapp.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The area behind the system bars follows the theme chosen in the app, not the phone's. */
@CapacitorPlugin(name = "Theme")
public class ThemePlugin extends Plugin {

    @PluginMethod
    public void setBackground(PluginCall call) {
        int color = Color.parseColor(call.getString("color", "#FAF7F2"));
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().setBackgroundDrawable(new ColorDrawable(color));
            getBridge().getWebView().setBackgroundColor(color);
            call.resolve();
        });
    }
}
