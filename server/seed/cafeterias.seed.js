// Cafeteria menu seed data (Part B).
// TODO(Saniya): TEMPORARY data — replace prices/items with the real C1–C4 menus
// collected in Task B0 (photos pending) before the demo.
import { MenuItem } from '../src/modules/cafeterias/menuItem.model.js';

const MENUS = {
  C1: [
    ['Chai', 'Drinks', 60],
    ['Doodh Patti', 'Drinks', 80],
    ['Anda Paratha', 'Breakfast', 150],
    ['Aloo Paratha', 'Breakfast', 120],
    ['Chicken Biryani', 'Rice', 250],
    ['Daal Chawal', 'Rice', 180],
    ['Chicken Karahi (half)', 'Mains', 450],
    ['Daal Mash', 'Mains', 160],
    ['Roti', 'Breads', 25],
    ['Naan', 'Breads', 40],
    ['Samosa', 'Snacks', 40],
    ['Gulab Jamun', 'Desserts', 60],
  ],
  C2: [
    ['Zinger Burger', 'Fast food', 380],
    ['Chicken Burger', 'Fast food', 280],
    ['Chicken Shawarma', 'Fast food', 220],
    ['Fries', 'Fast food', 150],
    ['Club Sandwich', 'Fast food', 320],
    ['Chicken Pulao', 'Rice', 230],
    ['Chana Chawal', 'Rice', 150],
    ['Chai', 'Drinks', 70],
    ['Cold Drink (can)', 'Drinks', 100],
    ['Chicken Patty', 'Snacks', 90],
    ['Brownie', 'Desserts', 120],
  ],
  C3: [
    ['Pakora Plate', 'Snacks', 150],
    ['Samosa Chaat', 'Snacks', 130],
    ['Dahi Bhallay', 'Snacks', 140],
    ['Chicken Biryani', 'Rice', 240],
    ['Beef Pulao', 'Rice', 300],
    ['Halwa Puri', 'Breakfast', 180],
    ['Omelette Paratha', 'Breakfast', 140],
    ['Chicken Qorma', 'Mains', 320],
    ['Mixed Sabzi', 'Mains', 140],
    ['Roti', 'Breads', 25],
    ['Kheer', 'Desserts', 110],
    ['Lassi', 'Drinks', 120],
  ],
  C4: [
    ['Naan', 'Breads', 40],
    ['Roghni Naan', 'Breads', 70],
    ['Chicken Chowmein', 'Fast food', 300],
    ['Chicken Macaroni', 'Fast food', 250],
    ['Daal Chawal', 'Rice', 170],
    ['Chicken Biryani', 'Rice', 260],
    ['Aloo Anda Salan', 'Mains', 180],
    ['Chicken Handi (half)', 'Mains', 480],
    ['Chai', 'Drinks', 60],
    ['Fresh Juice', 'Drinks', 150],
    ['Kheer', 'Desserts', 140],
    ['Jalebi', 'Desserts', 80],
  ],
};

export default async function seed() {
  const docs = Object.entries(MENUS).flatMap(([cafeteria, items]) =>
    items.map(([name, category, price]) => ({ cafeteria, name, category, price })),
  );
  await MenuItem.create(docs);
  return docs.length;
}
