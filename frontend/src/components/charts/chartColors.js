// Hex color palette mirroring src/styles/tokens.css.
// Recharts renders SVG elements, so explicit hex strings ensure reliable styling.
export const CHART_COLORS = {
  bg: '#F5EFE6',
  surface: '#FFFFFF',
  latte: '#E6D5C3',
  latteDeep: '#D4BFA8',
  mocha: '#B99A7C',
  coffee: '#795548',
  espresso: '#352820',
  textMuted: '#6F5E53',
}

export const CATEGORY_COLORS = [
  CHART_COLORS.espresso,
  CHART_COLORS.coffee,
  '#9C7A63',
  CHART_COLORS.mocha,
  CHART_COLORS.latteDeep,
]
