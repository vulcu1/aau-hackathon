# Nexus demo room data

The Ask the Room scenario takes place at Nexus in Klagenfurt. The dataset combines the Nexus floor plans with team estimates of room use and bookability for the simulation. [Nexus venue](https://www.sparkasse.at/kaernten/nexus)

The floor-plan screenshots came from the AAU campus plan. **O.1.09** is the meeting room on floor 1 used in the demo. The prototype's capacity estimates and booking rules are assumptions. [AAU campus plan](https://campusplan.aau.at/)

The original editable room sheet records the team's room classifications. [Room list](https://claude.ai/artifact/RJMKQFBGH5nHKjDjncsj3y)

## Files

| File | What it is |
|---|---|
| `rooms.json` | Room data for the web app and backend: id, floor, label, type, bookable, clickable, notes. |
| `rooms.csv` | The same list as a table (opens in Excel / Sheets). |
| `floorplans/floor-0.png` | Nexus floor 0. |
| `floorplans/floor-1.png` | Nexus floor 1. |
| `floorplans/floor-2.png` | Nexus floor 2. |

## Summary

| Floor | What it is | Bookable | Open areas | Map only / hidden |
|---|---|---|---|---|
| 0 | Social floor: café, lounge, gaming room, event room, entrance | 2 (event room, meeting room) | 4 (lounge, café, gaming room, under the stairs) | 13 |
| 1 | Bookable rooms + private offices + big meeting room O.1.09 | 14 | 0 | 17 |
| 2 | Bookable rooms + private offices | 16 | 0 | 20 |
| **Total** | | **32** | **4** | **50** |

## Assumptions used in the demo

- **Rooms with a small corridor in front** (O.1.C, O.1.D, O.1.E, O.2.B, O.2.D, O.2.E, O.2.F) lead to **private offices**. Not bookable.
- **Rooms whose door opens straight onto the main hallway** are **bookable** (assumed).
- **The central core** (opposite the stairs) holds staff rooms: kitchen, server room, service room.
- **Stairs, toilets and the elevator** are in the same spot on every floor.

## How the app uses the fields (`rooms.json`)

| Field | Values | Meaning |
|---|---|---|
| `type` | `bookable_room`, `meeting_room`, `event_room`, `open_area`, `office`, `staff_only`, `corridor`, `vestibule`, `toilet`, `stairs`, `elevator`, `other` | What the room is. |
| `use` | `bookable`, `open_area`, `map_only`, `hidden` | How the app treats it. |
| `bookable` | `true` / `false` | Can be booked and claimed. Ghost-booking detection runs on these. |
| `clickable` | `true` / `false` | Shows details when clicked (bookable rooms and open areas). |
| `confidence` | `high`, `medium`, `low` | How sure we are about the type. |

Rooms without a number on the map got a made-up id, for example `O.0.event-room` or `O.0.meeting-room`.

## Candidate demo rooms

- **O.1.09 (big meeting room):** the ghost-booking room. Booked, but empty.
- **O.0.14 (lounge):** lost items and "quiet spot" suggestions.
- **O.0.I (gaming room) vs. lounge booths:** "lively" vs. "calm" spaces for the vibe finder.
