# Matching engine

Nexus does not broadcast a request to everyone and hope. When a signal is published, a deterministic, server-authoritative ranking engine evaluates every connected profile and returns an ordered shortlist of the people best positioned to respond, each with a transparent, auditable explanation of *why* they ranked where they did.

## Pipeline

Matching runs as a multi-stage pipeline:

1. **Eligibility filtering.** The requester themselves, anyone marked `UNAVAILABLE`, and anyone who has already declined this specific signal are excluded up front. A qualification predicate then enforces any hard requirement the signal carries — a required skill or a required role must be satisfied exactly (case-insensitively) for a candidate to remain in the exact-match pool.

2. **Criticality-aware fallback.** For `CRITICAL` signals where the strict qualification pool comes back empty, the engine widens the net rather than returning nothing: adjacent responder profiles (e.g. `Nurse`, `First-aid volunteer`) are pulled in and explicitly tagged as fallback candidates, so a coordinator always has *someone* surfaced for a life-safety request while still being told these are second-line matches.

3. **Weighted scoring.** Every surviving candidate is scored across independent, additive factors:

   | Factor | Weight | Rationale |
   |--------|--------|-----------|
   | Exact required-skill match | +40 | Capability is the dominant factor |
   | Exact required-role match | +20 | Role is a strong secondary proxy for capability |
   | Same zone as the request | +15 (else −5) | Physical proximity means faster response |
   | Currently `AVAILABLE` | +15 | Ready to act now |
   | `EMERGENCY_ONLY` on a `CRITICAL` request | +10 | Reserve responders activate for true emergencies |
   | Zero active missions | +10 (one mission +5) | Load-balances work across the community |
   | Currently `BUSY` | −10 | Deprioritizes the already-occupied |

4. **Deterministic tie-breaking.** Equal scores are resolved by a stable, fully specified ordering — lightest current workload first, then same-zone first, then earliest-joined, then a final id tiebreak — so the same inputs always yield the same ranking and the result never depends on database row order or race timing.

## Explainability

Every match returns not just a score but the exact list of reasons that produced it (`"Medical care skill"`, `"Same zone"`, `"Available now"`, `"No active missions"`). Nothing about the ranking is a black box: a coordinator can read, in plain language, why the top responder is the top responder — which matters when the stakes are real and decisions must be trusted and defensible.

## Guarantees

The engine is a pure function of its inputs with no side effects, which makes it exhaustively unit-testable; the suite covers skill and role qualification, availability weighting, exclusion of the creator and prior decliners, workload load-balancing, deterministic ordering, and the critical-fallback path. Because it is deterministic and server-authoritative, every device sees an identical, consistent ranking.
