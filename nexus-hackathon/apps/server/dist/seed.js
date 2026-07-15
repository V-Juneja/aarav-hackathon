import { db } from './database.js';
import { saveUser, saveSignal, communityRoom } from './repository.js';
const entries = [['Aarav', 'Coordinator', 'Building A', ['Communication', 'Logistics'], [], []], ['Riya', 'Doctor', 'Building C', ['Medical care', 'First aid'], [], []], ['Kabir', 'Electrician', 'Building A', ['Electrical repair'], [], []], ['Neha', 'Translator', 'Building B', ['Translation'], ['Hindi', 'English', 'Mandarin'], []], ['Vihaan', 'General volunteer', 'Building C', ['General assistance', 'Logistics'], [], []], ['Maya', 'Supplies manager', 'Medical Room', ['Logistics', 'Resource management'], [], ['Portable generator']]];
for (const [displayName, role, zone, skills, languages, resources] of entries)
    if (!(db.prepare('SELECT id FROM users WHERE display_name=?').get(displayName)))
        saveUser({ displayName, role, zone, skills, languages, resources, availability: 'AVAILABLE', emergencyOnly: false });
const maya = db.prepare("SELECT id FROM users WHERE display_name='Maya'").get();
if (maya && !db.prepare("SELECT id FROM signals WHERE title='Portable generator available'").get())
    saveSignal({ creatorId: maya.id, type: 'OFFER', title: 'Portable generator available', description: 'Generator ready for medical or shelter use.', resource: 'Portable generator', quantity: 1, zone: 'Medical Room', priority: 'IMPORTANT', peopleNeeded: 1 });
communityRoom();
console.log('Nexus demo data is ready.');
