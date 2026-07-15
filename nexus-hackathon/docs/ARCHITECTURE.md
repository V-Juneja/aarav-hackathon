# Architecture

Browser clients call an Express REST API and keep a WebSocket connection to the same local Node process. The server binds to `0.0.0.0`, serves the production React build, and stores durable data in SQLite. `packages/matching-engine` and `packages/mission-engine` are pure, server-authoritative TypeScript domain packages. Nexus has no dependency on the internet, cellular towers, a router, or a public Wi-Fi service. It does require a nearby physical link: the Host screen opens macOS Internet Sharing controls so the host owner can create and approve a Wi-Fi hotspot for phones to join.

On connect, clients receive a `SERVER_SNAPSHOT`; mutations are REST calls and their resulting updates are broadcast over WebSocket. The browser reconnects automatically and refetches state. The current MVP keeps identity as a generated browser ID, not a secure credential. IndexedDB/draft caching is represented by browser local storage in this compact prototype; disconnected devices can view the last loaded UI and drafts but cannot communicate until the local network returns. There is no seeded/demo data — the first person to open a fresh host creates their own profile from the Join screen.

## Connectivity resilience

Nexus assumes connectivity degrades in layers, and handles two of them beyond the live hotspot:

- **Priority-aware broadcast** (`apps/server/src/index.ts`): WebSocket broadcasts are split into a critical channel (CRITICAL/URGENT signals, mission lifecycle events, connection-count snapshots) that always sends immediately, and a routine channel (chat, availability edits, low-priority signal noise) that is coalesced into at most one batched message per second. This keeps life-safety updates from queuing behind routine chatter when a hotspot has many connected devices and limited bandwidth.
- **Host handoff** (`GET/POST /api/host/export|import`): the whole SQLite database can be downloaded and handed to a different device, which imports it and takes over as host with zero data loss — for when the current host's battery is dying or it needs to leave.
- **Cross-hub relay / data-mule sync** (`GET/POST /api/relay/export|import`): two hosts that can never reach each other over radio (different rooms, different hotspots with no line of sight) can still share state if a person's phone carries a downloaded relay package from one and uploads it into the other. Import is an idempotent, last-write-wins merge by record id, so the same file can be carried to multiple hosts, or the same hosts re-synced repeatedly, without creating duplicates.

A pure zero-network layer (no working radio at all) is out of reach for a browser app: web pages cannot originate Bluetooth mesh or Wi-Fi Direct links, only talk over an IP network that already exists. Nexus therefore assumes at least a short-range Wi-Fi link is available to each hub, and bridges disconnected hubs with the human-carried relay above.

Security limitations: this is a cooperative local-network prototype with no identity verification, end-to-end encryption, malicious-user protection, or multi-server synchronization. Host handoff and relay import trust the file's contents; there is no signature verification on carried data.
