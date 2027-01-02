import React from 'react';
import {
  Baby,
  BedDouble,
  BusFront,
  Camera,
  Car,
  Coffee,
  CreditCard,
  Droplets,
  Dumbbell,
  Ellipsis,
  Flame,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  KeyRound,
  Landmark,
  PartyPopper,
  Pill,
  Plane,
  ReceiptText,
  Shield,
  Ship,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  Ticket,
  Trash,
  Tv,
  Utensils,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import AirLandIcon from '@/components/AirLandIcon';
import { CATEGORY_COLORS, type Category, type CategoryIconId } from '@/lib/categories';

export const ICONS: Record<CategoryIconId, LucideIcon> = {
  plane: Plane,
  car: Car,
  'air and land': AirLandIcon,
  fuel: Fuel,
  bus: BusFront,
  ship: Ship,
  bed: BedDouble,
  house: House,
  key: KeyRound,
  food: Utensils,
  coffee: Coffee,
  cart: ShoppingCart,
  bag: ShoppingBag,
  shirt: Shirt,
  gift: Gift,
  baby: Baby,
  heart: HeartPulse,
  pill: Pill,
  school: GraduationCap,
  ticket: Ticket,
  camera: Camera,
  phone: Smartphone,
  wifi: Wifi,
  power: Zap,
  water: Droplets,
  repair: Wrench,
  gym: Dumbbell,
  party: PartyPopper,
  flame: Flame,
  tv: Tv,
  shield: Shield,
  bank: Landmark,
  card: CreditCard,
  trash: Trash,
  receipt: ReceiptText,
  dots: Ellipsis,
};

/** A square around an icon, at the start of a row. */
export function IconBox({
  Icon,
  className,
  label,
}: {
  Icon: LucideIcon;
  className: string;
  /** Said in place of the icon. */
  label?: string;
}) {
  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label, title: label } : { 'aria-hidden': true })}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${className}`}
    >
      <Icon className="h-[17px] w-[17px]" />
    </span>
  );
}

/** What it went on, or an empty mark when that wasn't said. */
export default function CategoryIcon({
  category,
  named = false,
}: {
  category: Category | null;
  /** Its name isn't written beside it. */
  named?: boolean;
}) {
  if (!category) {
    return (
      <IconBox
        Icon={Tag}
        label={named ? 'No Category' : undefined}
        className="border border-dashed border-ui-300 text-ui-400"
      />
    );
  }
  const { soft, text } = CATEGORY_COLORS[category.color];
  return (
    <IconBox
      Icon={ICONS[category.icon]}
      label={named ? category.name : undefined}
      className={`${soft} ${text}`}
    />
  );
}
