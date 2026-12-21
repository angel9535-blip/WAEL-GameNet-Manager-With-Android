package com.wael.gamenet.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlertSoundPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
