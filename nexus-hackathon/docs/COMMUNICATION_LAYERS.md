# How Nexus stays connected

When the internet, cell networks, and messaging apps are gone, connectivity does not fail all at once — it fails in stages. Nexus is built around that reality. Rather than assuming one perfect network, it degrades gracefully across two layers, so coordination keeps working as conditions get worse.

---

## Layer 1 — The live local hub

**The situation:** everyone is within range of one machine running Nexus.

One laptop runs the Nexus server and hosts a local Wi-Fi network (its own hotspot, or an existing router with no internet behind it). Every phone joins that network and opens the host's address in a browser — no app install, no accounts, no cloud. From that moment, all coordination is instant and shared:

- Someone publishes a **signal** (a structured Need, Offer, Question, Knowledge note, or Commitment).
- The **matching engine** on the host ranks who is best placed to respond and pushes the request to them in real time.
- Accepting a request spins up a **mission** — a shared workspace with a roster, tasks, a timeline, and its own chat — that everyone involved sees update live.

**How it holds up under load.** On a single hotspot shared by many phones, bandwidth is finite, so Nexus prioritizes its own traffic. Life-safety updates — critical and urgent requests, and the mission lifecycle events tied to them — are sent immediately. Routine traffic (ordinary chat, availability edits, low-priority notices) is batched and sent at a controlled rate. Urgent information never has to wait in line behind small talk.

**How it survives the host leaving.** The host is just one machine, and machines lose battery or have to move. Nexus supports **host handoff**: the entire state of the network can be exported to a single file and imported on another laptop, which then takes over as host with zero data lost. Every connected device reconnects automatically. The network outlives any one device running it.

The host is always a real computer, never a phone. Nexus detects which device is actually running the server and only offers host controls there — phones are always participants, never hosts.

---

## Layer 2 — Bridging hubs that can't reach each other

**The situation:** two groups each have a working Nexus hub, but the hubs are too far apart to share a Wi-Fi network — different buildings, different floors, no overlapping signal.

No local Wi-Fi can span that gap, so Nexus moves information the way it moved before networks existed: **a person carries it.** This is the relay.

- On the hub they are leaving, a participant downloads a **relay package** — a compact snapshot of that hub's current state (people, signals, missions, messages) — straight to their phone.
- They physically travel to the other hub, join its Wi-Fi, open Nexus, and import the package.
- The other hub **merges** it in.

The merge is the important part. It is idempotent and last-write-wins by record: importing the same package twice changes nothing, newer information supersedes older, and nothing is ever duplicated. That means a courier can carry a package to several hubs, and multiple couriers can carry overlapping data between the same two hubs, and the result is always consistent. Every person moving between locations becomes a data mule without any special effort — they just carry a file, and the two isolated hubs stay in sync at the speed of people walking between them.

Crucially, carrying data **never makes a phone a host.** The courier stays a participant on both hubs; the relay only delivers an update into a hub that is already running. Taking over as host is a separate, deliberate action available only on an actual host machine (Layer 1's handoff).

---

## The design principle

Each layer assumes less infrastructure than the one before it:

| Layer | Assumes | Mechanism |
|-------|---------|-----------|
| **1 — Live hub** | One shared local Wi-Fi network | Real-time server, prioritized updates, host handoff |
| **2 — Relay** | Separate hubs, no shared network | Human-carried, self-merging state packages |

The result is a communication platform with no single point of failure and no dependency on any infrastructure that a disaster would take down — exactly what is needed when the old systems no longer exist.
