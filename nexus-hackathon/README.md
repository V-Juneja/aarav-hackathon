# Nexus

Nexus is a local-first coordination platform for when the internet, cell networks, and messaging apps are gone. One computer runs the server and hosts the network; nearby phones and laptops join over local Wi-Fi and open it in a browser. No cloud, no accounts, no internet required.

---

## Quick start — running the host

**Requirements:** [Node.js](https://nodejs.org) 20+ and [pnpm](https://pnpm.io) (`npm install -g pnpm`).

On the computer that will act as the host, from the project folder:

```bash
pnpm install      # first time only — installs dependencies
pnpm build        # compile the server and web app
pnpm start        # start the host
```

When it starts, the terminal prints the address the host is running on, for example:

```
Nexus host online
  Local: http://192.168.1.42:3000
  LAN:   http://192.168.1.42:3000
```

That `http://<ip>:3000` address is what everyone else connects to. Open it in a browser on the host machine too, and create your profile on the Join screen.

> **Tip:** For local development with live reload instead of a production build, use `pnpm dev`.

---

## Connecting other devices (phones, laptops)

**The one rule: every device must be on the same Wi-Fi network as the host.** Nexus works without the internet, but all devices do need to be joined to the same local network so they can reach the host.

There are two ways to get everyone onto one network:

1. **Use an existing Wi-Fi network** (a router, even one with no internet behind it). Connect the host and every phone to that same Wi-Fi.
2. **Make the host broadcast its own hotspot.** On the host, open the **Host** screen in Nexus and choose **Open hotspot setup**, then enable the Wi-Fi hotspot in your system settings. Phones then join that hotspot.

Once a device is on the same network as the host, connect it in either of these ways:

- **Scan the QR code.** The **Host** screen shows a QR code — point a phone camera at it to open Nexus directly.
- **Type the address.** Enter the host's address (e.g. `http://192.168.1.42:3000`) into the phone's browser.

Each person creates their own profile on the Join screen the first time they connect. From there they can publish signals, get matched to requests, and join missions.

---

## Using it

1. **Publish a signal** — state a Need, Offer, Question, Knowledge note, or Commitment, with a zone and priority.
2. **Get matched** — the host ranks the most relevant people and pushes urgent requests to them in real time.
3. **Run a mission** — accepting a request creates a shared workspace with a roster, tasks, a timeline, and chat.
4. **Resolve it** — the mission lead can start, block/resume, cancel, or resolve a mission (with a short resolution note) as it plays out.

## Carrying data between separate hubs

If two groups each run their own Nexus host and are too far apart to share a Wi-Fi network, use the **Relay** screen: download a relay package on one hub, carry it on a phone to the other hub, and import it there. It merges in safely (importing twice never duplicates anything). Your phone stays a participant — it never becomes a host.

## Host handoff

If the host machine needs to stop (dying battery, has to move), the **Host** screen can export the whole database to a file. Another computer imports it and takes over hosting with no data lost; every connected device reconnects automatically. Host controls only appear on the machine actually running the server — phones are always participants.

---

## Notes

- `pnpm reset` deletes the local database so the next start begins empty. Data lives in `apps/server/data/nexus.db` and survives normal restarts.
- The server binds to `0.0.0.0` so it is reachable across the local network. If a device can't load the page, confirm it is on the same Wi-Fi and that the host's firewall permits Node's incoming connections.
- See [docs/COMMUNICATION_LAYERS.md](docs/COMMUNICATION_LAYERS.md) for how the connectivity layers work, and [docs/MATCHING_ENGINE.md](docs/MATCHING_ENGINE.md) for how responder ranking works.
