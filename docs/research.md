# Research: related work for the Smart Campus Room Assistant

Papers, projects, datasets and real-world policies that are similar to our project, and how we can use each one. Collected 27 Nov 2026.

---

## 1. Numbers for the pitch (the problem is real)

| Fact | Source | How we use it |
|---|---|---|
| Industry reports say roughly 30–40% of meeting room bookings end up as no-shows. | [MySeat: bookings vs. sensor data](https://myseat.io/myseat-meeting-room-utilization-data-compared-to-room-booking-software/), [MySeat: meeting room analytics](https://myseat.io/meeting-room-analytics-utilization-tips/) | Opening line of the pitch: "Up to 4 in 10 booked rooms are empty." |
| One workplace analysis found the booking-to-occupancy ratio fell from 0.85 (2023) to 0.71 (2025), so 29% of booked rooms sat empty. | [Occuspace: hybrid policy](https://www.occuspace.com/blog/make-hybrid-policy-changes-stick-with-workplace-sensors) | Shows the problem is getting worse. |
| A deployment case study reports a 25% rise in room utilization and 20% less booking waste from dynamic room release. | [Techplayon case study](https://www.techplayon.com/maximizing-meeting-room-utilization-with-smart-sensors-improve-space-efficiency/) | Impact slide: what auto-release can achieve. |
| Clear metric definitions: booked vs. actual utilization, no-show rate, ghost meeting time. | [Envoy: conference room analytics](https://envoy.com/workplace-management/conference-room-analytics) | Use these exact formulas for our stats screen. |
| Occupancy-based HVAC control can save 30–42% energy. | [Candanedo, useR! 2015 talk](https://user2015.r-project.org/presentations/lightningtalk-candanedo.pdf) | Supports the energy saver idea. |

⚠️ Most ghost-booking numbers come from vendor blogs, not peer-reviewed studies. In the pitch, say "industry reports suggest", not "studies prove".

---

## 2. Projects very close to ours (know them, beat them)

| Project | What it does | How we're different |
|---|---|---|
| **HoosStudying** (University of Virginia thesis) | Real-time study room availability with mmWave sensors + ESP32. The thesis also studies how students feel about being monitored. [Link](https://libraetd.lib.virginia.edu/public_view/oid-d7ucu4fp0efrfrm4fubg) | Almost our idea, so cite it. Their key finding: acceptance depends on how much people **understand and trust** the system. That supports our "explain every answer" feature. We add bookings, ghost detection, fair release and a conversational assistant. |
| **Chalmers occupancy display** (2014) | Shows students where free quiet-study spaces are, on the web and on ambient displays. [Link](https://research.chalmers.se/publication/207481) | Early proof that door/ambient displays help. We make it interactive. |
| **UWI Cave Hill workspace app** | Real-time occupancy indicator for labs and study areas, plus predictions from past data, with a student usefulness survey. [Link](https://www.semanticscholar.org/paper/A-Real-time-Application-to-Predict-and-Notify-about-Ward-Gittens/62cdf4d3ce43603c77c0b7242399c35072fb6212) | Good model for the room forecast idea (#4). |
| **Edge-based classroom occupancy** (Sensors/PMC) | Transfer learning on the edge for classroom occupancy on a university campus, designed to be privacy compliant. [Link](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9143913/) | Academic backing for "AI runs on the device for privacy". |
| **StudyHunt** (UCL, element14) | Library seat availability web app, with the idea of linking seats to lighting/heating. [Link](https://community.element14.com/learn/learning-center/stem-academy/stem-projects/b/blog/posts/study-hunt-library-seat-availability-live-monitoring-system) | Same problem, older tech, no bookings. |
| **StudySpot** (GitHub) | Campus map coloured by fullness, booking + QR check-in. [Link](https://github.com/itayG11/studyspot) | Uses QR codes; we detect presence automatically, no app needed. |
| **Commercial: Density, Occuspace, MySeat** | Sensors + auto-release of ghost meetings in offices. [Density case study](https://density.io/resources/case-study-how-density-helped-a-major-telecom-bust-ghost-meetings-bettering-efficiency-and-vibes), [Occuspace for classrooms](https://www.occuspace.com/blog/classroom-occupancy-sensors-cut-no-shows-and-free-study-rooms) | Proves there's a market. Ours is low-cost, campus-focused, conversational, and adds lost items + whiteboard saver. |

**Pitch line:** "Companies pay for this in offices. We bring it to students with a €15 board."

---

## 3. Detecting people on the XIAO ESP32-S3 (technical)

| Resource | Key info | Use it for |
|---|---|---|
| **Espressif ESP-DL `pedestrian_detect`** | Official person detection model for ESP32-S3. 224×224 input, about 113–118 ms per frame. Works in ESP-IDF. [Component page](https://components.espressif.com/components/espressif/pedestrian_detect) | **Our first choice** for on-device person detection + counting. The simulator supports ESP-IDF. |
| **Plumerai People Detection** | Commercial model ported to ESP32-S3, about 3.3 FPS in 166 kB RAM. [Hackster](https://www.hackster.io/news/plumerai-brings-its-tinyml-people-detection-model-to-espressif-s-low-cost-esp32-s3-22d1dc58cd72) | Shows it's industry-relevant. Probably not usable (licence). |
| **XIAO ESP32S3 Sense people counter** (blog) | Someone built a line-crossing people counter on exactly our board: about 118 ms per frame, logic kept simple. [DEV](https://dev.to/toddsullivan/the-on-device-people-counter-only-worked-after-i-made-it-boring-1557) | Read before coding. Lesson: keep the logic simple. |
| **ESP32-S3 TinyML workshop** (GitHub) | Camera + TFLite Micro person detection, about 60 ms per frame, sends results over UDP. Includes mic level probe. [GitHub](https://github.com/AdityaHPatwardhan/esp32-workshop) | Starter code to copy: person score + mic level → network. Very close to our firmware. |
| **EloquentTinyML** | Person detection on ESP32 in a few lines (Arduino). [Link](https://eloquentarduino.github.io/2021/11/3-lines-of-code-person-detection-on-arduino-portenta-and-esp32/) | Fallback if we use Arduino instead of ESP-IDF. |
| **TinyML person detection review** (2014–2024) | Systematic review of techniques and limits. [PDF](https://www.iaeng.org/IJCS/issues_v52/issue_11/IJCS_52_11_01.pdf) | Background reading, one citation in the pitch if needed. |

**Plan:** try ESP-DL pedestrian detection first, then TFLite Micro person detection, then simple motion detection (frame difference) as the last fallback.

---

## 4. Why camera + mic, not a motion sensor (our design argument)

- **PIR motion sensors miss people who sit still.** Rooms show as empty when people study quietly. [Butlr](https://www.butlr.com/blog/common-problems-pir-sensors), [TI app note](https://ti.com/lit/pdf/slla603)
  → Exactly the case where a ghost-booking system would **wrongly release a room**. Our camera + mic fusion avoids this. Show it in the demo (the edge case).
- **Audio occupancy:** seated people still type, turn pages and cough, so sound helps detect presence. A Nov 2026 paper evaluates privacy-aware audio occupancy sensing. [arXiv 2611.11564](https://arxiv.org/abs/2611.11564)
  → Backs up using the mic as a second presence signal. Only send a level or a score, never audio.
- **Non-speech audio for crowd density** in hospital waiting rooms, with privacy protection. [Crowdotic, arXiv 2309.10280](https://arxiv.org/pdf/2309.10280)
- **Multi-sensor low-power platform** (patent): low-res camera + thermal + mic + motion, all on one board, fused for occupancy while preserving privacy. [Google Patents](https://patents.google.com/patent/US20200089967A1/en)
  → Almost our architecture. Good to mention: "combining signals is the state of the art."

---

## 5. Privacy (expect the judges to ask)

- **Low-resolution images protect privacy** and make on-device detection cheaper. [How low can you go?, arXiv 2007.04678](https://arxiv.org/abs/2007.04678), [Low-res IR person detection, arXiv 2209.11335](https://arxiv.org/pdf/2209.11335)
- **Thermal low-res counting:** 32×24 pixel thermal camera + small CNN on cheap hardware, counted as privacy-preserving. [MDPI Energies](https://www.mdpi.com/1996-1073/14/15/4542)
- **"Semantic camera":** a project that processes everything on the device and only outputs occupancy, never images. [CircuitDigest](https://circuitdigest.com/microcontroller-projects/privacy-preserving-smart-home-camera-system)

**Our privacy design, backed by these:** low-res frames, processed on the board, only `{present, count, noise}` leaves the room, nothing stored. For lost items and the whiteboard, only a crop or a whiteboard photo, sent only to the last booker.

---

## 6. Lost items: left-behind object detection

The standard method in research is simple and fits on a microcontroller:
1. Keep a **reference image of the empty room**.
2. **Background subtraction** finds new regions.
3. A region that **stays still** after people leave = candidate left-behind object.
4. Optionally check that it's **not a person** (run the person detector on it).

| Paper | Why useful |
|---|---|
| Abandoned object detection in a **vehicle cabin**, built for embedded hardware (Chalmers thesis). [PDF](https://odr.chalmers.se/bitstreams/369c863c-972e-4633-b413-6dd2f15e710c/download) | Closest to our case: a small room where people leave and items stay. Uses background subtraction + a small MobileNetV2. |
| Frame differencing + background subtraction (IJACSA 2020). [Link](https://thesai.org/Publications/ViewPaper?Volume=11&Issue=7&Code=IJACSA&SerialNo=81) | Simplest version to implement. |
| Robust detection under **illumination changes** (Sensors). [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6928649/) | Lighting changes are the main source of false alarms. Read for tips. |
| Tian et al., abandoned **and removed** objects. [PDF](https://media-lab.ccny.cuny.edu/YLTCCNYHomepage/Publications/TianECCV08_1.pdf) | Classic reference. Also handles the opposite case (something taken away). |
| Patent: combine with **pedestrian detection** to avoid mistaking a person for an object. [Link](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8675917) | Exactly our pipeline: background subtraction + person detector. |

**Our twist (creative):** research only detects the item. We **link it to the booking** and notify the last booker directly.

---

## 7. Whiteboard saver

- **Microsoft Research whiteboard capture** (2002–2004): a camera captures the whiteboard, removes people and enhances the strokes. The paper even names our exact problem: the next group erases your whiteboard. [Real-time capture](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/tr-2004-91.pdf), [Whiteboard scanning & enhancement](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/11/Digital-Signal-Processing.pdf), [Project page](https://www.microsoft.com/en-us/research/project/whiteboard/)
- **Logitech Scribe:** a commercial whiteboard camera that makes presenters transparent and enhances the writing. [Review](https://uctoday.com/scribe-whiteboard-camera-review-next-gen-meetings)

**For us:** take one snapshot when the room becomes empty, crop + enhance contrast on the backend, and send it to the booker. Simple version of what Microsoft did, triggered automatically by our occupancy detection.

---

## 8. The assistant: LLM on top of sensor data

| Paper | Key idea for us |
|---|---|
| **School digital twin chatbot** (arXiv 2609.05452): LLM chatbot over real IoT data from school buildings, using an agentic pipeline with tools that navigate school → room → sensor. [Link](https://arxiv.org/html/2609.05452) | **Copy this architecture:** give the LLM tools like `get_rooms()`, `get_room_status(room)`, `get_bookings(room)`, `claim_room(room)`. Don't dump raw data into the prompt. |
| **Flash-Fusion** (arXiv 2511.11885): dumping raw sensor data into an LLM is slow, costly and causes made-up answers. Use query plans instead. [Link](https://arxiv.org/html/2511.11885) | Backend computes the status (occupied / ghost / free), and the LLM only explains it. |
| **LLMs + Model Context Protocol (MCP) for IoT data** (Sensors 2026). [Link](https://www.mdpi.com/1424-8220/26/4/1193) | If someone on the team knows MCP, expose our backend as MCP tools. Modern and impressive. |
| **LLM utilization analysis in smart buildings** (Springer 2026). [Link](https://link.springer.com/article/10.1007/s44397-026-00081-x) | Combining booking + sensor + facility data gives insights no single system can. That's our core idea. |
| **Edge LLMs for IoT** (arXiv 2606.22496): cloud LLMs raise latency and privacy concerns. [Link](https://arxiv.org/html/2606.22496v1) | Privacy argument: only room status goes to the LLM, never images or audio. |

---

## 9. Real campus rules (to set our grace period)

| University | Rule |
|---|---|
| Georgia Tech | After 10 minutes without check-in, the room goes back to open use. [Link](https://www.library.gatech.edu/index.php/news/new-fall-2024-users-breakout-and-study-rooms-must-check) |
| University of Waterloo | Not claimed within 15 minutes = no-show, may be cancelled. [Link](https://uwaterloo.ca/lib/services/study-rooms) |
| UCL | Must check in within 30 minutes or the booking is released. [Link](https://library-help.ucl.ac.uk/faq/248954) |
| TU Munich library | QR check-in required for every reservation slot. [Link](https://www.ub.tum.de/en/reservation-checkin) |
| University of Portsmouth | Must re-scan a wall box each hour, or the room shows as available. [Link](https://www.library.port.ac.uk/w751.html) |

**For us:** universities already release rooms after 10–30 minutes, but they need **manual check-in** (QR codes, desks, wall boxes). We replace the manual step with **automatic presence detection**. Use **15 minutes** as the default (shortened for the demo).

---

## 10. Datasets (if we want realistic simulated data)

- **UCI Occupancy Detection** (Candanedo & Feldheim, 2016): temperature, humidity, light, CO2 + occupied yes/no, about 20k rows. [UCI](https://archive.ics.uci.edu/dataset/357/occupancy+detection)
- **UCI Room Occupancy Estimation** (2023): temperature, light, **sound**, CO2, PIR + **number of people (0–3)**. [UCI](https://archive.ics.uci.edu/dataset/864/room+occupancy+estimation)
  → Use it to make our simulated rooms behave realistically, or for the stats slide.

---

## 11. How to use this research in the pitch

1. **Problem slide:** "Industry reports: up to 30–40% of room bookings are no-shows." (Section 1)
2. **"Why not just a motion sensor?"** PIR misses people sitting still → our system would kick out students who are studying quietly. We fuse camera + mic. (Section 4)
3. **"Isn't a camera creepy?"** On-device, low-res, only numbers leave the room, a design used in research. (Section 5)
4. **"Universities already have check-in."** Yes, manual (QR, desks). Ours is automatic and fair. (Section 9)
5. **Novelty:** related work does occupancy **or** lost items **or** whiteboard capture. We combine them around the booking, so the room knows who to notify. (Sections 2, 6, 7)
