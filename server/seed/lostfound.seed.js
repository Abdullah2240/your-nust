// Lost & Found seed data (Part B).
// TODO(Saniya): TEMPORARY data — replace with the real examples collected in Task B0 before the demo.
import { LostItem } from '../src/modules/lostfound/lostItem.model.js';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);

// [type, itemName, category, location, daysAgo, description, owner, extras]
const ITEMS = [
  ['Lost', 'Black Casio FX-991 calculator', 'Electronics', 'SEECS LT-2', 2,
    'Left it on the third row after the Signals quiz. Name is written on the back.', 'ayesha'],
  ['Lost', 'Blue NUST ID card', 'Documents', 'Near the C1 cafeteria', 1,
    'Batch 2024, SEECS. Lost it somewhere between C1 and the SEECS gate.', 'bilal'],
  ['Lost', 'Grey Jansport backpack', 'Personal', 'Concordia-1 ground floor', 4,
    'Has a water bottle in the side pocket and a notebook with SMME notes inside.', 'bilal'],
  ['Lost', 'Airpods case, white', 'Electronics', 'Central Library, first floor', 6,
    'Only the case, with a small scratch on the lid.', 'ayesha', { status: 'Resolved' }],
  ['Found', 'Brown leather wallet', 'Personal', 'Student Services Centre', 1,
    'Found near the ATM. No cash inside, so tell me what the cards are and it is yours.', 'ayesha',
    { contactMethod: 'phone' }],
  ['Found', 'Bunch of keys on a red ring', 'Other', 'C2 cafeteria, outside seating', 3,
    'Three keys and a small bike lock key. Left them with me, not with security.', 'bilal'],
  ['Found', 'Prescription glasses, black frame', 'Personal', 'SEECS lawn bench', 5,
    'Found them folded on the bench by the lawn. Kept safe in a case.', 'ayesha'],
  ['Found', 'Scientific calculator, Casio', 'Electronics', 'SMME LT-1', 7,
    'Found after the Thermo class. Has initials scratched on the cover.', 'bilal', { status: 'Resolved' }],
];

export default async function seedLostFound({ users }) {
  const docs = ITEMS.map(([type, itemName, category, location, days, description, owner, extras]) => ({
    type,
    itemName,
    category,
    location,
    date: daysAgo(days),
    description,
    owner: users[owner]._id,
    // Posted when it was lost or found, so "2 days ago" on the cards looks real.
    createdAt: daysAgo(days),
    updatedAt: daysAgo(days),
    ...extras,
  }));
  // timestamps: false keeps the backdated createdAt instead of overwriting it with now.
  const created = await LostItem.insertMany(docs, { timestamps: false });
  return created.length;
}
