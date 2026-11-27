# Hackathon idea comparison

Each idea is rated 1–3 on the three judging criteria. **Score** = Creativity + User interaction + Board use (max 9). Demo wow and Effort are extra, not part of the score.

Live version: [Hackathon idea comparison (Sheet)](https://claude.ai/artifact/2gqtePDufUzPPVtsYxu5VB)

## Ideas

| # | Idea | Score (of 9) | Creativity | User interaction | Board use | Demo wow | Effort | Category | Description |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Ask the Room | 8 | 2 | 3 | 3 | 3 | Medium | Free room | Booked vs. real occupancy, with ghost-booking detection and one-tap claiming. |
| 2 | Vibe finder | 9 | 3 | 3 | 3 | 2 | Low | Free room | Camera count + mic level label each room as silent study, group work or lively. Students search by mood, not just free. |
| 3 | Seat-level availability | 7 | 2 | 2 | 3 | 2 | High | Free room | The camera counts free seats, not just rooms: Z.1.08 is occupied, but 12 of 40 seats are free. |
| 4 | Room forecast | 5 | 2 | 2 | 1 | 1 | Medium | Free room | Uses occupancy history to predict: probably free in 20 minutes, or usually empty on Friday afternoons. |
| 5 | Walk-up booking at the door | 6 | 1 | 3 | 2 | 2 | Low | Free room | The door display offers: free until 15:30, book 30 min? One button press, no app. |
| 6 | Voice door assistant | 8 | 2 | 3 | 3 | 3 | High | Free room | Say: is this room free until 4? into the mic and the display answers. Hands-free and accessible. |
| 7 | Comfort score | 6 | 2 | 2 | 2 | 1 | Medium | Free room | Add temperature and light sensors from the simulator library (if available) for a warm, bright, quiet score per room. |
| 8 | Study buddy tables | 6 | 3 | 2 | 1 | 2 | Low | Free room | A group marks their room open to join on the door display: 2 people studying Analysis in Z.1.10, join them? |
| 9 | Automatic check-in | 8 | 2 | 3 | 3 | 2 | Low | Ghost booking | Presence in the first 10 minutes confirms the booking automatically. No app, no QR code. |
| 10 | Right-sizing | 7 | 3 | 2 | 2 | 2 | Low | Ghost booking | 2 people in a 40-seat room: the assistant suggests a smaller room and frees the big one for a group. |
| 11 | Reliability nudges | 5 | 2 | 2 | 1 | 1 | Low | Ghost booking | People who often ghost-book get friendly reminders before their booking. Positive, not punishing. |
| 12 | Facility dashboard | 4 | 1 | 2 | 1 | 1 | Medium | Ghost booking | Wasted booked hours per room, week and building. Data for the university to justify new rules. |
| 13 | Energy saver | 5 | 2 | 1 | 2 | 2 | Low | Ghost booking | Empty room: signal to switch off lights and heating. Sustainability story with CO2 numbers. |
| 14 | Left-behind alert to last booker | 9 | 3 | 3 | 3 | 3 | Medium | Lost items | When people leave, the camera compares the room with an empty-room image. If something is left, the last booker is notified directly. |
| 15 | Lost & found search | 7 | 2 | 3 | 2 | 2 | High | Lost items | The board saves a cropped photo of only the found object. Students search black water bottle and get matches with room and time. |
| 16 | Where was I? timeline | 5 | 2 | 2 | 1 | 1 | Medium | Lost items | The assistant checks the rooms the student booked today against rooms where items were detected. |
| 17 | Bluetooth tag finder | 7 | 2 | 2 | 3 | 2 | High | Lost items | The board scans for a student's Bluetooth tag and reports the room. Check simulator Bluetooth support first. |
| 18 | Whiteboard saver | 9 | 3 | 3 | 3 | 3 | Medium | Own problem | Before a room is released, the camera photographs the whiteboard and sends it to the group that just left. |
| 19 | Problem reporter | 5 | 1 | 2 | 2 | 1 | Low | Own problem | Press the button or say report: projector broken in Z.1.11 goes to facility management with room and time. |
| 20 | Shh-meter | 6 | 2 | 2 | 2 | 2 | Low | Own problem | In a quiet-study room, the door display gently turns yellow when it gets too loud. |
| 21 | Virtual queue | 5 | 2 | 2 | 1 | 1 | Medium | Own problem | Room is full: join a queue on the door display or phone, get pinged when a seat frees up. |
| 22 | Evacuation headcount | 7 | 3 | 1 | 3 | 2 | Low | Own problem | During a fire alarm, responders see how many people are in each room. |
| 23 | Accessibility mode | 7 | 2 | 3 | 2 | 2 | Medium | Own problem | Spoken answers, big high-contrast display, voice commands for visually impaired students. |
| 24 | Sticker-sized room sensor | 5 | 2 | 1 | 2 | 1 | Low | Own problem | Deployment story: battery-powered, sleeps most of the time, installs in minutes. |

## Combinations

| Option | Name | Ideas included (#) | Why it works | Risk | Recommended |
|---|---|---|---|---|---|
| A | The room that remembers | 1, 9, 14, 18 | One camera, one story: the room knows who booked it, sees whether they came, and when they leave checks that nothing was forgotten, including their notes. Covers ghost bookings, free rooms and lost items. | Medium | ✅ |
| B | The right room, not just any room | 1, 2, 10, 20 | Matches people to the best room. Strong on user interaction and cheap to build, but less wow. | Low | |
| C | Talk to the room | 1, 6, 23 | Most impressive interaction if voice works in the simulator. Test mic and keyword detection first. | High | |
