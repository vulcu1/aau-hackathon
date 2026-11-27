# CLAUDE.md: project memory

Living notes for this project. Claude reads this at the start of every session
and **must keep it up to date**: whenever a decision is made, a convention is
set, something is set up, or a gotcha is found, add or update it here.
Keep entries short. Remove anything that is no longer true.

## Project
- **Ask the Room**: Smart Campus Room Assistant (Infineon Challenge 01, AAU hackathon).
- Detects **ghost bookings** (room booked but empty) by comparing the booking
  calendar with real occupancy from an XIAO ESP32-S3 Sense board per room.
- Full pitch, architecture and roadmap: see [README.md](README.md).
- Hardware runs in the [Velxio simulator](https://velxio.dev/xiao-esp32s3-sense-simulator/).

## Repo
- GitHub: https://github.com/vulcu1/aau-hackathon (branch `main`)
- Local root: `~/Desktop/hackathon/Codebase` (moved up from `Codebase/aau-hackathon` on 2026-11-27)
- Planned layout: `/firmware`, `/backend`, `/web`, `/docs`. None created yet.

## Architecture (planned)
- Board → MQTT (JSON) → Backend ↔ HTTP ↔ Web app.
- Sensor message: `{room, present, count, noise_db, confidence, last_seen}`.
- Ghost rule: booked + no presence 15 min → suspected → notify booker →
  no reply 5 min → released → claimable. Presence or "I'm here" keeps booking.
  Times shortened for the demo.
- Privacy: no images or audio leave the board, only numbers.

## Decisions
- _(none yet: tech stack for backend/web still open)_

## Conventions
- **Git/GitHub: the user runs every command that changes anything.** Claude
  never runs commit, push, pull, merge, checkout, branch, reset, stash, etc.
  Claude only suggests the exact commands to run. Read-only use is fine
  (`git status`, `git log`, `git diff`, viewing GitHub).

## Status / progress
- [x] README with pitch and plan
- [x] .gitignore, CLAUDE.md
- [ ] Firmware
- [ ] Backend
- [ ] Web app

## Gotchas / notes
- _(add things that broke or were surprising)_
