import type { AccountWithBalance } from './types'

/** Paleta para distinguir cuentas. Tonos medios que se leen bien sobre fondo claro. */
export const ACCOUNT_COLORS = [
  { hex: '#4f46e5', name: 'Índigo' },
  { hex: '#2563eb', name: 'Azul' },
  { hex: '#0284c7', name: 'Celeste' },
  { hex: '#0d9488', name: 'Turquesa' },
  { hex: '#059669', name: 'Verde' },
  { hex: '#65a30d', name: 'Lima' },
  { hex: '#d97706', name: 'Ámbar' },
  { hex: '#ea580c', name: 'Naranja' },
  { hex: '#dc2626', name: 'Rojo' },
  { hex: '#db2777', name: 'Rosa' },
  { hex: '#9333ea', name: 'Morado' },
  { hex: '#475569', name: 'Gris' }
] as const

/** Nombre del color si es de la paleta; si no, el código hexadecimal. */
export function colorName(hex: string): string {
  return ACCOUNT_COLORS.find((c) => c.hex === hex.toLowerCase())?.name ?? hex
}

/** Totales de las cuentas que comparten un color. Todos los montos en centavos. */
export interface ColorSummary {
  color: string
  name: string
  accountCount: number
  /** Suma de saldos de débito y efectivo (null si el color no tiene cuentas de ese tipo). */
  cash: number | null
  /** Suma de saldos de tarjetas de crédito; negativo = se debe (null si no hay tarjetas). */
  creditBalance: number | null
  /** Suma del crédito disponible (límite + saldo) de las tarjetas con límite registrado. */
  creditAvailable: number | null
}

type SummaryAccount = Pick<AccountWithBalance, 'color' | 'type' | 'balance' | 'creditLimit'>

/** Agrupa las cuentas por color, en el orden de la paleta (los colores fuera de ella van al final). */
export function summarizeByColor(accounts: SummaryAccount[]): ColorSummary[] {
  const groups = new Map<string, ColorSummary>()
  const plus = (acc: number | null, cents: number): number => (acc ?? 0) + cents
  for (const a of accounts) {
    const color = a.color.toLowerCase()
    const g = groups.get(color) ?? { color, name: colorName(color), accountCount: 0, cash: null, creditBalance: null, creditAvailable: null }
    g.accountCount++
    if (a.type === 'credit') {
      g.creditBalance = plus(g.creditBalance, a.balance)
      if (a.creditLimit !== null) g.creditAvailable = plus(g.creditAvailable, a.creditLimit + a.balance)
    } else {
      g.cash = plus(g.cash, a.balance)
    }
    groups.set(color, g)
  }
  const order = (hex: string): number => {
    const i = ACCOUNT_COLORS.findIndex((c) => c.hex === hex)
    return i === -1 ? ACCOUNT_COLORS.length : i
  }
  return [...groups.values()].sort((a, b) => order(a.color) - order(b.color) || a.color.localeCompare(b.color))
}

export const isHexColor = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s)

/** El primer color de la paleta que ninguna cuenta usa; si todos se usan, el menos repetido. */
export function nextAccountColor(used: string[]): string {
  const count = (hex: string): number => used.filter((u) => u.toLowerCase() === hex).length
  return ACCOUNT_COLORS.reduce((best, c) => (count(c.hex) < count(best.hex) ? c : best)).hex
}
