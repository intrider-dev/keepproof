// Design-token guard from the Perspective handoff: no raw colour, spacing, radius or shadow
// outside src/styles/tokens.css. Everything else has to go through a semantic custom property.
const spacingValue =
    /^((0|auto|inherit|var\(--space-[\w-]+\)|env\([\w-]+\)|calc\([^;]*var\(--space-[\w-]+\)[^;]*\))\s*)+$/
const radiusValue = /^((0|inherit|var\(--radius-[\w-]+\))\s*)+$/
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
