// Sample day of eating: a flexible structure, not a meal plan to follow to the gram. Ideas cover
// omnivore, vegetarian and vegan choices and work with most cuisines.

export type Meal = { name: string; kcal: number; proteinG: number; ideas: string[] };

const SPLIT: { name: string; share: number; ideas: string[] }[] = [
  {
    name: 'Breakfast',
    share: 0.25,
    ideas: ['Eggs or tofu scramble with wholegrain bread, roti or oats', 'Greek yogurt or soy yogurt with fruit and nuts', 'Overnight oats made with milk or a protein-rich plant milk'],
  },
  {
    name: 'Lunch',
    share: 0.3,
    ideas: ['Chicken, fish, paneer or beans with rice, quinoa or flatbread', 'Lentil or chickpea curry with vegetables and rice', 'A big salad or bowl with a palm-sized protein and a fist of carbs'],
  },
  {
    name: 'Snack',
    share: 0.15,
    ideas: ['Cottage cheese, skyr or a soy yogurt with fruit', 'A protein shake (whey or plant) and a banana', 'Hummus or nut butter with wholegrain crackers'],
  },
  {
    name: 'Dinner',
    share: 0.3,
    ideas: ['Lean meat, fish, tofu or tempeh with potatoes or noodles and vegetables', 'Bean chili or dal with rice and a side of greens', 'Stir-fry with your choice of protein, plenty of vegetables and rice'],
  },
];

/** Splits the day's calories and protein across four meals (25 / 30 / 15 / 30%). */
export function sampleDay(kcal: number, proteinG: number): Meal[] {
  return SPLIT.map((m) => ({ name: m.name, kcal: Math.round((kcal * m.share) / 10) * 10, proteinG: Math.round((proteinG * m.share) / 5) * 5, ideas: m.ideas }));
}
