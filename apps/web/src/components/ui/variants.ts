/** Shared utility recipes, usable by Astro and client-side TypeScript alike. */
export const shell = 'mx-auto w-full max-w-site px-gutter-mobile min-[501px]:px-gutter-tablet min-[851px]:px-gutter';
export const eyebrow = 'flex items-center gap-2 text-micro font-bold tracking-label text-primary rtl:tracking-normal';
export const pageTitle = 'mt-2 text-page-title font-bold leading-[1.15] tracking-page text-heading rtl:leading-[1.35] rtl:tracking-normal';
export const pageDescription = 'mt-2 leading-relaxed text-muted-foreground';

const buttonBase = 'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50';
const buttonVariants = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
  secondary: 'border border-border bg-background text-foreground hover:bg-muted',
  ghost: 'text-foreground hover:bg-muted',
} as const;
const buttonSizes = {
  default: 'min-h-10 px-4 py-3 text-sm',
  small: 'min-h-8 px-3 py-1.5 text-xs',
  icon: 'size-9',
  compact: 'size-7',
} as const;
export type ButtonVariant = keyof typeof buttonVariants;
export type ButtonSize = keyof typeof buttonSizes;
export function buttonVariantsFor(variant: ButtonVariant = 'primary', size: ButtonSize = 'default') {
  return `${buttonBase} ${buttonVariants[variant]} ${buttonSizes[size]}`;
}

export const controlLabel = 'flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted-foreground';
export const field = 'h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm font-normal text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50';
export const card = 'rounded-xl border border-border bg-card text-card-foreground';
export const statBox = `${card} flex min-w-0 flex-col gap-1.5 p-4`;
export const statLabel = 'text-xs text-muted-foreground';
export const statValue = 'text-xl font-semibold text-heading wrap-anywhere';
export const table = 'w-full border-separate border-spacing-0 text-sm [&_tbody_tr:last-child_td]:border-b-0 [&_tbody_tr:hover_td]:bg-muted';
const cell = 'min-w-[110px] max-w-[380px] border-b border-border px-3.5 py-2.5 text-start wrap-anywhere';
export const tableCell = cell;
export const tableHead = `${cell} sticky top-0 z-10 bg-muted text-xs font-semibold text-muted-foreground`;
export const previewTable = 'w-full min-w-[340px] table-fixed border-collapse text-start text-xs [&_tbody_tr:last-child_td]:border-b-0 [&_tbody_tr:hover_td]:bg-muted';
const previewCell = 'truncate border-b border-border px-2.5 py-2.5 text-start';
export const previewTableCell = previewCell;
export const previewTableHead = `${previewCell} bg-muted text-caption font-semibold text-muted-foreground`;
