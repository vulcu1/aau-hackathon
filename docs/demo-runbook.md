# Mira hackathon demo runbook

**Infineon Challenge 01 · Smart Campus Room Assistant**

**Nexus, floor 1 · Room O.1.09** (capital letter O)

Lena needs a study room. O.1.09 is empty, but Group 7 still holds the reservation. Show Mira explaining that, the XIAO giving Group 7 a chance to arrive, and Lena receiving a confirmed booking when the slot is released. Replay with an arrival to prove Group 7 keeps the room. Allow about **2 minutes for the core walkthrough** and **1 more minute** for the quiet meter and found-item report.

**Presentation plan after the 28 November rehearsal.** Use the automatic camera replay with the local browser relay for the two booking outcomes. It passed end to end in Edge and Velxio. Then select **Use browser simulation** to show **Shared quiet study** and tell the audience when you switch to the simulated sound reading. Keep Velxio Serial visible as a fallback. For interactive claims from Mira, use the paired walkthrough only if the board prints **Mira board link ready** and Mira shows **XIAO connected** before the demo.

For a hands-off board run, load `Mira-XIAO-AutomaticReplay.merged.bin` and open Velxio Serial before pressing **Run**. The board replays both camera scenarios and attempts each claim automatically. The results appear in Serial. [Automatic camera replay setup](../firmware/README.md#run-the-automatic-camera-replay)

The hybrid image also drives a colour **door sign** on the ILI9341 screen next to the XIAO. Open `firmware/prebuilt/Mira-XIAO-HybridReplay.zip` (also in `Nexus-demo-media`) with **File > Open project** first, so the screen comes wired. Point at the sign as it turns from RESERVED (blue) to NO-SHOW? (amber), BOOKED (Lena), and finally IN USE (red) when Group 7 arrives. Mira's matching full-screen sign is at `http://localhost:5173/?serial-relay=1#/door`, or **Door sign** in the O.1.09 room panel.

After the two automatic demos, the board starts **Demo 3**, which resets O.1.09 to an empty room reserved for Group 7. Press the green **Check in** button on the canvas: the sign shows BOOKED with "Checked in" and Mira shows Group 7's confirmed booking. Then press the red **Done** button: the sign turns FREE with "Room released" and Mira shows the room as free. If the Serial panel covers the red button, zoom the canvas out with **−**, keeping the panel open. The sign's footer shows the noise level from the XIAO's microphone. If the relay extension stops working after Edge restarts, open `edge://extensions` and turn **Developer mode** back on. Edge disables unpacked extensions without it.

To mirror the run in Mira live, load the **Mira Velxio Serial Relay** extension (version 2) once. Open Mira with `?serial-relay=1`, or choose **Follow Velxio** in demo controls, then press **Run** in Velxio. Keep Velxio's Serial panel open on the XIAO tab, because the extension reads it. If Mira does not update, demo controls show what is missing. [Local browser relay setup](../web/README.md#mirror-velxio-serial-automatically)

To show the board's status in Mira without pairing, open **Find a room → demo controls → Import board status**. Send `q` in Velxio Serial and paste the line beginning with `Nexus O.1.09`. Choose **Import snapshot**. Send `cq` in Velxio to attempt a claim, then paste the new status line to show the outcome. The map and room panel label these as snapshots. Choose **Use browser simulation** before showing shared quiet study.

## 1. Set up before presenting

1. Use the branch or revision with the Mira board link, quiet meter and found-item form. Those three features are present on `feature/web-firmware` at `ba1bdb9`.
2. In a terminal at the repo root, run the commands below. Keep the terminal open and open the local URL printed by Vite.

   ```bash
   cd web
   npm ci
   npm run dev
   ```

   Once dependencies are installed, start Mira with `npm run dev`. If you need to run `npm ci` again on Windows, stop the existing Mira dev server with **Ctrl+C** in its terminal first. A running server can lock `esbuild.exe` and interrupt the install.

3. In the [Velxio editor](https://velxio.dev/editor/), open `Mira-XIAO-QuietMeter.zip` via **File > Open project**, then load `Mira-XIAO-QuietMeter.merged.bin` via **File > Upload firmware**. Both files are in the team's `Nexus-demo-media` folder, next to the repo on the demo PC. Bring a copy when changing laptops. Select **Run** and open **Serial** at **115200** or **Auto**. The board is **XIAO ESP32S3 Sense**. If the files are missing, use the repository source and build instructions. [Firmware setup](../firmware/README.md#run-in-velxio)
4. Keep the simulator's **Camera** and **Mic** toggles off. The main booking run uses Serial for occupancy. The optional sound demo uses Velxio's built-in tone with the host mic off. [Velxio board reference](https://velxio.dev/xiao-esp32s3-sense-simulator/)
5. Open **Find a room** in Mira. Send `w` in Serial. Wait for **Mira board link ready** and paste the pairing code into Mira's **demo controls > XIAO pairing code**. Select **Connect XIAO** and wait for **XIAO connected**. Pair before sharing the screen and keep the code out of view. Restarting Velxio requires pairing again. The link uses a public demo broker, so use fictional data.
6. In Mira, choose **Lena**, leave the browser clock paused (it starts paused at 14:05), and open **Floor 1 > O.1.09**. Keep Mira and Velxio in separate visible windows so you can see the Serial reminder. If there are two presenters, give one person Mira and the other Serial. Start the timed scenario with `r` only when ready to present. The paused web clock leaves the XIAO timers running independently.

## 2. Show the empty booking and Lena's claim

| Step | Do this | Show and say |
| --- | --- | --- |
| 1 | Send `rq` in Velxio Serial. In Mira's **Assistant**, ask “Is O.1.09 free for a study session?” | Serial shows `RESERVED (Group 7)` and `occupancy=EMPTY`. “Lena can see why an empty room is still booked.” |
| 2 | Watch the Serial log. About **10 demo seconds** after reset, it prints **Possible no-show** and a reminder to Group 7. | “The XIAO gives Group 7 a five-second grace period.” The log represents the reminder in this demo. |
| 3 | Wait about **5 more seconds** until Serial says the room was released. Open **Room** for O.1.09 and click **Claim as Lena** when it appears. | Point to Lena's confirmed study session in Mira and `Claim confirmed through Mira` in Serial. “The board approved the claim, and Mira showed Lena the result.” |

If the first question lands after release, send `r` again and ask it immediately. If a claim times out, send `q` and check Mira's latest status. If Serial shows `CLAIMED (Lena)`, show the confirmation there. If it still shows `RELEASED` and `EMPTY`, wait for Mira to catch up and try once from **Room**.

## 3. Replay and protect Group 7's booking

1. Stay in the room panel and send `r` in Serial. Keep the `p` command ready to enter.
2. As soon as **Possible no-show** appears, send `p` within **five seconds** to simulate someone arriving. Send `q` to show `CONFIRMED (Group 7)` and `occupancy=OCCUPIED`. Mira should show Group 7's booking and remove the claim action. If you miss the window, reset and replay.
3. Send `c` in Serial to show **Claim refused**. Say “Group 7 arrived during the grace period, so the XIAO kept their reservation.”

If time is tight, finish here. The walkthrough shows the reason for the room status, a completed claim, and protection for the original booking.

## 4. Show the optional features

**Quiet meter**

With `Mira-XIAO-HybridReplay`, the meter is already on. Velxio's test tone reads about **loud 84/100** on the board's door screen, in Serial, and in Mira (the room panel and `#/door`) at the same time. For a live effect, turn on the board's **Mic** toggle in Velxio, allow the microphone, and speak. The level rises on all three. The steps below are for the older MQTT image.

1. Keep Mira paired and the host mic toggle off. In Serial, send `s` to start the meter. After a reading appears in Mira's **Room** panel, send `l` in Serial and compare the values. You can also ask “How quiet is O.1.09?”
2. Say “The XIAO calculates a relative sound level and sends just the score. Today we're using the simulator's test tone.” The rehearsal read about **85/100**. Send `s` again to turn the meter off and show **Unavailable**. The meter is independent of the booking decision.

**Lost & found**

1. After the arrival replay, leave Group 7's confirmed booking in place and stay signed in as **Lena**. In **Room > Report a found item**, enter `Blue notebook (demo)` and `At the Nexus front desk`. Select **Save report** and show the new listing and the message that Group 7 has a notice.
2. Switch to **Group 7 > My bookings** and show the **Lost & found** notice. If time allows, ask Mira “I lost my notebook in O.1.09” and show the pickup location. Reports and notices stay in this browser. For another rehearsal, dismiss the previous notice and use a different demo item to make the new report easy to spot.

**Shared quiet study**

For a repeatable quiet reading, switch to **Use browser simulation** and reset. Keep the clock paused, select O.1.09, and click **3 people enter O.1.09** and **Simulate quiet**. As **Group 7**, choose **Offer one spare seat** in the Room panel. Switch to **Lena**, ask Mira “Can I join a quiet study session?”, and then select **Show O.1.09 → Join quiet study**. Show that Group 7 still holds the room and Lena has joined as a guest. [Shared quiet study](../web/README.md#shared-quiet-study)

Close with “Mira lets students use an empty reserved room once the original booker has had a chance to arrive, and the board keeps the booking when they do.”

## 5. Optional camera replay for questions

The paired camera replay uses `Mira-XIAO-CameraReplay.zip` and its matching merged binary. With that build you can follow the same booking story in Mira while the XIAO derives occupancy from camera frames. Keep this input labeled **prerecorded demo camera input**. [Paired camera replay](../firmware/README.md#run-a-paired-camera-replay)

To use the combined build in Serial, send `1b` and wait for `occupancy=EMPTY`. Send `r`, wait for the reminder and release, then send `cq` to show `CLAIMED (Lena)`. Replay with `1r` and send `2` at the reminder. Wait for `occupancy=OCCUPIED`, then send `cq` to show `CONFIRMED (Group 7)` and the refused claim.

Use a **separate Velxio workspace** with `Nexus-AskTheRoom-Prerecorded.zip` and `Nexus-AskTheRoom-Prerecorded.merged.bin` from `Nexus-demo-media`. Open the project, upload the firmware, run it, and use Serial with the host camera off. This rehearsal feeds sampled JPEGs directly to the XIAO's occupancy code. Label any accompanying clip **prerecorded demo camera input**. [Firmware replay setup](../firmware/README.md#rehearse-with-prerecorded-frames)

1. Send `a1b`, wait for `occupancy=EMPTY`, then send `r`. Wait for the reminder and release and send `cq`. Look for `CLAIMED (Lena)` and `input=PRERECORDED_JPEG`.
2. Send `1r`. At the reminder, send `2` within five seconds to start the arrival frames. Wait for `occupancy=OCCUPIED`, then send `cq`. Look for `CONFIRMED (Group 7)`, `input=PRERECORDED_JPEG`, and the refused claim. A brief `UNKNOWN` reading can cancel release while the scene changes.

The standalone replay works through Serial if the broker is unavailable. In the latest rehearsal the combined build passed both booking outcomes in Serial, and Velxio could not resolve the broker hostname for the paired run. The demo calendar, booker identities and reminder are simulated. The lost-item workflow starts with a student report.

## 6. Recover if something breaks

| If this happens | Do this |
| --- | --- |
| Pairing fails or Mira shows **Availability unknown** | Check that Velxio is running and send `w` again. Use **Use browser simulation** to leave the old connection before pairing with a new code. If the link is still down, show the board flow in Serial. |
| Mira or the broker is unavailable, but Velxio runs | Send `m` then `rq`. Wait for release and send `cq` for Lena's claim. Replay with `r`, `p` during grace, and `cq` to show Group 7 keeping the booking. |
| Velxio is unavailable, but Mira runs | Select **Use browser simulation** if paired. Select **Lena**, click **Reset demo**. The clock stays paused at **14:05**. Ask the opening question. Click **+5 min** to see the warning around **14:10**, then **+5 min** again to release and claim as Lena. For the protection replay, reset, advance once, select O.1.09 and click **3 people enter O.1.09**. Tell the audience you're showing the browser simulation. |

Before going on stage, rehearse both booking outcomes on the presentation laptop. If using the paired walkthrough, check for **XIAO connected** on the venue network. For the Serial and browser walkthrough, check that the board approves Lena's claim, that an arrival protects Group 7, and that Lena can join the quiet session in Mira.
