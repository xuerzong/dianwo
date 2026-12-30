import { colorsToRgbVars } from '@dianwo.co/constants'

export const getThemeTokenCss = (selector: string): string => {
  return `${selector}{${colorsToRgbVars()}--border-width:1px;--border-radius-2xl:1.5rem;--border-radius-xl:1.25rem;--border-radius-lg:1rem;--border-radius:0.75rem;--border-radius-sm:0.5rem;--border-radius-xs:0.25rem;--font-app:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;--font-sans:var(--font-app);--border-color:rgb(var(--color-neutral-200));--background-color:rgb(var(--color-white));--page-background:rgb(var(--color-neutral-50));--surface-2:rgb(var(--color-neutral-100));--text:rgb(var(--color-neutral-950));--text-2:rgb(var(--color-neutral-700));--muted:rgb(var(--color-neutral-500));--primary:rgb(var(--color-primary-600));--primary-strong:rgb(var(--color-primary-700));--primary-soft:rgb(var(--color-primary-50));--success:rgb(var(--color-green-600));--success-soft:rgb(var(--color-green-50));--warning:rgb(var(--color-orange-500));--warning-soft:rgb(var(--color-orange-50));--danger:rgb(var(--color-red-600));--danger-soft:rgb(var(--color-red-50));--shadow-sm:none;--shadow:none;--shadow-lg:0 1rem 3rem rgb(var(--color-slate-900) / 0.22);}`
}

export const BASE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; color: inherit; background: none; border: none; padding: 0; cursor: pointer; outline: none; }
input, textarea, select { font: inherit; color: inherit; }
textarea { resize: vertical; }
::placeholder { color: rgb(var(--color-neutral-400)); }
`
