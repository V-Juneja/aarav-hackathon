import type { Match, Signal, User } from '@nexus/shared';

export function rankMatches(signal: Signal, users: User[], rejected: string[] = [], strict = false): Match[] {
  const exact = users.filter(u => u.id !== signal.creatorId && u.availability !== 'UNAVAILABLE' && !rejected.includes(u.id) && matchesQualification(signal, u));
  const fallbacks = signal.priority === 'CRITICAL' && exact.length === 0
    ? users.filter(u => u.id !== signal.creatorId && u.availability !== 'UNAVAILABLE' && !rejected.includes(u.id) && /nurse|first-aid volunteer/i.test(u.role)) : [];
  return [...exact, ...fallbacks].filter((u, i, all) => all.findIndex(x => x.id === u.id) === i)
    .filter(u => !strict || matchesQualification(signal, u))
    .map(user => score(signal, user, fallbacks.some(x => x.id === user.id)))
    .sort((a,b) => b.score-a.score || a.user.activeMissionCount-b.user.activeMissionCount || Number(b.user.zone===signal.zone)-Number(a.user.zone===signal.zone) || a.user.createdAt.localeCompare(b.user.createdAt) || a.user.id.localeCompare(b.user.id));
}
function matchesQualification(s:Signal,u:User) { return !s.requiredSkill && !s.requiredRole || !!s.requiredSkill && u.skills.some(x=>x.toLowerCase()===s.requiredSkill!.toLowerCase()) || !!s.requiredRole && u.role.toLowerCase()===s.requiredRole!.toLowerCase(); }
function score(signal:Signal, user:User, fallback:boolean):Match {
  let score=0; const reasons:string[]=[];
  if (signal.requiredSkill && user.skills.some(x=>x.toLowerCase()===signal.requiredSkill!.toLowerCase())) {score+=40; reasons.push(`${signal.requiredSkill} skill`);}
  if (signal.requiredRole && user.role.toLowerCase()===signal.requiredRole.toLowerCase()) {score+=20; reasons.push(`${signal.requiredRole} role`);}
  if (user.zone===signal.zone) {score+=15; reasons.push('Same zone');} else score-=5;
  if (user.availability==='AVAILABLE') {score+=15; reasons.push('Available now');}
  if (user.availability==='EMERGENCY_ONLY' && signal.priority==='CRITICAL') {score+=10; reasons.push('Emergency responder');}
  if (user.activeMissionCount===0) {score+=10; reasons.push('No active missions');} else if(user.activeMissionCount===1) score+=5;
  if (user.availability==='BUSY') score-=10;
  if(fallback) reasons.unshift('Fallback medical responder');
  return {user,score,reasons,fallback};
}
