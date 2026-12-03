# Door Unit: Build Specification

Version 1.1, revised 3 December 2026 for a Samsung Galaxy A03 door unit and local-first development. The reader is Claude Code, working in an empty git repository, with one human (the owner) who reviews the work at the end of every phase.

## 0. How to work on this project

Read this whole file before writing any code. Then work one phase at a time (section 12). At the end of each phase:

1. Run that phase's acceptance tests.
2. Write a short summary covering what changed, what was measured, and what is still uncertain.
3. Commit, then stop and wait for the owner. Do not begin the next phase on your own.

Rules that apply everywhere:

- Use TypeScript in strict mode and ES modules on the server and console. The door client is built for current Chrome on Android (section 7).
- Keep dependencies few. Before adding a package, say why the standard library or an existing dependency will not do.
- Pin exact versions through the lockfile. Prefer package versions that were published at least two weeks ago.
- Never hardcode secrets. Read them from environment variables. Never commit `.env`, model files, snapshots or the database.
- Log with `pino`. Never log tokens, passwords, face embeddings or image bytes.
- Every number that matters (thresholds, timeouts, sizes) lives in the config file (section 11), not in code.
- When this spec and reality disagree (a flag changed, a package moved, a model link died), trust reality, fix it, and note the change in `docs/DEVIATIONS.md`.
- Where this spec says "ask the owner", stop and ask. Do not guess.
- The three parts (server, door client, console) are packages in one monorepo so that the shared protocol types cannot drift apart. If the owner prefers three repositories, ask first, then publish `packages/shared` as a private package.
- Development is local first. Phases 0 to 9 run entirely on the owner's laptop (see "Local development mode" in section 12). Never run `gcloud`, never create or change any cloud resource, and never deploy. Deployment is phase 10 and the owner will do it separately.

The owner writes JavaScript and Node comfortably, so keep the code plain and readable. Prefer a short, well named function over a clever one.

## 1. Goal and scope

An old Android phone (a Samsung Galaxy A03) sits at the front door and acts as a camera, doorbell and intercom. It sends images to a small server in the cloud. The server decides whether something worth knowing about happened: an unknown person at the door, or someone pressing the bell. It ignores cats, dogs, vehicles and recognised family members. It tells the owner through an admin console in a laptop browser and through a push message on the owner's phone. The owner can open a live view and talk to the visitor from anywhere, including from the office.

The system has three parts.

| Part | What it is | Where it runs |
|---|---|---|
| Part 1, server | Node service that ingests frames, detects motion, runs a small local vision model, decides on alerts, sends notifications, relays signalling | Free Google Cloud VM |
| Part 2, door client | A web page with no framework. Captures camera and mic, sends frames, shows a doorbell button, plays visitor audio | Chrome on the Samsung Galaxy A03 |
| Part 3, console | React single page app. Dashboard, alerts, live view, talk button, family enrollment, settings | Browser on the owner's laptop |

Non-goals for version 1: continuous recording, cloud AI services by default, smart lock control, more than one home, a native mobile app, any use of the other old devices (iPhones, iPad, Lumia, Galaxy S7), and support for any browser other than current Chrome on Android on the door unit.

## 2. Verified constraints

These facts were checked against Google's documentation on 3 December 2026. Re-check anything in the "Free tier" rows before you rely on it, because Google can change the free tier with 30 days of notice.

### 2.1 Free tier rules for Compute Engine

| Fact | Source |
|---|---|
| One non-preemptible `e2-micro` VM per month is free, in `us-west1` (Oregon), `us-central1` (Iowa) or `us-east1` (South Carolina) | https://docs.cloud.google.com/free/docs/free-cloud-features |
| 30 GB-months of standard persistent disk is free. This is a monthly total across all disks on the billing account, not a boot disk allowance | same page |
| 1 GB per month of outbound data from North America to all destinations except China and Australia is free. Anything beyond that is billed at standard rates | same page |
| The e2-micro limit is by hours, not instances. Running two e2-micro VMs would use the monthly hours twice as fast | same page |
| A billing account is required, and limits apply per billing account. New accounts get a 90 day, $300 trial. When the trial ends the owner must upgrade to a Paid billing account to keep the VM. The free tier stays free after upgrading, and only usage above it is billed | same page |
| Free tier usage does not roll over to the next month | same page |
| The free tier has no end date, but Google may change limits with 30 days of notice | same page |
| Always Free usage limits apply to the Premium network tier but not to the Standard network tier. Keep the default Premium tier | https://cloud.google.com/network-tiers/pricing |
| Ingress (data coming into the VM) is free | same page |

Points that were not on the pages above and come from general knowledge, so verify them in the console while creating the VM:

- The default boot disk type for e2 machines is Balanced persistent disk, which is not free. The disk type must be set to Standard persistent disk (`pd-standard`).
- An e2-micro has 2 shared vCPUs with 1 GB of RAM. The sustained CPU share is small and short bursts are allowed, so continuous heavy computing will be throttled.
- Plain Ubuntu and Debian images carry no licence fee. Premium images (Ubuntu Pro, RHEL, SUSE) do. The console shows the price while you pick the image.
- Do not choose a Spot or preemptible VM. The free offer covers non-preemptible only.

### 2.2 What the 1 GB egress limit means for the design

This is the constraint that shapes the whole architecture. The VM may send out only 1 GB per month for free, but it may receive unlimited data. So:

- The phone may send frames to the server all day (free ingress).
- Anything the server sends out is rationed: alert snapshots, console pages, push notifications, and any live video that passes through the VM.
- Live video and two-way audio must travel directly between the phone and the laptop with WebRTC. The VM only introduces them to each other (signalling). Media bytes then bypass the VM completely and cost nothing.
- Relaying live video through the VM is only a guarded fallback (section 6.9).

### 2.3 The door unit: Samsung Galaxy A03 (Android 13, Chrome)

Phones available to the owner, and the role of each:

| Phone | Role | Notes |
|---|---|---|
| Samsung Galaxy A03 | primary door unit | Android 13, Chrome 158 (confirmed by the owner on 3 December 2026), 5000 mAh battery, microUSB, Unisoc T606 chip, 3 or 4 GB RAM, 5 MP fixed focus front camera, 48 MP rear camera with autofocus. Cheap to risk |
| Oppo F17 (CPH2095) | spare, and the fallback if the A03 front camera is too weak for face recognition | Snapdragon 662, Android 10 or 11, USB-C. Chrome keeps updating only while Google's minimum stays at Android 10 |
| iPhone 11 | not used | the most valuable phone, so it stays away from the mounting spot |
| Galaxy S7, iPhone 6s, Nokia Lumia, iPad 4 | not used | frozen or unusable browsers |

What this means for the code:

- Target the A03's Chrome. Build the door client with esbuild `--target=chrome110`, use feature detection for anything newer, and test on the real phone.
- Camera and microphone need HTTPS, or `localhost` during development. In production Caddy provides a real certificate, so nothing has to be installed on the phone. In Chrome's site settings the owner sets camera and microphone to Allow for the site so there are no repeated prompts.
- Chrome's autoplay policy blocks sound until the user taps. The door page therefore has a Start button the owner presses once when installing the phone. If Chrome reloads the page later and audio is blocked, video, motion alerts and the bell must keep working, and the page shows "Tap to enable audio".
- The Screen Wake Lock API (`navigator.wakeLock.request("screen")`) is available in Chrome. It is released when the page is hidden or the screen turns off, so request it again on `visibilitychange`. Keep a hidden looping video as a fallback. The owner also turns on Stay awake in Developer options (Appendix A).
- Samsung's battery management can still stop Chrome. The settings in Appendix A are required, and the client must survive being killed (watchdog and auto resume, section 7.3).
- The A03 has an entry level chip. Keep the door client light: a small canvas, a low frame rate, no heavy per frame work, and no in-browser detector in version 1. Measure CPU use and phone temperature in phase 2.
- The front camera is the default (`capture.facingMode` is `"user"` in the config) because the screen with the bell button faces the visitor. The rear camera is sharper but faces away from the visitor. The owner decides after the phase 6 measurements.
- The A03 charges over microUSB, so use a good cable and a charger that stays cool.
- The phone opens this one site only. No Google account, no other apps in use, and Chrome auto update stays on over Wi-Fi.

### 2.4 Network constraints on the owner's side

- The office laptop is managed by an employer. The console must work as a plain website in a browser, with no installs and no admin rights.
- Corporate networks often block UDP, unusual ports and sometimes WebSockets to unfamiliar hosts. Everything except WebRTC media runs over port 443. A TURN fallback on TCP 443 is specified in phase 7 but is off by default.
- Streaming video from a home through a work device may be against workplace policy. This is the owner's call. Do not build anything that tries to hide the traffic.

## 3. Architecture

```
 Samsung A03 (Chrome, Android)         GCP e2-micro (Ubuntu 24.04)                 Owner laptop (browser)
 +--------------------------+  WSS     +---------------------------------+  WSS   +----------------------+
 | door client              | frames   | Caddy :443 (automatic TLS)      | events | console (React)      |
 |  camera, mic, speaker    |--------->|   reverse proxy to Node :8080   |<------>|  dashboard, alerts   |
 |  doorbell button         |<-------->|   serves console static files   |        |  live view, talk     |
 +--------------------------+ control  | Node server (Fastify)           |        |  family, settings    |
        ^                              |   ingest, motion, event engine  |        +----------------------+
        |                              |   inference worker (ONNX)       |                   ^
        |                              |   SQLite, snapshots on disk     |                   |
        |                              |   notifier: ntfy, Telegram,     |                   |
        |                              |             Web Push (later)    |                   |
        |                              +---------------------------------+                   |
        |                                                                                    |
        +----------------- WebRTC audio and video, peer to peer (TURN only as fallback) -----+
```

### 3.1 The four data paths

1. Analysis path. The door client sends small JPEG frames over a WebSocket to the server. Idle rate is about 1 frame per second, and the server raises it when motion starts. The server throttles the rate through config messages, so the phone needs no intelligence.
2. Control path. The same WebSocket carries small JSON messages: hello, config, bell press, health, and WebRTC signalling.
3. Alert path. When the event engine decides to alert, the server stores a snapshot and sends it to the console over its WebSocket, to ntfy or Telegram, and later to Web Push.
4. Live path. The console asks for a live session. The server relays the request to the door client, which starts a WebRTC call with the console. Video and audio flow directly between the two browsers.

### 3.2 Estimated egress per month (measured on the real VM in phase 10)

These are estimates. Phase 10 measures the real figures on the VM and updates this table.

| Traffic | Estimate | Counts against the 1 GB? |
|---|---|---|
| Frames from phone to VM at 1 to 4 per second | about 1 GB per day | No, ingress is free. Check the home internet plan for upload caps |
| Alert with snapshot sent to console and one push service | about 150 KB per alert, so about 90 MB for 20 alerts a day | Yes |
| Console page load (gzipped bundle) | about 300 KB each | Yes |
| Event JSON and status messages | a few MB | Yes |
| Live video and audio, peer to peer | 0 through the VM | No |
| Live video relayed by the VM as JPEG frames (fallback) | roughly 100 to 200 MB per hour | Yes |
| Live video relayed by TURN (fallback) | roughly 200 MB per hour | Yes |

The baseline should stay under about 150 MB a month, leaving room for a few hours of fallback relay.

## 4. Repository layout

Use npm workspaces in a single repository.

```
door-unit/
  package.json                 workspaces, shared scripts
  tsconfig.base.json
  SPEC.md                      this file
  docs/
    DEVIATIONS.md              any place reality differed from this spec
    RUNBOOK.md                 how to operate, update, back up, recover
    PHONE_SETUP.md             step by step phone installation
  packages/
    shared/                    protocol types and zod schemas used by all three parts
    server/                    Part 1
      src/
        index.ts               startup, wiring
        config.ts              load and validate config
        http/                  routes, static files, auth endpoints
        ws/                    door and console socket handlers
        auth/                  password hashing, sessions, device tokens
        pipeline/              motion, event engine, snapshot store
        inference/             worker process, detector, face pipeline
        notify/                ntfy, telegram, webpush, console channel
        describe/              optional LLM describer (off by default)
        egress/                byte counters and budget guard
        db/                    SQLite schema and queries
      test/
    door-client/               Part 2, built with esbuild to one HTML plus one JS file
    console/                   Part 3, Vite, React, TypeScript
  models/
    MODELS.md                  model names, licences, download URLs, SHA256 sums
    (model files are downloaded by a script and never committed)
  fixtures/                    test images and recorded frame sequences
  deploy/
    gcloud-create-vm.sh        VM creation commands
    Caddyfile
    door-server.service        systemd unit
    setup-vm.sh                swap, packages, firewall, unattended upgrades
    duckdns-update.sh          dynamic DNS updater (if DuckDNS is used)
    deploy.sh                  build locally, rsync to the VM, restart
```

## 5. Protocol

All traffic is over `wss://<hostname>/...`. Define every message as a zod schema in `packages/shared` and validate on receipt at both ends. Drop and log (without payload) anything that fails validation. Keep every message small.

### 5.1 Endpoints

| Endpoint | Used by | Auth |
|---|---|---|
| `GET /` and static files | console | none for the login page, session cookie for everything after |
| `POST /api/login`, `POST /api/logout` | console | password, rate limited |
| `GET /door` | phone | page itself is public, but useless without a device token |
| `POST /api/pair` | phone | one time pairing code, returns a long device token |
| `WS /ws/door` | phone | device token in the first message |
| `WS /ws/console` | console | session cookie |
| `GET /api/events`, `GET /api/events/:id/snapshot` | console | session cookie |
| `GET/PUT /api/settings`, `/api/people`, `/api/egress`, `/api/health` | console | session cookie |

### 5.2 Door to server

Text messages are JSON with a `t` field.

| `t` | Payload | When |
|---|---|---|
| `hello` | `{token, clientVersion, userAgent, caps:{webrtc, mic, speaker}}` | first message after connect |
| `bell` | `{id, ts}` | the doorbell button was pressed |
| `status` | `{ts, fps, width, height, uptimeSec, visibility, rtcState}` | every 15 seconds |
| `rtc` | `{sessionId, kind:"offer"\|"ice", data}` | WebRTC signalling |
| `live_state` | `{sessionId, state:"started"\|"ended"\|"failed", reason?}` | live session changes |
| `ping` | `{ts}` | every 10 seconds |

Frames are binary messages with this layout (all integers big endian):

| Bytes | Content |
|---|---|
| 0 | message type, `0x01` for a frame |
| 1 to 4 | uint32 sequence number |
| 5 to 12 | float64 capture time in milliseconds since the Unix epoch |
| 13 to 14 | uint16 length of the hints JSON (0 if none) |
| 15 to 15+n | hints JSON as UTF-8 (reserved for a future phone side brain) |
| rest | JPEG bytes |

### 5.3 Server to door

| `t` | Payload | When |
|---|---|---|
| `welcome` | `{deviceId, config}` | reply to a valid `hello` |
| `config` | `{fps, width, height, quality, gate, facingMode}` | whenever the server wants to change capture settings |
| `start_live` | `{sessionId, iceServers}` | the console asked for a live session |
| `stop_live` | `{sessionId}` | the console ended it |
| `rtc` | `{sessionId, kind:"answer"\|"ice", data}` | WebRTC signalling relayed from the console |
| `bell_ack` | `{id}` | the console acknowledged the bell, so the phone can show "on its way" |
| `reject` | `{reason}` | bad token, then the server closes the socket |

### 5.4 Console and server

| Direction | `t` | Payload |
|---|---|---|
| server to console | `snapshot_state` | current door status, settings summary, egress meter, last 20 events |
| server to console | `event` | a new event record (alert, quiet log entry, or bell) |
| server to console | `door_status` | online or offline, fps, last frame time |
| server to console | `egress` | updated meter |
| server to console | `rtc` | signalling relayed from the door |
| console to server | `live_request` | `{}` to start a live session |
| console to server | `live_end` | `{sessionId}` |
| console to server | `rtc` | `{sessionId, kind:"answer"\|"ice", data}` |
| console to server | `ack` | `{eventId}` to acknowledge an alert or bell |
| console to server | `ping` | `{ts}` |

## 6. Part 1: the server

### 6.1 Stack

Node (current LTS), Fastify with `@fastify/websocket`, `@fastify/static`, `@fastify/cookie`, `@fastify/rate-limit`, `zod`, `pino`, `better-sqlite3`, `sharp` for resizing and cropping, `onnxruntime-node` for inference, and `web-push` in a later phase. Hash passwords with `node:crypto` scrypt so no native password library is needed. Caddy sits in front for TLS and static files.

Memory is tight (1 GB total). Start Node with `--max-old-space-size=192`. Call `sharp.cache(false)` and `sharp.concurrency(1)`.

### 6.2 Modules

1. `auth`: login, sessions, pairing codes, device tokens, rate limiting.
2. `ws`: separate handlers for door and console sockets, with heartbeat and reconnect friendly behaviour. Only one door device is active at a time in version 1, but store a `deviceId` everywhere so more can be added later.
3. `pipeline/motion`: cheap motion detection on every frame.
4. `pipeline/engine`: the event state machine (section 6.4).
5. `inference`: a separate child process that holds the ONNX models (section 6.5).
6. `pipeline/snapshots`: stores event snapshots on disk and enforces retention.
7. `notify`: channels for console, ntfy, Telegram, and later Web Push.
8. `egress`: counts bytes sent and enforces the budget (section 6.9).
9. `describe`: optional natural language description of an unknown visitor through an LLM API. Disabled by default and built last.
10. `db`: SQLite schema and small query functions.

### 6.3 Motion detection (runs on every frame, must be cheap)

1. Decode the JPEG and resize it to 64 by 48 grayscale with `sharp`.
2. Compare it with a running background (exponential moving average, alpha 0.05, configurable). Count the share of pixels that differ by more than a per pixel threshold (default 18 out of 255).
3. A frame is "moving" when the changed share is above `motion.minAreaPct` (default 1.5 percent) and below `motion.maxAreaPct` (default 70 percent, to ignore sudden lighting changes such as a cloud or a light switch).
4. Motion is "started" after `motion.consecutiveFrames` moving frames in a row (default 2).
5. Support ignore regions: a list of rectangles, drawn in the console on a snapshot, that are excluded from the comparison (a tree that sways, a street).
6. After a long still period, reset the background so slow light changes do not accumulate.

### 6.4 Event engine

States: `IDLE`, `ANALYZING`, `COOLDOWN`.

- `IDLE`: the server tells the door to send `fps.idle` frames per second (default 1). On motion start, switch to `ANALYZING` and send `fps.active` (default 4).
- `ANALYZING`: for up to `analysis.windowMs` (default 4000), run the detector on incoming frames. At most one inference is in flight. Frames that arrive while the worker is busy are skipped, never queued. Keep the best candidate frames in memory.
- Person decision: a person is confirmed when at least `analysis.personMinFrames` frames (default 2) contain a person at or above `detector.personThreshold` (default 0.5), or one frame at or above `detector.personStrongThreshold` (default 0.75).
- Animal decision: if there is no confirmed person and a cat, dog, or other configured animal class is detected, the event is `animal`.
- Vehicle decision: configured classes such as car, motorcycle, bus, truck give a `vehicle` event.
- If nothing is recognised, the event is `motion_only`.
- For a confirmed person, run the face pipeline (section 6.6) on up to 3 of the best frames. The outcome is `person_family` (one family member matched with enough votes), `person_unknown` (a face was found and matched nobody), or `person_unclear` (no usable face found, such as someone with their back to the camera or a hood and cap).
- Leaving `ANALYZING`: finalise after the window, choose the best snapshot (highest person confidence, largest box, face visible if possible), save it, write the event row, run the notification policy, then move to `COOLDOWN`.
- `COOLDOWN`: for `cooldown.sec` (default 90) suppress further alerts of the same kind. A `person_unknown` or `person_unclear` event is never suppressed by an earlier `person_family` event. Return to `IDLE` after `motion.quietMs` (default 5000) without motion and restore the idle frame rate.
- A doorbell press is its own event (`bell`). It always alerts, is debounced for 3 seconds, and is never held back by cooldown or quiet hours.

### 6.5 Notification policy (defaults, editable in the console)

| Event | Console feed | Push (ntfy or Telegram) | Sound in console |
|---|---|---|---|
| `bell` | yes | yes, high priority, with snapshot | yes, repeating chime until acknowledged |
| `person_unknown` | yes | yes, with snapshot | yes, single alert |
| `person_unclear` | yes | yes, with snapshot, wording "Person at the door, face not clear" | yes, single alert |
| `person_family` | yes, shown quietly | optional, off by default | no |
| `animal` | yes, collapsed | no | no |
| `vehicle` | yes, collapsed | no | no |
| `motion_only` | yes, collapsed, off by default | no | no |

Support quiet hours (for example 23:00 to 06:00) where unknown persons still alert but family and animal events are not shown at all.

### 6.6 Local vision models

Run all inference in a child process (`child_process.fork`) so that the models can be loaded on demand, and the process can exit after `inference.idleUnloadSec` (default 120) to give the memory back. The worker talks to the server over IPC and handles one job at a time.

Detector:

- Use an object detector trained on COCO (it knows person, cat, dog, bird, car and so on), exported to ONNX, ideally int8 or fp16 quantised, at 320 by 320 input.
- Wrap it behind an interface so the model can be swapped:

```ts
interface Detector {
  load(): Promise<void>;
  detect(jpeg: Buffer): Promise<Detection[]>; // {label, score, box:[x,y,w,h] in 0..1}
  unload(): Promise<void>;
}
```

- Candidates with permissive licences include YOLOX-Nano and SSDLite with a MobileNetV2 backbone. YOLOv8n and YOLO11n are popular and accurate but are licensed AGPL-3.0, which is fine for private use but the owner should know. Verify the licence and the download source of whichever model you pick, and record the name, source URL, licence and SHA256 in `models/MODELS.md`. Write a `scripts/fetch-models.sh` that downloads and checks them.
- Set `intraOpNumThreads` to 1 or 2 and test both.

Face pipeline (phase 6, only if the owner opts in after phase 5):

- A small face detector (for example SCRFD 500M or a BlazeFace class model), then crop and align the face, then a small embedding model (MobileFaceNet class, 128 or 512 dimensions).
- Compare embeddings with cosine similarity against each person's enrolled embeddings. A person matches when the mean of their top 3 similarities passes `faces.matchThreshold`. Do not hardcode a threshold from memory. The value depends on the model, so build the calibration tool described in phase 6 and set the default from measured data.
- Check the licence of the face model weights. Some popular pretrained face weights restrict commercial use. A private home project is fine, but record the terms in `models/MODELS.md`.

Performance and memory gates. In phase 5, measure inside an environment that approximates the e2-micro: a Linux container or WSL session limited to about 1 GB of memory and roughly half a CPU core, with a 2 GB swap file. If the owner's laptop cannot run that, say so and report laptop numbers with that caveat. The numbers only become final when they are measured again on the real VM in phase 10:

| Measurement | Required |
|---|---|
| Detector latency per 320 pixel frame on the e2-micro | under 1.5 seconds (target under 800 ms) |
| Worker resident memory with the detector loaded | under 250 MB |
| Whole VM memory with server, Caddy and worker running | leaves at least 150 MB free before swap |
| CPU throttling during a 10 minute stress test | alerts still arrive within 8 seconds |

If the detector misses these gates, stop and report to the owner with the numbers. The planned fallbacks are a smaller input size, a smaller model, running the detector on the phone (section 7.6), or moving to a larger VM at a small monthly cost. Do not quietly lower the bar.

### 6.7 Storage

SQLite in the data directory with `journal_mode=WAL`. Snapshots are JPEG files on disk, named by event id. No video is recorded and frames are never written to disk except for event snapshots (and fixtures the owner explicitly records in a debug mode).

Tables (columns shown in short form, add what you need):

- `devices(id, name, token_hash, created_at, last_seen_at, revoked_at)`
- `pairing_codes(code_hash, expires_at, used_at)`
- `sessions(id_hash, created_at, expires_at, ip, user_agent)`
- `events(id, ts, device_id, kind, detail_json, snapshot_path, acked_at, notified_channels)`
- `people(id, name, created_at)`
- `face_embeddings(id, person_id, vector BLOB, source, created_at)`
- `settings(key, value_json)`
- `egress_daily(day, category, bytes)`

Retention: delete snapshots and events older than `retention.days` (default 14) with a nightly job. Also enforce a disk budget of `retention.maxDiskMB` (default 5000) by deleting the oldest snapshots first. The disk is 30 GB and the OS needs room.

### 6.8 Security requirements

The server sits on the public internet and shows the inside of a home, so treat this seriously.

- HTTPS only. Caddy redirects port 80 to 443. Set HSTS, a strict Content Security Policy for the console, `X-Content-Type-Options`, and `Referrer-Policy: no-referrer`.
- One admin password, stored as a scrypt hash in the environment file. Login is rate limited (for example 5 attempts a minute per IP) with an increasing delay after failures.
- Console sessions use a random 256 bit id in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. Sessions expire after 7 days of inactivity. Provide logout everywhere.
- The door device authenticates with a long random token created by pairing. Store only its hash. The pairing code is single use and expires in 10 minutes. The phone strips the code from the URL with `history.replaceState` right after use. A device can be revoked from the console.
- Validate every WebSocket message with zod. Enforce a maximum message size (for example 256 KB for frames). Drop connections that send too fast.
- Check the `Origin` header on WebSocket upgrades.
- The Node server listens only on `127.0.0.1`. The GCP firewall allows only ports 80 and 443 from anywhere, and SSH only from the owner's address or through IAP.
- Run the Node service as an unprivileged user under systemd with `NoNewPrivileges`, `ProtectSystem=strict`, and a writable data directory only.
- Turn on `unattended-upgrades`.
- The microphone on the phone is only active during a live session, and the phone screen shows a visible "Live session active" banner while it is.
- Data minimisation: no continuous recording, frames are processed in memory, enrollment photos are deleted after embeddings are computed (the default, configurable), and the owner can delete a person and all their embeddings from the console.
- Never expose the NVIDIA or any other API key to the phone or console.

### 6.9 Egress budget and guard

The authoritative meter is the network interface itself. Read the transmit byte counter of the VM's main interface from `/proc/net/dev` once a minute, handle counter resets after a reboot by storing the last reading, and add the difference to a running monthly total in `egress_daily`. This captures everything that leaves the VM, including Caddy's static files, TLS overhead, apt updates and SSH, which an application level counter would miss. Because the interface counter also includes traffic to destinations that Google does not bill (for example some internal Google services), it slightly overestimates, which is the safe direction. In addition, count bytes by category in the Node server (`console_ws`, `notify`, `relay`, `turn`) so the console can show where the traffic comes from. Store the category totals in `egress_daily` too. In local development there is no VM interface to read, so set `egress.source` to `app` (application level counters only) and unit test the `/proc/net/dev` reader against a fake file.

| Share of the 1 GB monthly budget used | Behaviour |
|---|---|
| under 60 percent | normal |
| 60 percent | warn in the console and send one push message |
| 85 percent | disable JPEG relay and TURN, live view works only peer to peer |
| 95 percent | stop everything except bell and unknown person alerts, and send those without snapshots if needed |

Show the meter on the console dashboard. Make the month boundary configurable (default: calendar month in UTC) and keep a 20 percent safety margin because Google's own accounting will differ slightly. The `overheadFactor` in the config is only used for the per category application counters. Also tell the owner to confirm real usage in the Google Cloud console and to set a billing budget alert (phase 0).

## 7. Part 2: the door client (phone)

A single HTML page and a single JavaScript file built with esbuild (`--bundle --target=chrome110 --minify`), with no framework. It lives at `/door`.

### 7.1 Screen

Dark theme, large text, readable from arm's length when the owner sets it up.

1. First load, not paired: a field for the pairing code (or a link that contains it). After pairing, store the device token in `localStorage` and never show the code again.
2. Paired but not started: a large Start button. Tapping it (a user gesture) starts the camera and microphone, unlocks audio playback, requests the screen wake lock, and opens the WebSocket.
3. Running: a status line (connected, frames per second), a very large doorbell button, and a dim mode. In dim mode the page shows an almost black screen with the doorbell button faintly visible.
4. Live session active: a visible banner "Live session active".
5. On pressing the bell: strong visual feedback, a short local chime, and the text "Someone has been notified". When `bell_ack` arrives, change it to "On their way".

### 7.2 Capture

- Request `getUserMedia({video:{facingMode:{ideal:cfg.facingMode}, width:{ideal:640}, height:{ideal:480}, frameRate:{ideal:15}}, audio:{echoCancellation:true, noiseSuppression:true}})`, where `cfg.facingMode` comes from the server (`"user"` by default). If the server changes it, stop the stream and request it again.
- Keep one `MediaStream`. Attach the video to a hidden `<video playsinline muted>` element. The same stream is later used for WebRTC.
- Analysis frames: draw the video to a canvas at the size the server asks for (default 320 by 240) and call `canvas.toBlob("image/jpeg", quality)` with the server's quality (default 0.6). Send them as binary messages (section 5.2). The send loop uses `setTimeout` at the interval set by the server's `fps`. If the socket's `bufferedAmount` is high, skip the frame instead of queueing it.
- Measure how long each capture and JPEG encode takes. Skip a frame if the previous one has not finished, and include the average in `status`.
- The microphone is acquired at Start but its tracks are disabled except during a live session.

### 7.3 Staying awake and alive on Android

- Request the screen wake lock when Start is pressed, and request it again whenever `visibilitychange` shows the page visible. If the API is missing or fails, start the hidden looping video fallback (the NoSleep technique) from the same tap.
- `docs/PHONE_SETUP.md` is generated from Appendix A. It covers the battery settings, Stay awake, Wi-Fi, site permissions, installing the page to the home screen, and mounting advice.
- Offer a web app manifest (`display: "fullscreen"`, `start_url: "/door"`) so that Chrome's Add to Home screen opens the door page without the address bar. Do not add a service worker unless it turns out to be needed, and never cache API or WebSocket traffic.
- Watchdog: if no frame has been sent for 30 seconds while the page should be running, reload the page. After a reload the page resumes by itself because the camera permission is already granted and the device token is stored. Only audio may need a new tap, and in that case show "Tap to enable audio" while everything else keeps running.
- Reconnect the WebSocket with exponential backoff (1 s up to 30 s) and jitter. After reconnect, send `hello` again.
- Handle `visibilitychange`. If the page is hidden, tell the server through the next `status`. The server raises a "door unit offline" notification if it receives no frames or pings for 2 minutes (configurable).
- If encoding falls behind (the average capture and encode time is longer than the frame interval), lower the frame rate on the phone and report it in `status`.

### 7.4 Live session and talk back (WebRTC)

- On `start_live`, the door client creates an `RTCPeerConnection` with the `iceServers` from the server. Add the video track as send only and the audio track as send and receive. Enable the microphone track for the session. Create the offer and send it with `rtc`.
- Accept the console's answer and ICE candidates through `rtc` messages. The remote audio plays in an `<audio autoplay playsinline>` element that was unlocked at Start.
- When the session ends (`stop_live`, connection failure, or a 10 minute maximum), close the connection, disable the microphone track, hide the banner, and send `live_state`.
- Use perfect negotiation patterns (or at least handle glare and ICE restarts) so a flaky connection recovers.

### 7.5 What the client must not do

No face or object recognition in version 1, no storage of images, no analytics, and no external requests except to the server's own origin and the configured ICE servers.

### 7.6 Future local brain (design for it now, build it later)

Define a gate interface and ship only the default one:

```ts
interface GateResult { send: boolean; hints?: Record<string, unknown>; }
interface FrameGate {
  name: string;
  evaluate(frame: ImageData, ctx: { fps: number; ts: number }): Promise<GateResult>;
}
// v1: AlwaysSend always returns { send: true }.
// Later: PixelMotionGate (cheap), PersonGate (small TF.js detector), both optional.
```

The server's `config.gate` value selects which gate runs (`always` by default). Any `hints` are serialised into the frame header (section 5.2) so the server can use them without a protocol change. This keeps the phone simple today and gives the owner a path to filter on the phone later, which also cuts upload bandwidth and server CPU. The A03 has an entry level chip, so a cheap pixel based gate is realistic and a neural detector in the browser needs benchmarking before anyone commits to it.

## 8. Part 3: the admin console (laptop)

Vite, React and TypeScript. Keep it light: React Router, a small store such as zustand, and plain CSS or CSS modules. No heavy UI kit, because the gzipped bundle should stay under 300 KB so each page load costs little egress. Build output is static files served by Caddy.

### 8.1 Pages

1. Login. One password field. Show a clear error on failure and on rate limiting.
2. Dashboard. Door status (online or offline, last frame time, current frame rate), the last 20 events as cards with snapshot thumbnails and labels, the egress meter, and system health (server memory, CPU, inference latency, disk use).
3. Live. A button to start a live session, the remote video, a mute toggle for the visitor's audio, and a push to talk button (hold to speak). Show connection quality and whether the connection is peer to peer or relayed. Show a notice when the egress guard has disabled relays.
4. Events. A filterable grid by kind and date. Event detail shows the snapshot, detection boxes, scores, and why the decision was made. Actions: "this person is family" (adds an embedding from the snapshot after confirmation), "false alarm" (stores a note for tuning), and delete.
5. Family. Enrollment wizard: add a person, upload 5 to 10 photos in varied light and angles, show detected face boxes for confirmation, compute embeddings on the server, and run a test match. Delete a person and all their data with one click.
6. Settings. Sensitivity sliders (motion area, person threshold), cooldown, quiet hours, ignore regions drawn on the latest snapshot, which kinds trigger push, notification channels and a "send test notification" button, device pairing and revocation, retention.
7. Diagnostics. Recent log lines (redacted), model benchmark results, and the last 50 WebSocket connection events.

### 8.2 Alerts in the browser

- Ask for notification permission on first login. Use the Notification API with a short title and the snapshot as the image.
- For a bell, play a clear chime in a loop until acknowledged, flash the tab title, and keep the notification open (`requireInteraction: true`).
- Be honest in the UI: browser notifications and sound only work while the console tab is open. The phone push channel (ntfy or Telegram) covers the closed tab case. A later phase adds Web Push so the laptop browser can be notified with the tab closed, as long as the browser is running.

### 8.3 Live session flow

1. The console sends `live_request`. The server relays `start_live` to the door, with ICE servers.
2. The door sends an offer through `rtc`. The server forwards it to the console.
3. The console sets the remote description, adds its own audio track with `enabled = false`, creates the answer, and sends it back.
4. Push to talk sets `enabled = true` while the button is held. Echo cancellation is on for both microphones.
5. Either side can end it. The server also ends a session that has been idle too long.

## 9. Deployment on Google Cloud

This section is for phase 10, which the owner will do separately. Claude Code writes the files described here during phase 8, marks them untested, and never runs any `gcloud` command or touches a cloud resource.

### 9.1 Create the VM (free tier safe)

The owner runs these once after the Google Cloud account exists. Claude Code may prepare the scripts and run them only if the owner has authenticated `gcloud` and says so. If a flag is rejected, check `gcloud compute instances create --help` and record the fix in `docs/DEVIATIONS.md`.

```bash
gcloud compute instances create door-unit \
  --zone=us-central1-a \
  --machine-type=e2-micro \
  --image-family=ubuntu-2404-lts-amd64 \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=30GB \
  --boot-disk-type=pd-standard \
  --tags=https-server

gcloud compute firewall-rules create door-allow-web \
  --direction=INGRESS --allow=tcp:80,tcp:443 --target-tags=https-server
```

The zone may be any zone in `us-central1`, `us-east1` or `us-west1`. Before choosing, the owner should measure round trip time from home and from the office (for example with a browser based ping test against each region) and pick the lowest. Do not use Spot or preemptible provisioning. Do not switch to the Standard network tier. Do not create a second e2-micro VM.

Tighten SSH. The default network allows SSH from anywhere. Restrict it to the owner's current address, or use Identity Aware Proxy (source range `35.235.240.0/20`) and remove the open rule.

Write `deploy/verify-free-tier.sh`. It runs `gcloud compute instances describe` and prints the machine type, zone, boot disk type and size, scheduling model, and external IP. It exits with an error and a clear message if any value would leave the free tier (machine type other than `e2-micro`, region outside the three, disk type other than `pd-standard`, total disk above 30 GB, preemptible or Spot).

### 9.2 Set up the VM (`deploy/setup-vm.sh`)

- Create a 2 GB swap file, set `vm.swappiness=20`, and make it permanent.
- Install Caddy from its official apt repository, Node LTS from the official source, and `unattended-upgrades`. Check current official install instructions at build time.
- Create an unprivileged `door` user, the directories `/srv/door/console`, `/srv/door/door-client`, `/var/lib/door` (data), and `/etc/door/door.env` (permissions 600).
- Install the systemd unit with `Restart=always`, `NoNewPrivileges=true`, `ProtectSystem=strict`, `ReadWritePaths=/var/lib/door`, and `MemoryMax=600M`.
- Add `logrotate` rules and keep `journald` size limited.

### 9.3 Hostname and TLS

Use a free dynamic DNS name (for example a DuckDNS subdomain) or a domain the owner already has. Point it at the VM's external IP. Reserve a static external IP if the console shows no charge for it while the VM is running, otherwise install `deploy/duckdns-update.sh` as a cron job so the name follows the IP. Caddy obtains and renews the certificate automatically once ports 80 and 443 are reachable. Verify the DuckDNS service is still running before relying on it.

### 9.4 Caddyfile (starting point)

```
{$PUBLIC_HOSTNAME} {
	encode zstd gzip

	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
	}

	handle /api/* {
		reverse_proxy 127.0.0.1:8080
	}
	handle /ws/* {
		reverse_proxy 127.0.0.1:8080
	}
	handle_path /door* {
		root * /srv/door/door-client
		file_server
	}
	handle {
		root * /srv/door/console
		try_files {path} /index.html
		file_server
	}
}
```

Add a Content Security Policy for the console and door pages that allows only the site's own origin plus the WebSocket origin and the configured STUN host. Caddy proxies WebSockets without extra configuration.

### 9.5 Deploying new versions (`deploy/deploy.sh`)

Do not run `npm install` or builds on the VM, because 1 GB of RAM is not enough. Build on the owner's machine, then `rsync` the server build, production `node_modules` (or a bundled single file), the console `dist`, and the door client files to the VM, and restart the service. Keep the previous release folder for one step rollback.

### 9.6 Cost safety

- The owner sets a billing budget with alerts at a very low amount (for example 1 US dollar) before any other work. This is the safety net if something leaves the free tier.
- The server's egress meter (section 6.9) is the first line of defence and Google Cloud's billing reports are the final check.
- The 90 day trial ends with a required upgrade to a Paid billing account to keep the VM. The owner should know this in advance. After upgrading, the free tier still applies and only overage is billed.

## 10. Testing strategy

- Unit tests (Vitest): motion detector with fixture frame sequences, event engine with a fake clock, notification policy table, egress guard thresholds, auth (hashing, session expiry, pairing code expiry), protocol schemas.
- Replay harness: a script that feeds a folder of recorded frames (with a labels file) through the real pipeline and prints a confusion table (expected kind against decided kind), plus timing. This is how thresholds get tuned without standing at the door.
- Fixtures: the owner supplies, in `fixtures/`, a few minutes of frames from the actual door in day and night light, with visitors, family members, cats or dogs if available, and empty scenes with passing cars or swaying trees. Tell the owner these photos contain family faces and should not be committed to a public repository. Add `fixtures/` to `.gitignore` by default, and keep only synthetic or public domain samples in git.
- Contract tests: a fake door client and fake console that exercise the real WebSocket server.
- Soak test: run a fake door client at 4 frames per second for 6 hours and confirm memory stays flat and the event engine keeps working.
- Manual device checklist (in `docs/PHONE_SETUP.md`, based on Appendix A): pairing works, Start gives camera and mic, screen stays on for 8 hours, bell works after Chrome is relaunched, Wi-Fi drop and recovery, power cut recovery, live session audio both ways, banner shows during a live session.

## 11. Configuration reference

A JSON file at `/etc/door/config.json`, validated with zod, with these defaults. The console Settings page edits the subset marked in the comments of `config.ts`.

```json
{
  "capture": { "width": 320, "height": 240, "quality": 0.6, "facingMode": "user" },
  "fps": { "idle": 1, "active": 4 },
  "gate": "always",
  "motion": {
    "pixelDiff": 18, "minAreaPct": 1.5, "maxAreaPct": 70,
    "consecutiveFrames": 2, "bgAlpha": 0.05, "quietMs": 5000,
    "ignoreRegions": []
  },
  "analysis": { "windowMs": 4000, "personMinFrames": 2 },
  "detector": {
    "model": "to be chosen in phase 5", "inputSize": 320,
    "personThreshold": 0.5, "personStrongThreshold": 0.75,
    "animalClasses": ["cat", "dog", "bird", "horse", "cow", "sheep"],
    "vehicleClasses": ["car", "motorcycle", "bus", "truck", "bicycle"]
  },
  "faces": { "enabled": false, "matchThreshold": null, "minVotes": 2, "deleteEnrollmentPhotos": true },
  "inference": { "idleUnloadSec": 120, "threads": 1 },
  "cooldown": { "sec": 90 },
  "bell": { "debounceSec": 3 },
  "quietHours": { "enabled": false, "start": "23:00", "end": "06:00", "timezone": "Asia/Kolkata" },
  "offlineAfterSec": 120,
  "live": { "maxMinutes": 10, "stunUrls": ["stun:stun.l.google.com:19302"], "turn": { "enabled": false } },
  "retention": { "days": 14, "maxDiskMB": 5000 },
  "egress": { "source": "app", "monthlyBudgetMB": 1024, "warnPct": 60, "disableRelayPct": 85, "essentialOnlyPct": 95, "overheadFactor": 1.15 },
  "notify": {
    "ntfy": { "enabled": true, "server": "https://ntfy.sh", "topicEnv": "NTFY_TOPIC" },
    "telegram": { "enabled": false }
  }
}
```

Environment file `/etc/door/door.env`:

| Variable | Purpose |
|---|---|
| `PUBLIC_HOSTNAME` | the public host name used by Caddy and by origin checks |
| `ADMIN_PASSWORD_HASH` | scrypt hash of the admin password (provide a `npm run hash-password` helper) |
| `SESSION_SECRET` | random value for signing cookies |
| `DATA_DIR` | defaults to `/var/lib/door` |
| `NTFY_TOPIC` | a long random topic name, since topics on the public ntfy server are readable by anyone who guesses the name |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | only if Telegram is used |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | only for Web Push in phase 9 |
| `DESCRIBER_API_KEY` | only for the optional describer in phase 9 |

## 12. Phases and gates

Work in this order. Each phase ends at a gate. Stop at the gate.

### Local development mode (applies to phases 1 to 9)

Everything is built and tested on the owner's laptop first. The owner will deploy to the cloud afterwards (phase 10), so nothing in phases 0 to 9 may depend on a cloud VM.

- `npm run dev` starts the server on `http://localhost:8080` with no TLS and no Caddy. The console runs through the Vite dev server with `/api` and `/ws` proxied to the server, and the door client is served at `/door`. Data lives in `./.data`. A `config.dev.json` holds development defaults, and the admin password comes from the `DEV_ADMIN_PASSWORD` environment variable.
- `localhost` counts as a secure context, so the door client works in Chrome on the laptop using the laptop webcam. Open the console in a second tab or a second browser profile.
- `npm run fake-door -- --fixtures fixtures/<name>` replays recorded JPEG frames through the real WebSocket protocol, so tests and demos do not need a camera.
- To test with the real A03 over the home Wi-Fi: start the server with `npm run dev -- --lan`. This binds to all interfaces, is off by default, and prints a warning. On the A03, open `chrome://flags`, search for "Insecure origins treated as secure", add `http://<laptop-lan-ip>:8080`, enable the flag, and relaunch Chrome. This is for development only and the flag must be removed afterwards. If the laptop's firewall blocks inbound connections, use the laptop webcam and the fake door instead. Do not ask the owner to change corporate security settings.
- ntfy or Telegram notifications work from the local server, so phase 3 and 4 alerts can be tested for real.
- WebRTC between the laptop console and the phone works on the same network without a TURN server.
- Performance numbers measured on a laptop are only indicative. The real numbers come from the VM in phase 10.

### Phase 0: scaffold and local tooling

Owner does: choose ntfy or Telegram for phone alerts, prepare the Samsung A03 following Appendix A (settings and the camera test), and choose a development password. The Google Cloud account, billing alert and hostname can wait until phase 10. When that time comes, the billing alert is the first thing to create.

Claude Code does: scaffold the workspaces, TypeScript config, ESLint and Prettier, Vitest, a root `npm run check` that lints, type checks and tests everything, the shared protocol package with zod schemas for every message in section 5, and a README.

Gate: `npm run check` passes.

### Phase 1: local environment

Do: the `npm run dev` setup from "Local development mode", the dev config file, the `fake-door` script, and a plain camera test page at `/door/test` that lists the available cameras and shows the selected one with `getUserMedia`.

Gate:
- One command brings up the server, the console login page and the door client.
- On the laptop, `http://localhost:8080/door/test` shows the laptop webcam.
- Frames from `fake-door` reach the server (one log line per second).
- Recommended: on the A03, with the server in LAN mode, the test page lists the front and rear cameras and shows live video from each.

### Phase 2: pairing, frame ingest, egress meter

Do: login and sessions, device pairing, door client Start flow with the screen wake lock, frame sending with server controlled rate, door WebSocket handler, a debug page in the console that shows the latest frame, the egress meter, and the reconnect and watchdog logic.

Gate:
- The phone (or the laptop door client) pairs with a one time code and survives closing and reopening Chrome.
- Frames arrive at the configured rate and the server drops frames rather than queueing when slow.
- Server memory stays flat (growth under 20 MB) over a 1 hour run.
- Turning Wi-Fi off and on recovers within 40 seconds.
- On the A03, one hour of running leaves the phone only slightly warm, the screen stays on, and the average capture and encode time is reported.
- The bytes per frame and per minute are measured and compared with section 3.2. The real egress is measured later, in phase 10.

### Phase 3: motion, events, snapshots, notifications

Do: motion detection, the event engine states, snapshot storage and retention, console event feed, ntfy or Telegram push with snapshot, the "door unit offline" alert, and the replay harness.

Gate:
- Unit tests for the motion detector and event engine pass.
- Walking to the door 10 times produces alerts within 5 seconds each, with a snapshot, on the console and on the owner's phone.
- Cooldown prevents a flood.
- Turning a light on or off does not alert.
- An ignore region suppresses a swaying tree in a test.

### Phase 4: doorbell

Do: the doorbell button and feedback on the phone, the `bell` event and its notification policy, a repeating chime in the console until acknowledged, `bell_ack` back to the phone, and debounce.

Gate: a bell press produces a console chime and a phone push with snapshot in under 2 seconds, acknowledging stops the chime and updates the phone, double presses within 3 seconds count once, and the bell works during quiet hours.

### Phase 5: local vision model (people, pets, vehicles)

Do: choose and fetch a detector (section 6.6), build the inference worker with idle unload, the `bench:inference` script, wire the detector into the event engine, and add per kind notification rules.

Gate:
- The performance and memory table in section 6.6 is met in the constrained test environment described there, with the numbers pasted into the phase summary and the caveat that the final numbers come from the real VM in phase 10.
- On the fixture set, cats, dogs and passing vehicles do not alert, and people do. Print precision and recall per class.
- A person at night, in the rain, or partly out of frame is reported honestly in the results, even where the model fails.
- Ask the owner whether to continue to face recognition.

### Phase 6: family recognition (only if the owner opts in)

Do: face detector and embedder in the worker, the Family page with the enrollment wizard, embeddings storage, matching with votes, the `person_family` and `person_unclear` outcomes, and a calibration command `npm run calibrate:faces`.

The calibration tool takes the owner's labelled family photos and a set of non-family face images, computes the similarity distributions, proposes `faces.matchThreshold`, and prints the false accept and false reject counts at that value.

Gate:
- The calibration report is shown to the owner.
- The same test frames are run with the A03 front camera, the A03 rear camera and, if the owner has it handy, the Oppo F17 front camera. Report which one recognises family best and ask the owner which camera should face out.
- On the owner's test frames, no non-family person is matched as family. State the sample size, because a small sample proves little.
- Report the share of real family frames that are recognised, and say plainly that back-turned faces, hoods and darkness will not match and will alert as `person_unclear`.
- Confirm that enrollment photos are deleted after embedding when configured.

### Phase 7: live view and two-way audio

Do: signalling relay, WebRTC on the door client and console, push to talk, the "Live session active" banner, the 10 minute limit, and connection type display.

Gate:
- A live session works between the laptop console and the A03 on the home network, through the local dev server.
- Video appears within 5 seconds and audio works both ways with acceptable echo.
- The egress meter does not move during a peer to peer session.
- Tests from a mobile hotspot and from the office network, and the TURN or relay fallback decision, happen in phase 10.

### Phase 8: hardening and operations

Do: run the security list in section 6.8 as tests (unauthenticated requests get 401, a WebSocket without a valid token is closed, rate limiting works, security headers are present, `Origin` checks work), the nightly retention job, backups of the database and embeddings with a script that copies them to the owner's laptop, systemd restart policy, an external uptime check suggestion, the egress guard tests at each threshold, `docs/RUNBOOK.md`, a 24 hour soak test against the local server, and the deployment files from section 9 (Caddyfile, systemd unit, setup, deploy and verify scripts), which are marked untested because they need the VM.

Gate: all tests pass, the soak test shows flat memory and no missed bells, and a restore from a backup works on the local data directory following only the runbook.

### Phase 9: optional extras (each is a separate decision)

- Describer: an optional module that sends the snapshot of an unknown visitor to an LLM API (for example one of the free tier vision models from NVIDIA's API catalog) and adds a one line description to the push message after it was already sent. It is off by default, runs only for `person_unknown` and `person_unclear` events, keeps the API key on the server only, caps calls per day, and fails silently. Free tier terms and rate limits change, so read the current terms before building it, and note that some free tiers are meant for development use only.
- Web Push for the laptop browser with the tab closed.
- A phone side gate (section 7.6) to filter frames before they leave the phone. Benchmark on the A03 first, because it is slow.
- A wall display on the iPad 4. It cannot run the modern console, so it would be a plain page that polls the latest snapshot and event list. Check that its old Safari can open the site's certificate before investing in this.

### Phase 10: deployment (not part of this build)

The owner will do this later with separate guidance. Claude Code must not start this phase. For reference, it consists of:

1. Create the Google Cloud account and the low billing alert, then create the VM (section 9.1) and run `verify-free-tier.sh`.
2. Run `setup-vm.sh`, install Caddy and Node, set the hostname and TLS, and deploy with `deploy.sh`.
3. Pair the A03 over HTTPS and repeat the manual device checklist.
4. Re-measure detector speed, memory and CPU throttling on the real VM against section 6.6. If the gates fail, use the fallbacks listed there.
5. Measure the real egress and update section 3.2.
6. Test live sessions from a mobile hotspot and from the office network. If the office network blocks WebRTC, decide between TURN over TCP (coturn on the VM, off by default, counted against the egress budget) and guarded JPEG relay (section 6.9), stating the egress cost of each.

## 13. Risks and open decisions

| Risk | What to do |
|---|---|
| The e2-micro is too slow for the detector or face models | The phase 5 gate catches this with estimated numbers and phase 10 confirms them on the real VM. Fallbacks are a smaller input, a smaller model, running the detector on the phone, or a paid VM |
| The 1 GB egress limit is crossed | Peer to peer media, the egress guard, the low billing alert, and the owner's habit of checking the meter |
| The office network blocks WebRTC | Phase 10 tests it from the office network and asks for a decision |
| Samsung battery management or Android kills Chrome, or the page reloads | The battery settings in Appendix A, the wake lock, the watchdog with auto resume, and the offline alert |
| The A03's front camera is too soft for face recognition | Phase 6 compares cameras on real frames. The rear camera or the Oppo F17 are the fallbacks |
| The phone's operating system is old and unpatched | Dedicated phone, one site only, no Google account, Chrome auto update left on, and replacing the phone if Chrome stops updating |
| Face recognition errors | Never use it for security decisions. A failure to recognise leads to an alert, which is the safe direction. Report measured error rates |
| Privacy | No continuous recording, short retention, deletion controls, the visible banner during live sessions, and a note that family members should know they are enrolled |
| Employer policy about home video on a work laptop | The owner's decision. The console is just a website |
| Free tier terms change | The `verify-free-tier.sh` script, the billing alert, and a re-read of section 2.1 every few months |
| Single point of failure (the VM or the phone goes down) | Offline alerts for the phone. A simple external uptime check for the VM |

Decisions to ask the owner during the project: which camera faces out, the hostname, ntfy or Telegram, whether vehicle events should ever push, quiet hours, retention length, whether to continue to faces after phase 5, which fallback to use if WebRTC is blocked at the office, and whether any phase 9 extra is wanted.

## 14. Kickoff prompt for Claude Code

Paste this into the first Claude Code session in the empty repository, after saving this file as `SPEC.md`:

```
Read SPEC.md completely. Do Phase 0 only. Never run gcloud or touch any cloud resource. Ask me the questions listed under
"Owner does" that you cannot answer yourself. When Phase 0 is done and
`npm run check` passes, summarise what you built and what you are unsure about,
then stop and wait for me. Do not start Phase 1 until I say so.
```

For later sessions, use: "Continue with Phase N from SPEC.md. Stop at its gate."

## Appendix A: Phone setup and testing (source for docs/PHONE_SETUP.md)

Claude Code writes `docs/PHONE_SETUP.md` from this appendix in phase 2 and keeps it correct as the client changes. Menu names can differ slightly on One UI Core, so the Settings search bar is the quickest way to find an item.

### A.1 Samsung Galaxy A03 settings (the owner has already done these)

1. Chrome battery use. Settings, Apps, Chrome, Battery, then choose Unrestricted.
2. Sleeping apps. Settings, Battery and device care, Battery, Background usage limits. Turn off "Put unused apps to sleep" and, if shown, "Auto disable unused apps". Add Chrome to "Never sleeping apps". Then in Battery, More battery settings, turn off Adaptive battery.
3. Stay awake. Settings, About phone, Software information, tap Build number 7 times and enter the screen lock if asked. Go back to Settings, open Developer options, and turn on Stay awake. The screen then stays on while the phone is charging.
4. Wi-Fi. Android 13 has no "keep Wi-Fi on during sleep" switch, and Wi-Fi stays connected by default. Open Settings, Connections, Wi-Fi, the three dot menu, Advanced, and turn off "Switch to mobile data". On the home network's gear icon, make sure Auto reconnect is on.
5. After the software updates finish, restart the phone and check items 1 to 3 again, because updates can reset them.
6. Set the screen brightness low. Keep Chrome's automatic updates on (over Wi-Fi).

### A.2 Installing the door page

1. In Chrome, open the door page address. After pairing, set camera and microphone to Allow for the site (Chrome menu, Settings, Site settings).
2. Use the Chrome menu, Add to Home screen (or Install app) so the page opens full screen from an icon.
3. Optional: turn on screen pinning (search Settings for "Pin windows") and pin Chrome so the page cannot be left by accident. Keep a screen lock PIN set. After a power cut or restart the owner must unlock the phone once and tap Start.
4. Erase personal data first. Do not sign in to a Google account on this phone. Do not use it for anything else.

### A.3 Mounting and care

- Mount it inside the apartment, with the screen facing the visitor if the front camera and bell are used.
- Keep it ventilated while charging all day. Do not wrap it in a case that traps heat.
- Use a good microUSB cable and a charger that stays cool.
- Look at the phone every week or two. If the back panel lifts or the case bulges, unplug it and stop using it.

### A.4 Camera, microphone and Wi-Fi test (do this before relying on the phone)

Camera and microphone:

1. Open Chrome and go to `webrtc.github.io/samples`, which is the WebRTC project's own demo site. If it is not available, use any webcam test website.
2. Open the demo that lists cameras and microphones and allow access when Chrome asks.
3. Pick the front camera and check that the picture is clear and the colours look right. Then switch to the rear camera.
4. Open the audio demo, talk or clap, and check that the level meter moves.
5. Stand about 1 to 2 metres from the phone and note how sharp your face looks. That is the visitor distance, and it shows whether the 5 MP front camera is good enough.

Wi-Fi at the mounting spot:

1. Put the phone exactly where it will be mounted and plug it in.
2. Check the signal. Aim for at least 3 bars. 5 GHz is faster close to the router, and 2.4 GHz reaches farther through walls.
3. Run a speed test (fast.com or speedtest.net). The system needs only about 1 Mbps of steady upload.
4. Leave the camera demo running for 15 to 20 minutes with the screen on, and watch for freezes or reloads.
5. Afterwards, check that Wi-Fi never dropped and the screen stayed on.

If the signal is weak or drops, move the phone closer to the router, try the other Wi-Fi band, or add an extender.

### A.5 Spare phone: Oppo F17 (CPH2095)

If the Oppo is used, apply the same ideas under ColorOS menu names: set Chrome's battery use to unrestricted or allow background activity, allow auto launch for Chrome, lock Chrome in the recent apps list, and turn on Stay awake in Developer options. ColorOS is more aggressive than Samsung about stopping background apps, so test it for several hours before trusting it.

## Appendix B: Decisions already made

| Topic | Decision |
|---|---|
| Server language | Node and TypeScript |
| Hosting | Google Cloud e2-micro free tier, deployed later (phase 10) |
| Local AI | A small open source detector on the server, with an optional face recognition phase. No cloud LLM by default |
| Door unit | Samsung Galaxy A03, Chrome 158 on Android 13. Oppo F17 is the spare |
| Phones not used | iPhone 11 (too valuable to mount), Galaxy S7, iPhone 6s, Nokia Lumia, iPad 4 |
| Doorbell and intercom | Included. On-screen bell, two-way audio over WebRTC |
| Camera facing out | Front camera by default, to be confirmed after phase 6 measurements |
| Development approach | Local first, three packages in one monorepo, deploy last |
