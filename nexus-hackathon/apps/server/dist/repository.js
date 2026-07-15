import { db } from './database.js';
import { randomUUID } from 'node:crypto';
const now = () => new Date().toISOString();
const parse = (x) => x ? JSON.parse(x) : [];
export function users() { return db.prepare(`SELECT u.*, COALESCE((SELECT COUNT(*) FROM missions m JOIN mission_participants p ON p.mission_id=m.id WHERE p.user_id=u.id AND m.status NOT IN ('RESOLVED','CANCELLED','EXPIRED')),0) active FROM users u ORDER BY display_name`).all().map(user); }
export function user(row) { return { id: row.id, displayName: row.display_name, role: row.role, zone: row.zone, availability: row.availability, emergencyOnly: !!row.emergency_only, languages: parse(row.languages_json), resources: parse(row.resources_json), skills: db.prepare('SELECT skill FROM user_skills WHERE user_id=?').all(row.id).map((x) => x.skill), activeMissionCount: Number(row.active || 0), createdAt: row.created_at, updatedAt: row.updated_at }; }
export function getUser(id) { const r = db.prepare(`SELECT u.*, COALESCE((SELECT COUNT(*) FROM missions m JOIN mission_participants p ON p.mission_id=m.id WHERE p.user_id=u.id AND m.status NOT IN ('RESOLVED','CANCELLED','EXPIRED')),0) active FROM users u WHERE u.id=?`).get(id); return r ? user(r) : undefined; }
export function saveUser(input, id = input.id || randomUUID()) { const t = now(); db.prepare(`INSERT INTO users(id,display_name,role,zone,availability,emergency_only,languages_json,resources_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,role=excluded.role,zone=excluded.zone,availability=excluded.availability,emergency_only=excluded.emergency_only,languages_json=excluded.languages_json,resources_json=excluded.resources_json,updated_at=excluded.updated_at`).run(id, input.displayName, input.role, input.zone, input.availability, input.emergencyOnly ? 1 : 0, JSON.stringify(input.languages || []), JSON.stringify(input.resources || []), t, t); db.prepare('DELETE FROM user_skills WHERE user_id=?').run(id); for (const skill of input.skills || [])
    db.prepare('INSERT INTO user_skills VALUES(?,?)').run(id, skill); return getUser(id); }
export function signal(row) { const creator = getUser(row.creator_id); return { id: row.id, creatorId: row.creator_id, type: row.type, title: row.title, description: row.description, requiredSkill: row.required_skill || undefined, requiredRole: row.required_role || undefined, offeredSkill: row.offered_skill || undefined, resource: row.resource || undefined, quantity: row.quantity || undefined, zone: row.zone, priority: row.priority, peopleNeeded: row.people_needed, status: row.status, expiresAt: row.expires_at || undefined, createdAt: row.created_at, updatedAt: row.updated_at, creator }; }
export function signals() { return db.prepare(`SELECT * FROM signals ORDER BY CASE priority WHEN 'CRITICAL' THEN 4 WHEN 'URGENT' THEN 3 WHEN 'IMPORTANT' THEN 2 ELSE 1 END DESC, created_at DESC`).all().map(signal); }
export function getSignal(id) { const r = db.prepare('SELECT * FROM signals WHERE id=?').get(id); return r ? signal(r) : undefined; }
export function saveSignal(input) { const id = randomUUID(), t = now(); db.prepare(`INSERT INTO signals VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, input.creatorId, input.type, input.title, input.description || '', input.requiredSkill || null, input.requiredRole || null, input.offeredSkill || null, input.resource || null, input.quantity || null, input.zone, input.priority, input.peopleNeeded || 1, 'OPEN', input.expiresAt || null, t, t); return getSignal(id); }
export function updateSignal(id, patch) { const old = getSignal(id); if (!old)
    return; const title = patch.title ?? old.title, description = patch.description ?? old.description, status = patch.status ?? old.status; db.prepare('UPDATE signals SET title=?,description=?,status=?,updated_at=? WHERE id=?').run(title, description, status, now(), id); return getSignal(id); }
export function rejections(signalId) { return db.prepare('SELECT user_id FROM signal_rejections WHERE signal_id=?').all(signalId).map((x) => x.user_id); }
export function reject(signalId, userId, reason) { db.prepare('INSERT OR REPLACE INTO signal_rejections VALUES(?,?,?,?)').run(signalId, userId, reason || '', now()); }
export function saveMatches(signalId, matches) { const t = now(); db.prepare('DELETE FROM signal_matches WHERE signal_id=?').run(signalId); const q = db.prepare('INSERT INTO signal_matches VALUES(?,?,?,?,?)'); for (const m of matches)
    q.run(signalId, m.user.id, m.score, JSON.stringify(m.reasons), t); }
export function matches(signalId) { return db.prepare('SELECT * FROM signal_matches WHERE signal_id=? ORDER BY score DESC').all(signalId).map((m) => ({ user: getUser(m.user_id), score: m.score, reasons: parse(m.reasons_json) })).filter((x) => x.user); }
export function mission(row) { return { id: row.id, sourceSignalId: row.source_signal_id, title: row.title, objective: row.objective, requesterId: row.requester_id, leadId: row.lead_id, zone: row.zone, priority: row.priority, status: row.status, resolutionSummary: row.resolution_summary || undefined, createdAt: row.created_at, updatedAt: row.updated_at, resolvedAt: row.resolved_at || undefined }; }
export function missions() { return db.prepare(`SELECT * FROM missions ORDER BY CASE status WHEN 'IN_PROGRESS' THEN 1 WHEN 'ACCEPTED' THEN 2 ELSE 3 END,updated_at DESC`).all().map(mission); }
export function getMission(id) { const r = db.prepare('SELECT * FROM missions WHERE id=?').get(id); if (!r)
    return; const m = mission(r); return { ...m, participants: participants(id), tasks: tasks(id), timeline: activities('mission', id), roomId: db.prepare('SELECT id FROM chat_rooms WHERE mission_id=?').get(id)?.id }; }
export function participants(missionId) { return db.prepare('SELECT * FROM mission_participants WHERE mission_id=?').all(missionId).map((x) => ({ userId: x.user_id, missionRole: x.mission_role, user: getUser(x.user_id) })); }
export function tasks(missionId) { return db.prepare('SELECT * FROM mission_tasks WHERE mission_id=? ORDER BY created_at').all(missionId).map((x) => ({ id: x.id, missionId: x.mission_id, title: x.title, ownerId: x.owner_id || undefined, status: x.status, deadline: x.deadline || undefined, createdAt: x.created_at, updatedAt: x.updated_at, owner: x.owner_id ? getUser(x.owner_id) : undefined })); }
export function activity(entityType, entityId, actorId, eventType, metadata = {}) { const a = { id: randomUUID(), entityType, entityId, actorId, eventType, metadata, createdAt: now() }; db.prepare('INSERT INTO activity_events VALUES(?,?,?,?,?,?,?)').run(a.id, a.entityType, a.entityId, a.actorId || null, a.eventType, JSON.stringify(a.metadata), a.createdAt); return a; }
export function activities(type, id) { return db.prepare('SELECT * FROM activity_events WHERE entity_type=? AND entity_id=? ORDER BY created_at').all(type, id).map((x) => ({ id: x.id, entityType: x.entity_type, entityId: x.entity_id, actorId: x.actor_id || undefined, eventType: x.event_type, metadata: JSON.parse(x.metadata_json || '{}'), createdAt: x.created_at, actor: x.actor_id ? getUser(x.actor_id) : undefined })); }
export function createMission(s, responderId) { const id = randomUUID(), t = now(), roomId = randomUUID(); db.prepare('INSERT INTO missions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, s.id, s.title, s.description, s.creatorId, responderId, s.zone, s.priority, 'ACCEPTED', null, t, t, null); for (const [u, r] of [[s.creatorId, 'Requester'], [responderId, 'Mission lead']])
    db.prepare('INSERT INTO mission_participants VALUES(?,?,?)').run(id, u, r); db.prepare('INSERT INTO chat_rooms VALUES(?,?,?,?)').run(roomId, 'MISSION', id, t); activity('mission', id, responderId, 'MISSION_CREATED'); return getMission(id); }
export function updateMission(id, status, resolution) { db.prepare('UPDATE missions SET status=?,resolution_summary=COALESCE(?,resolution_summary),updated_at=?,resolved_at=CASE WHEN ?=\'RESOLVED\' THEN ? ELSE resolved_at END WHERE id=?').run(status, resolution || null, now(), status, now(), id); return getMission(id); }
export function addTask(missionId, input) { const id = randomUUID(), t = now(); db.prepare('INSERT INTO mission_tasks VALUES(?,?,?,?,?,?,?,?)').run(id, missionId, input.title, input.ownerId || null, 'TODO', input.deadline || null, t, t); return tasks(missionId).find(x => x.id === id); }
export function updateTask(id, input) { db.prepare('UPDATE mission_tasks SET status=?,updated_at=? WHERE id=?').run(input.status, now(), id); return db.prepare('SELECT mission_id FROM mission_tasks WHERE id=?').get(id); }
export function roomMessages(roomId) { return db.prepare('SELECT * FROM chat_messages WHERE room_id=? ORDER BY created_at').all(roomId).map((x) => ({ id: x.id, roomId: x.room_id, authorId: x.author_id, content: x.content, createdAt: x.created_at, author: getUser(x.author_id) })); }
export function addMessage(roomId, authorId, content) { const id = randomUUID(), createdAt = now(); db.prepare('INSERT INTO chat_messages VALUES(?,?,?,?,?)').run(id, roomId, authorId, content, createdAt); return roomMessages(roomId).find(x => x.id === id); }
export const communityRoom = () => { let r = db.prepare("SELECT id FROM chat_rooms WHERE type='COMMUNITY'").get(); if (!r) {
    const id = 'community';
    db.prepare('INSERT INTO chat_rooms VALUES(?,?,?,?)').run(id, 'COMMUNITY', null, now());
    return id;
} return r.id; };
// Cross-hub relay: export every mutable record so a phone that visits two hubs that can't otherwise
// reach each other can carry state between them. signal_matches/signal_rejections are left out since
// matches are recomputed live by the matching engine and rejections are low-stakes local-only hints.
export function exportRelayPackage() {
    return {
        users: db.prepare('SELECT * FROM users').all(), userSkills: db.prepare('SELECT * FROM user_skills').all(),
        signals: db.prepare('SELECT * FROM signals').all(), missions: db.prepare('SELECT * FROM missions').all(),
        missionParticipants: db.prepare('SELECT * FROM mission_participants').all(), missionTasks: db.prepare('SELECT * FROM mission_tasks').all(),
        chatRooms: db.prepare('SELECT * FROM chat_rooms').all(), chatMessages: db.prepare('SELECT * FROM chat_messages').all(),
        activityEvents: db.prepare('SELECT * FROM activity_events').all(), exportedAt: now(),
    };
}
// Last-write-wins upsert for mutable tables: skip the incoming row if the local copy is already as new or newer.
function upsertIfNewer(table, row, keyCols) {
    const cols = Object.keys(row).filter(c => row[c] !== undefined);
    const where = keyCols.map(k => `${k}=?`).join(' AND ');
    const existing = db.prepare(`SELECT updated_at FROM ${table} WHERE ${where}`).get(...keyCols.map(k => row[k]));
    if (existing && existing.updated_at && row.updated_at && existing.updated_at >= row.updated_at)
        return;
    const updates = cols.filter(c => !keyCols.includes(c)).map(c => `${c}=excluded.${c}`).join(',');
    db.prepare(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')}) ON CONFLICT(${keyCols.join(',')}) DO UPDATE SET ${updates}`).run(...cols.map(c => row[c]));
}
export function importRelayPackage(pkg) {
    let counts = { users: 0, signals: 0, missions: 0, messages: 0 };
    for (const u of pkg.users || []) {
        upsertIfNewer('users', u, ['id']);
        counts.users++;
    }
    for (const s of pkg.userSkills || [])
        db.prepare('INSERT OR IGNORE INTO user_skills(user_id,skill) VALUES(?,?)').run(s.user_id, s.skill);
    for (const s of pkg.signals || []) {
        upsertIfNewer('signals', s, ['id']);
        counts.signals++;
    }
    for (const m of pkg.missions || []) {
        upsertIfNewer('missions', m, ['id']);
        counts.missions++;
    }
    for (const p of pkg.missionParticipants || [])
        db.prepare('INSERT OR IGNORE INTO mission_participants(mission_id,user_id,mission_role) VALUES(?,?,?)').run(p.mission_id, p.user_id, p.mission_role);
    for (const t of pkg.missionTasks || [])
        upsertIfNewer('mission_tasks', t, ['id']);
    for (const r of pkg.chatRooms || [])
        db.prepare('INSERT OR IGNORE INTO chat_rooms(id,type,mission_id,created_at) VALUES(?,?,?,?)').run(r.id, r.type, r.mission_id, r.created_at);
    for (const m of pkg.chatMessages || []) {
        db.prepare('INSERT OR IGNORE INTO chat_messages(id,room_id,author_id,content,created_at) VALUES(?,?,?,?,?)').run(m.id, m.room_id, m.author_id, m.content, m.created_at);
        counts.messages++;
    }
    for (const a of pkg.activityEvents || [])
        db.prepare('INSERT OR IGNORE INTO activity_events(id,entity_type,entity_id,actor_id,event_type,metadata_json,created_at) VALUES(?,?,?,?,?,?,?)').run(a.id, a.entity_type, a.entity_id, a.actor_id, a.event_type, a.metadata_json, a.created_at);
    return { imported: true, counts };
}
