import type { MissionStatus } from '@nexus/shared';
const transitions:Record<MissionStatus,MissionStatus[]>={OPEN:['MATCHED','ACCEPTED','CANCELLED','EXPIRED'],MATCHED:['ACCEPTED','CANCELLED','EXPIRED'],ACCEPTED:['IN_PROGRESS','BLOCKED','REASSIGNMENT_REQUIRED','CANCELLED'],IN_PROGRESS:['BLOCKED','REASSIGNMENT_REQUIRED','RESOLVED'],BLOCKED:['IN_PROGRESS','REASSIGNMENT_REQUIRED','CANCELLED'],REASSIGNMENT_REQUIRED:['ACCEPTED','CANCELLED'],RESOLVED:[],CANCELLED:[],EXPIRED:[]};
export function canTransition(from:MissionStatus,to:MissionStatus){return transitions[from].includes(to)}
export function assertTransition(from:MissionStatus,to:MissionStatus){if(!canTransition(from,to))throw new Error(`Cannot move mission from ${from} to ${to}`)}
