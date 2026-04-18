import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCompactMoney(value: number): string {
  if (value >= 1000000) {
    const formatted = (value / 1000000).toFixed(1).replace('.0', '').replace('.', ',');
    return `R$ ${formatted}M`;
  }
  if (value >= 1000) {
    const formatted = (value / 1000).toFixed(1).replace('.0', '').replace('.', ',');
    return `R$ ${formatted}k`;
  }
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
}
