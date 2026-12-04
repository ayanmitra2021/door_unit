# Phone Setup Guide — Samsung Galaxy A03

This guide applies to the Samsung Galaxy A03 (Android 13, One UI Core). Menu names may differ slightly; use the Settings search bar if an item is not where described.

---

## A.1 Samsung Galaxy A03 settings

Do these before mounting the phone.

1. **Chrome battery.** Settings → Apps → Chrome → Battery → choose **Unrestricted**.
2. **Sleeping apps.** Settings → Battery and device care → Battery → Background usage limits.
   - Turn off **Put unused apps to sleep** and (if shown) **Auto disable unused apps**.
   - Add Chrome to **Never sleeping apps**.
   - In Battery → More battery settings, turn off **Adaptive battery**.
3. **Stay awake.** Settings → About phone → Software information → tap **Build number** 7 times (enter screen lock if asked). Go back to Settings → open **Developer options** → turn on **Stay awake**. The screen now stays on while charging.
4. **Wi-Fi.** Settings → Connections → Wi-Fi → three-dot menu → Advanced → turn off **Switch to mobile data**. On the home network's gear icon, confirm **Auto reconnect** is on. (Android 13 keeps Wi-Fi connected during sleep by default.)
5. After software updates finish, restart the phone and re-check items 1–3; updates can reset them.
6. Set screen brightness low. Keep Chrome automatic updates on (over Wi-Fi only).

---

## A.2 Installing the door page

1. In Chrome, open the door page address (e.g. `http://192.168.x.x:8080/door/`). After pairing, set camera and microphone to **Allow** for the site (Chrome menu → Settings → Site settings).
2. Chrome menu → **Add to Home screen** (or **Install app**) so the page opens full screen from an icon.
3. Optional: turn on screen pinning (search Settings for "Pin windows"), pin Chrome, and keep a screen lock PIN set. After a power cut or restart you must unlock the phone once and tap **Start**.
4. Erase personal data first. Do not sign in to a Google account on this phone. Do not use it for anything else.

---

## A.3 Mounting and care

- Mount it inside the apartment with the screen facing the visitor area (front camera and bell).
- Keep it ventilated while charging all day — do not use a heat-trapping case.
- Use a good microUSB cable and a charger that stays cool.
- Inspect the phone weekly. If the back panel lifts or the case bulges, unplug it immediately and stop using it.

---

## A.4 Camera, microphone and Wi-Fi test

Do this before relying on the phone as the door unit.

**Camera and microphone:**

1. Open Chrome and go to `https://webrtc.github.io/samples` (WebRTC project demos). Allow access when Chrome asks.
2. Open the camera/microphone demo and confirm the picture is clear on both front and rear cameras.
3. Open the audio demo, talk or clap, and confirm the level meter moves.
4. Stand 1–2 metres from the phone and assess how sharp your face looks at visitor distance.

**Wi-Fi at the mounting spot:**

1. Place the phone exactly where it will be mounted and plug it in.
2. Check the signal — aim for at least 3 bars. Use 5 GHz close to the router; 2.4 GHz if far away.
3. Run a speed test (fast.com). The system needs about 1 Mbps steady upload.
4. Leave the camera demo running for 15–20 minutes with the screen on and watch for freezes or reloads.
5. Confirm Wi-Fi stayed connected and the screen stayed on throughout.

If the signal is weak, move closer to the router, try the other Wi-Fi band, or add an extender.

---

## A.5 Spare phone: Oppo F17 (CPH2095)

Apply the same ideas under ColorOS menu names:

- Set Chrome battery use to **Unrestricted** or allow background activity.
- Allow auto launch for Chrome.
- Lock Chrome in the recent apps list.
- Turn on **Stay awake** in Developer options.

ColorOS is more aggressive than Samsung about stopping background apps — test it for several hours before trusting it.

---

*This file is generated from Appendix A of `door-unit-spec.md` and updated as the door client changes.*
