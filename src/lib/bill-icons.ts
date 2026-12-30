import { CATEGORY_ICONS, type CategoryColor, type CategoryIconId } from '@/lib/categories';

/** What fits a bill's name, until someone chooses another. The first that fits is used. */
const BY_NAME: Array<[RegExp, CategoryIconId]> = [
  [/electric|power|stelco|fenaka/i, 'power'],
  [/water|mwsc|sewer/i, 'water'],
  [/internet|wi-?fi|broadband|raajje/i, 'wifi'],
  [/phone|mobile|dhiraagu|ooredoo/i, 'phone'],
  [/\bgas\b/i, 'flame'],
  [/\btv\b|cable|medianet|netflix/i, 'tv'],
  [/insurance|takaful/i, 'shield'],
  [/\brent\b/i, 'key'],
  [/loan|bank|mortgage/i, 'bank'],
  [/card/i, 'card'],
  [/school|tuition|college|class/i, 'school'],
  [/waste|garbage|trash|wamco/i, 'trash'],
  [/petrol|diesel|fuel/i, 'fuel'],
  [/\bcar\b|vehicle/i, 'car'],
  [/gym/i, 'gym'],
  [/repair|maintenance|service/i, 'repair'],
  [/doctor|medical|clinic/i, 'heart'],
  [/grocer/i, 'cart'],
  [/house|home|maid|clean/i, 'house'],
];

const COLORS: Partial<Record<CategoryIconId, CategoryColor>> = {
  power: 'amber',
  water: 'sky',
  wifi: 'violet',
  phone: 'emerald',
  flame: 'orange',
  tv: 'pink',
  shield: 'teal',
  key: 'indigo',
  bank: 'indigo',
  card: 'violet',
  school: 'teal',
  fuel: 'orange',
  car: 'sky',
  gym: 'red',
  heart: 'red',
  cart: 'emerald',
  house: 'indigo',
  gift: 'pink',
};

export const isIconId = (value: unknown): value is CategoryIconId =>
  CATEGORY_ICONS.some((icon) => icon === value);

/** A bill's icon and its colour: the one chosen for it, or what fits its name. */
export function billIcon(bill: { name: string; icon?: CategoryIconId }): {
  icon: CategoryIconId;
  color: CategoryColor;
} {
  const icon = bill.icon ?? BY_NAME.find(([words]) => words.test(bill.name))?.[1] ?? 'receipt';
  return { icon, color: COLORS[icon] ?? 'slate' };
}
