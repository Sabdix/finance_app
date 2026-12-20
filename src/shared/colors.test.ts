import { describe, expect, it } from 'vitest'
import { ACCOUNT_COLORS, isHexColor, nextAccountColor, summarizeByColor } from './colors'

describe('summarizeByColor', () => {
  it('suma débito/efectivo aparte de saldo y disponible de tarjetas, por color', () => {
    const [blue, green] = [ACCOUNT_COLORS[1].hex, ACCOUNT_COLORS[4].hex]
    const result = summarizeByColor([
      { color: green, type: 'debit', balance: 10000, creditLimit: null },
      { color: blue.toUpperCase(), type: 'credit', balance: -30000, creditLimit: 100000 },
      { color: blue, type: 'cash', balance: 5000, creditLimit: null },
      { color: blue, type: 'credit', balance: -20000, creditLimit: 50000 },
      { color: blue, type: 'credit', balance: -1000, creditLimit: null },
      { color: '#123456', type: 'debit', balance: 1, creditLimit: null }
    ])
    expect(result).toEqual([
      { color: blue, name: 'Azul', accountCount: 4, cash: 5000, creditBalance: -51000, creditAvailable: 100000 },
      { color: green, name: 'Verde', accountCount: 1, cash: 10000, creditBalance: null, creditAvailable: null },
      { color: '#123456', name: '#123456', accountCount: 1, cash: 1, creditBalance: null, creditAvailable: null }
    ])
  })
})

describe('nextAccountColor', () => {
  it('elige el primer color libre', () => {
    expect(nextAccountColor([])).toBe(ACCOUNT_COLORS[0].hex)
    expect(nextAccountColor([ACCOUNT_COLORS[0].hex, ACCOUNT_COLORS[1].hex.toUpperCase()])).toBe(ACCOUNT_COLORS[2].hex)
  })
  it('cuando todos están usados, elige el menos repetido', () => {
    const all = ACCOUNT_COLORS.map((c) => c.hex)
    expect(nextAccountColor([...all, ...all.slice(0, 5)])).toBe(ACCOUNT_COLORS[5].hex)
  })
})

describe('isHexColor', () => {
  it('valida colores #rrggbb', () => {
    expect(isHexColor('#A1b2C3')).toBe(true)
    expect(isHexColor('red')).toBe(false)
    expect(isHexColor('#fff')).toBe(false)
  })
})
