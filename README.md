# Ask the Room: Smart Campus Room Assistant

> Infineon Challenge (Challenge 01): Smart Campus Room Assistant
> Built on the **XIAO ESP32-S3 Sense** in the [Velxio online simulator](https://velxio.dev/xiao-esp32s3-sense-simulator/)

The demo takes place at **Nexus** in Klagenfurt. [Nexus floor plans and room data](building/README.md)

## The problem

Shared campus rooms are hard to find. A room shows as **booked**, but often nobody is inside. These are **ghost bookings**. Students waste time walking from door to door, and booked-but-empty rooms stay unused all day.

The booking system and the real room **tell different stories**. Nobody connects them.

## Our solution

**Ask the Room** compares the **booking calendar** with the **real occupancy** measured by a sensor board in every room. It then helps students in plain language:

> "O.1.09 is booked by Group 7 from 14:00, but nobody has been there for 22 minutes. It's probably a ghost booking. The booker has been notified. If they don't confirm within 5 minutes, you can claim it."

The student claims the room with one tap, and the door display updates right away.

### Main scenario: ghost booking → free room

1. A student asks: *"I need a quiet room for 2 people, now."*
2. The assistant finds a room that is booked but empty, and explains why it's probably a ghost booking.
3. The booker gets a ping: *"Are you still coming?"*
4. No answer after the grace period → the room is **released**.
5. The student **claims** it. The door display turns from amber to red.
6. If someone is actually in the room, or presses **"I'm here"**, the booking is kept.

## How it works

```
┌──────────────────────────┐   MQTT (JSON)   ┌──────────────────────┐   HTTP   ┌──────────────────────┐
│  Room board (XIAO S3)    │ ──────────────► │  Backend             │ ◄──────► │  Assistant (web)     │
│  camera · mic · display  │ ◄────────────── │  bookings + rules    │          │  floor map + chat    │
│  button · Wi-Fi          │    commands     │                      │          │  claim button        │
└──────────────────────────┘                 └──────────────────────┘          └──────────────────────┘
```

**1. Room board (XIAO ESP32-S3 Sense)**
- Detects presence and counts people with the camera.
- Measures the noise level with the microphone.
- Shows the room status on the door display: 🟥 occupied · ⬚ ghost booking · ⬜ free now.
- Has a button for **Claim** / **I'm here**.
- Sends only numbers. **No images ever leave the room.**

**2. Backend**
- Holds the booking calendar (simulated).
- Merges bookings with sensor data and runs the ghost-booking rule.
- Notifies bookers and sends status updates back to the boards.

**3. Assistant (web app)**
- Floor map of Nexus, with simulated room status.
- Chat box for questions in plain language.
- Explains every answer with evidence, and offers one-tap claiming.

### Sensor message format

```json
{
  "room": "O.1.09",
  "present": false,
  "count": 0,
  "noise_db": 32,
  "confidence": 0.94,
  "last_seen": "2026-11-28T14:03:00Z"
}
```

### Ghost-booking rule

| Situation | Result |
|---|---|
| Booked + people present | **Occupied** |
| Booked + no presence for 15 min | **Suspected ghost booking** → booker is notified |
| Suspected + no reply within 5 min | **Released**, students can claim it |
| Presence detected or "I'm here" pressed | Booking **kept** |
| Not booked + no presence | **Free now** |

*(Times can be configured. They are shortened for the demo.)*

## Board features used

| Feature | What we use it for | Why it matters |
|---|---|---|
| Camera | Presence detection and people counting | The core of ghost-booking detection |
| On-device AI (ESP-DL) | Person detection on the board | Images never leave the room, which protects privacy |
| PDM microphone | Noise level | "Find a quiet room," plus a backup presence signal |
| Wi-Fi + MQTT | Sends status, receives commands | Live updates for the assistant |
| Display + button | Door sign, claim and check-in | Interaction right at the room |
| microSD | Empty-room reference image, occupancy log | Lost-item detection, works offline |
| Battery + sleep | Periodic sensing, sleeping in between | Could run on battery in every room |
| Dual core | Camera/AI on one core, Wi-Fi/display on the other | Stays smooth and responsive |

## Features and roadmap

**MVP: end to end**
- [ ] Board detects presence and publishes status over MQTT
- [ ] Backend with booking calendar and ghost-booking rule
- [ ] Web app with floor map, assistant answer and claim button
- [ ] Door display updates when a room is claimed

**Next**
- [ ] Quiet-room recommendations from the mic level
- [ ] "I'm here" check-in button on the board
- [ ] Answers explained with evidence (time since last presence, confidence)

**Stretch**
- [ ] Left-behind item detection: compare the empty room with a reference image
- [ ] Usage stats: share of booked hours that were actually empty
- [ ] Low-power mode with battery status on the door display

## Privacy

- Camera frames are processed **on the board** and never sent anywhere.
- Only room status (present, count, noise level) goes over the network.
- No audio is recorded. Only the noise level is measured.

## What is real and what is simulated

- **Real (in the simulator):** firmware, camera and mic processing, MQTT messaging, backend logic, web assistant.
- **Simulated:** the booking calendar, the other rooms on the floor map, and the booker notifications.

## Project structure

```
/firmware    XIAO ESP32-S3 Sense code (camera, mic, display, MQTT)
/backend     booking calendar, ghost-booking rules, MQTT bridge
/web         assistant web app (floor map + chat)
/docs        pitch slides, demo script, screenshots
```

## Getting started

1. Open the [Velxio XIAO ESP32-S3 Sense simulator](https://velxio.dev/xiao-esp32s3-sense-simulator/) and load the code from `/firmware`.
2. Start the backend (see `/backend`).
3. Open the web app (see `/web`).
4. Turn on the camera in the simulator, step in front of the webcam, and watch the room status change.

## Team

| Name | Role |
|---|---|
| _name_ | Firmware |
| _name_ | Backend |
| _name_ | Web app and assistant |
| _name_ | Pitch and demo |