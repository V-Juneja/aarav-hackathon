# Data model

SQLite tables: `users`, `user_skills`, `signals`, `signal_matches`, `signal_rejections`, `missions`, `mission_participants`, `mission_tasks`, `chat_rooms`, `chat_messages`, and `activity_events`. Profiles have availability (`AVAILABLE`, `BUSY`, `EMERGENCY_ONLY`, `UNAVAILABLE`) and JSON language/resource fields. Signals use `OPEN`, `MATCHED`, `ACCEPTED`, `IN_PROGRESS`, `RESOLVED`, `CANCELLED`, or `EXPIRED`; missions add `BLOCKED` and `REASSIGNMENT_REQUIRED`.

Indexes cover availability/zone, signal type/status/priority/zone, mission status/lead, and chat room/time. Acceptance runs in a SQLite transaction: it changes an open signal once, inserts exactly one mission, its participants, room, and activity events. The unique source-signal mission constraint prevents duplicate missions.
