// Design-token guard from the Perspective handoff: no raw colour, spacing, radius or shadow
// outside src/styles/tokens.css. Everything else has to go through a semantic custom property.
// Each pattern is a strict grammar (terms separated by whitespace, calc() built only from tokens,
// env() and plain numbers), so matching stays linear and a raw length can't hide inside calc().
const spaceToken = String.raw`var\(--space-[\w-]+\)`
const envValue = String.raw`env\([\w-]+\)`
const calcOperand = String.raw`(?:${spaceToken}|${envValue}|-?\d+(?:\.\d+)?)`
const calcValue = String.raw`calc\(${calcOperand}(?:\s*[-+*/]\s*${calcOperand})*\)`
const spacingTerm = String.raw`(?:0|auto|inherit|${spaceToken}|${envValue}|${calcValue})`
const spacingValue = new RegExp(String.raw`^${spacingTerm}(?:\s+${spacingTerm})*$`)
const radiusTerm = String.raw`(?:0|inherit|var\(--radius-[\w-]+\))`
const radiusValue = new RegExp(String.raw`^${radiusTerm}(?:\s+${radiusTerm})*$`)
const shadowValue = /^(none|var\(--(shadow|focus|overlay)[\w-]*\))$/

export default {
    rules: {
        'color-no-hex': true,
        'color-named': 'never',
        'function-disallowed-list': [
            'rgb',
            'rgba',
            'hsl',
            'hsla',
            'hwb',
            'lab',
            'lch',
            'oklab',
            'oklch',
        ],
        'declaration-property-value-allowed-list': {
            '/^(margin|padding)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/': [
                spacingValue,
            ],
            '/^(gap|row-gap|column-gap)$/': [spacingValue],
            '/^border(-(start|end)-(start|end)|-(top|bottom)-(left|right))?-radius$/': [
                radiusValue,
            ],
            'box-shadow': [shadowValue],
        },
    },
    overrides: [
        {
            files: ['src/styles/tokens.css'],
            rules: {
                'color-no-hex': null,
                'declaration-property-value-allowed-list': null,
            },
        },
    ],
}
