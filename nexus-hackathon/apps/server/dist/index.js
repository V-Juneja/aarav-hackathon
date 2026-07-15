import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';
import QRCode from 'qrcode';
import { rankMatches } from '@nexus/matching-engine';
import { assertTransition } from '@nexus/mission-engine';
import { AVAILABILITIES, PRIORITIES, SIGNAL_TYPES } from '@nexus/shared';
import * as repo from './repository.js';
import { db, exportDatabaseFile, replaceDatabaseFile } from './database.js';
const app = express(), server = createServer(app), started = Date.now();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
const sockets = new Set();
// Priority-aware broadcast: on a shared, bandwidth-constrained hotspot, life-safety events must never
// wait behind routine chatter. CRITICAL/URGENT signals and mission lifecycle events send immediately;
// everything else is coalesced into at most one batched message per window so routine traffic (chat,
// availability edits, low-priority signal noise) can't crowd out urgent updates when many devices are connected.
const CRITICAL_TYPES = new Set(['SIGNAL_ACCEPTED', 'MISSION_CREATED', 'MISSION_STATUS_CHANGED', 'SERVER_SNAPSHOT', 'RELAY_IMPORTED', 'HOST_DATA_REPLACED']);
const ROUTINE_WINDOW_MS = 1000;
let routineTypes = new Set();
let routineTimer = null;
let stats = { criticalSent: 0, routineBatchesSent: 0, routineMessagesCoalesced: 0 };
const send = (type, payload) => { const data = JSON.stringify({ type, payload, id: crypto.randomUUID() }); for (const s of sockets)
    if (s.readyState === WebSocket.OPEN)
        s.send(data); };
const isCritical = (type, payload) => CRITICAL_TYPES.has(type) || payload?.priority === 'CRITICAL' || payload?.priority === 'URGENT';
const broadcast = (type, payload) => {
    if (isCritical(type, payload)) {
        stats.criticalSent++;
        send(type, payload);
        return;
    }
    routineTypes.add(type);
    stats.routineMessagesCoalesced++;
    if (!routineTimer)
        routineTimer = setTimeout(() => { stats.routineBatchesSent++; send('ROUTINE_BATCH', { types: [...routineTypes] }); routineTypes = new Set(); routineTimer = null; }, ROUTINE_WINDOW_MS);
};
const ok = (res, data) => res.json({ data });
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
function lanIp() { for (const group of Object.values(os.networkInterfaces()))
    for (const n of group || [])
        if (n.family === 'IPv4' && !n.internal)
            return n.address; return '127.0.0.1'; }
const port = Number(process.env.PORT || 3000);
const localUrl = () => `http://${lanIp()}:${port}`;
// The host is the one machine running this server process. A browser is "on the host" only when its
// request arrives over the loopback interface; every phone reaches the server over the LAN instead.
// This is what lets the UI keep host-only controls (hotspot, database handoff) off client devices.
const isHostRequest = (req) => { const ip = String(req.ip || req.socket?.remoteAddress || ''); return ip === '::1' || ip === '127.0.0.1' || ip.endsWith('127.0.0.1'); };
const profile = z.object({ id: z.string().optional(), displayName: z.string().min(2).max(50), role: z.string().min(2).max(60), zone: z.string().min(2).max(60), skills: z.array(z.string().min(1).max(60)).default([]), languages: z.array(z.string().max(40)).default([]), resources: z.array(z.string().max(80)).default([]), availability: z.enum(AVAILABILITIES), emergencyOnly: z.boolean().default(false) });
const newSignal = z.object({ creatorId: z.string().uuid(), type: z.enum(SIGNAL_TYPES), title: z.string().min(3).max(100), description: z.string().max(1000).default(''), requiredSkill: z.string().max(80).optional(), requiredRole: z.string().max(80).optional(), offeredSkill: z.string().max(80).optional(), resource: z.string().max(100).optional(), quantity: z.number().int().positive().optional(), zone: z.string().min(2).max(60), priority: z.enum(PRIORITIES), peopleNeeded: z.number().int().min(1).max(20).default(1), expiresAt: z.string().optional() });
app.get('/api/health', (_, res) => ok(res, { status: 'online', database: 'online' }));
app.get('/api/server-info', async (req, res) => ok(res, { online: true, ip: lanIp(), url: localUrl(), qrCode: await QRCode.toDataURL(localUrl()), connectedClients: sockets.size, uptime: Math.floor((Date.now() - started) / 1000), broadcastStats: stats, isHost: isHostRequest(req) }));
app.post('/api/host/open-hotspot-settings', async (_, res) => { try {
    await promisify(execFile)('open', ['x-apple.systempreferences:com.apple.Sharing-Settings.extension']);
    ok(res, { opened: true });
}
catch {
    fail(res, 500, 'HOTSPOT_SETTINGS_UNAVAILABLE', 'Nexus could not open macOS Sharing settings. Open System Settings > General > Sharing manually.');
} });
// Host handoff: download the whole local database to move hosting to a different device, or
// upload one you were handed to take over as the new host — no cloud round-trip involved.
app.get('/api/host/export', (_, res) => { res.setHeader('Content-Disposition', 'attachment; filename="nexus-handoff.db"'); res.setHeader('Content-Type', 'application/octet-stream'); res.send(exportDatabaseFile()); });
app.post('/api/host/import', express.raw({ type: 'application/octet-stream', limit: '50mb' }), (req, res) => { if (!isHostRequest(req))
    return fail(res, 403, 'NOT_HOST', 'Only the device running the Nexus host can take over hosting. A phone can carry data with the relay instead.'); try {
    if (!Buffer.isBuffer(req.body) || !req.body.length)
        return fail(res, 400, 'VALIDATION_ERROR', 'No database file was received.');
    replaceDatabaseFile(req.body);
    broadcast('HOST_DATA_REPLACED', {});
    ok(res, { imported: true });
}
catch (e) {
    fail(res, 500, 'IMPORT_FAILED', e.message || 'Could not import that database file.');
} });
// Cross-hub relay: two Nexus hosts that can never see each other over the radio (different rooms,
// different hotspots) can still share state if a person's phone carries a downloaded snapshot from one
// and uploads it into the other. Import is an idempotent, last-write-wins merge by record id, so the
// same file can be carried and re-merged into multiple hosts without creating duplicates.
app.get('/api/relay/export', (_, res) => ok(res, repo.exportRelayPackage()));
app.post('/api/relay/import', (req, res) => { try {
    const result = repo.importRelayPackage(req.body);
    broadcast('RELAY_IMPORTED', result);
    ok(res, result);
}
catch (e) {
    fail(res, 500, 'IMPORT_FAILED', e.message || 'Could not import that relay package.');
} });
app.get('/api/users', (_, res) => ok(res, repo.users()));
app.get('/api/users/:id', (req, res) => { const u = repo.getUser(req.params.id); return u ? ok(res, u) : fail(res, 404, 'USER_NOT_FOUND', 'That local profile could not be found.'); });
app.post('/api/users', (req, res) => { const p = profile.safeParse(req.body); if (!p.success)
    return fail(res, 400, 'VALIDATION_ERROR', p.error.issues[0].message); const u = repo.saveUser(p.data); broadcast('USER_JOINED', u); ok(res, u); });
app.patch('/api/users/:id', (req, res) => { const p = profile.safeParse({ ...req.body, id: req.params.id }); if (!p.success)
    return fail(res, 400, 'VALIDATION_ERROR', p.error.issues[0].message); const u = repo.saveUser(p.data, req.params.id); broadcast('USER_UPDATED', u); ok(res, u); });
function compute(signal) { const found = rankMatches(signal, repo.users(), repo.rejections(signal.id)); repo.saveMatches(signal.id, found); return found; }
app.get('/api/signals', (_, res) => ok(res, repo.signals()));
app.get('/api/signals/:id', (req, res) => { const s = repo.getSignal(req.params.id); return s ? ok(res, s) : fail(res, 404, 'SIGNAL_NOT_FOUND', 'This signal could not be found.'); });
app.post('/api/signals', (req, res) => { const p = newSignal.safeParse(req.body); if (!p.success)
    return fail(res, 400, 'VALIDATION_ERROR', p.error.issues[0].message); if (!repo.getUser(p.data.creatorId))
    return fail(res, 400, 'USER_NOT_FOUND', 'Create a local profile first.'); const s = repo.saveSignal(p.data), matches = compute(s); broadcast('SIGNAL_CREATED', s); for (const m of matches)
    broadcast('SIGNAL_MATCHED', { signalId: s.id, userId: m.user.id, match: m }); ok(res, { signal: s, matches }); });
app.patch('/api/signals/:id', (req, res) => { const s = repo.updateSignal(req.params.id, req.body); if (!s)
    return fail(res, 404, 'SIGNAL_NOT_FOUND', 'This signal could not be found.'); broadcast('SIGNAL_UPDATED', s); ok(res, s); });
app.get('/api/signals/:id/matches', (req, res) => { const s = repo.getSignal(req.params.id); if (!s)
    return fail(res, 404, 'SIGNAL_NOT_FOUND', 'This signal could not be found.'); const m = compute(s); ok(res, m); });
app.post('/api/signals/:id/reject', (req, res) => { if (!repo.getUser(req.body.userId))
    return fail(res, 400, 'USER_NOT_FOUND', 'Profile required.'); repo.reject(req.params.id, req.body.userId, req.body.reason); broadcast('SIGNAL_REJECTED', { signalId: req.params.id, userId: req.body.userId }); ok(res, { rejected: true }); });
app.post('/api/signals/:id/cancel', (req, res) => { const s = repo.getSignal(req.params.id); if (!s)
    return fail(res, 404, 'SIGNAL_NOT_FOUND', 'This signal could not be found.'); if (s.creatorId !== req.body.actorId)
    return fail(res, 403, 'FORBIDDEN', 'Only the creator can cancel this request.'); const updated = repo.updateSignal(s.id, { status: 'CANCELLED' }); broadcast('SIGNAL_CANCELLED', updated); ok(res, updated); });
app.post('/api/signals/:id/accept', (req, res) => { const signal = repo.getSignal(req.params.id), actorId = req.body.userId; if (!signal)
    return fail(res, 404, 'SIGNAL_NOT_FOUND', 'This signal could not be found.'); if (signal.status !== 'OPEN')
    return fail(res, 409, 'MISSION_ALREADY_ACCEPTED', 'This request has already been accepted by another person.'); const matches = compute(signal); if (!matches.some((m) => m.user.id === actorId))
    return fail(res, 403, 'NOT_ELIGIBLE', 'You are not eligible to accept this request.'); try {
    const result = db.transaction(() => { const r = db.prepare("UPDATE signals SET status='ACCEPTED',updated_at=? WHERE id=? AND status='OPEN'").run(new Date().toISOString(), signal.id); if (!r.changes)
        throw new Error('already'); return repo.createMission(signal, actorId); })();
    const updated = repo.getSignal(signal.id);
    broadcast('SIGNAL_ACCEPTED', updated);
    broadcast('MISSION_CREATED', result);
    ok(res, result);
}
catch {
    return fail(res, 409, 'MISSION_ALREADY_ACCEPTED', 'This request has already been accepted by another person.');
} });
app.get('/api/missions', (_, res) => ok(res, repo.missions()));
app.get('/api/missions/:id', (req, res) => { const m = repo.getMission(req.params.id); return m ? ok(res, m) : fail(res, 404, 'MISSION_NOT_FOUND', 'This mission could not be found.'); });
app.patch('/api/missions/:id/status', (req, res) => { const m = repo.getMission(req.params.id); if (!m)
    return fail(res, 404, 'MISSION_NOT_FOUND', 'This mission could not be found.'); if (m.leadId !== req.body.actorId)
    return fail(res, 403, 'FORBIDDEN', 'Only the mission lead can update its status.'); try {
    assertTransition(m.status, req.body.status);
    const u = repo.updateMission(m.id, req.body.status, req.body.resolutionSummary);
    repo.activity('mission', m.id, req.body.actorId, `MISSION_${req.body.status}`);
    broadcast('MISSION_STATUS_CHANGED', u);
    ok(res, u);
}
catch (e) {
    fail(res, 400, 'INVALID_TRANSITION', e.message);
} });
app.post('/api/missions/:id/tasks', (req, res) => { const m = repo.getMission(req.params.id); if (!m)
    return fail(res, 404, 'MISSION_NOT_FOUND', 'This mission could not be found.'); if (m.leadId !== req.body.actorId)
    return fail(res, 403, 'FORBIDDEN', 'Only the mission lead can assign tasks.'); if (!req.body.title || req.body.title.length > 160)
    return fail(res, 400, 'VALIDATION_ERROR', 'Task title is required and must be under 160 characters.'); const t = repo.addTask(m.id, req.body); repo.activity('mission', m.id, req.body.actorId, 'TASK_CREATED', { title: t.title }); broadcast('MISSION_TASK_CREATED', t); ok(res, t); });
app.patch('/api/missions/:missionId/tasks/:taskId', (req, res) => { const m = repo.getMission(req.params.missionId); const task = repo.updateTask(req.params.taskId, req.body); if (!m || !task)
    return fail(res, 404, 'TASK_NOT_FOUND', 'This task could not be found.'); if (m.leadId !== req.body.actorId && req.body.actorId !== req.body.ownerId)
    return fail(res, 403, 'FORBIDDEN', 'Only the task owner or mission lead can update this task.'); broadcast('MISSION_TASK_UPDATED', { missionId: m.id, taskId: req.params.taskId }); ok(res, { updated: true }); });
app.get('/api/chat/:roomId/messages', (req, res) => ok(res, repo.roomMessages(req.params.roomId)));
app.post('/api/chat/:roomId/messages', (req, res) => { const content = String(req.body.content || '').trim(); if (!content || content.length > 1000)
    return fail(res, 400, 'VALIDATION_ERROR', 'Messages must be between 1 and 1,000 characters.'); if (!repo.getUser(req.body.authorId))
    return fail(res, 400, 'USER_NOT_FOUND', 'Profile required.'); const message = repo.addMessage(req.params.roomId, req.body.authorId, content); broadcast('CHAT_MESSAGE_CREATED', message); ok(res, message); });
app.get('/api/dashboard', (req, res) => { const all = repo.signals(), userId = String(req.query.userId || ''), mine = repo.missions().filter(m => m.requesterId === userId || m.leadId === userId), matches = all.filter(s => s.status === 'OPEN' && repo.matches(s.id).some((x) => x.user.id === userId)); ok(res, { critical: all.filter(s => s.status === 'OPEN' && s.priority === 'CRITICAL'), matching: matches, missions: mine, signals: all, people: repo.users(), completed: repo.missions().filter(m => m.status === 'RESOLVED').length, communityRoomId: repo.communityRoom() }); });
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
app.use(express.static(dist));
app.get(/^(?!\/api).*/, (_, res) => res.sendFile(path.join(dist, 'index.html')));
const wss = new WebSocketServer({ server });
wss.on('connection', ws => { sockets.add(ws); ws.send(JSON.stringify({ type: 'SERVER_SNAPSHOT', payload: { connectedClients: sockets.size } })); broadcast('SERVER_SNAPSHOT', { connectedClients: sockets.size }); ws.on('message', x => { try {
    if (JSON.parse(String(x)).type === 'PING')
        ws.send(JSON.stringify({ type: 'PONG' }));
}
catch { } }); ws.on('close', () => { sockets.delete(ws); broadcast('SERVER_SNAPSHOT', { connectedClients: sockets.size }); }); });
setInterval(() => { for (const s of sockets) {
    if (s.readyState === WebSocket.OPEN)
        s.ping();
} }, 30000);
server.listen(port, '0.0.0.0', () => console.log(`\nNexus host online\n  Local: ${localUrl()}\n  LAN:   http://${lanIp()}:${port}\n`));
