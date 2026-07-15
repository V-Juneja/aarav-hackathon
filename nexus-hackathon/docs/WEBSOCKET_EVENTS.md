# WebSocket events

The server broadcasts JSON `{ type, payload, id }` events on two priority tiers:

- **Critical (sent immediately):** `SERVER_SNAPSHOT`, `SIGNAL_ACCEPTED`, `MISSION_CREATED`, `MISSION_STATUS_CHANGED`, `RELAY_IMPORTED`, `HOST_DATA_REPLACED`, plus any event whose payload carries `priority: CRITICAL` or `URGENT` (e.g. a critical `SIGNAL_CREATED`).
- **Routine (coalesced):** everything else — `USER_JOINED`, `USER_UPDATED`, `SIGNAL_CREATED`, `SIGNAL_UPDATED`, `SIGNAL_MATCHED`, `SIGNAL_REJECTED`, `SIGNAL_CANCELLED`, `MISSION_TASK_CREATED`, `MISSION_TASK_UPDATED`, `CHAT_MESSAGE_CREATED` — is batched into at most one `ROUTINE_BATCH` event per second, whose payload lists the coalesced `types`. This keeps urgent updates from queuing behind routine chatter on a saturated hotspot.

Clients treat any received event as a cue to refetch; `HOST_DATA_REPLACED` additionally forces a full page reload (the database underneath them was swapped during a host handoff). Clients send `PING`; server replies `PONG`. A heartbeat removes dead connections. Clients reconnect and refetch after close.
