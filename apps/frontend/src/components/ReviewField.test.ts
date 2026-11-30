import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import ReviewField from './ReviewField.vue'
import type { ExtractionField } from '../types'

const receiptNumber: ExtractionField = {
  key: 'orderNumber',
  label: 'Receipt number',
  value: 'BH-73104',
  normalizedValue: 'BH-73104',
  confidence: 0.84,
  source: 'Read from the receipt line',
  errors: ['One character was unclear.'],
}

describe('ReviewField', () => {
  it('marks a low-confidence value with an icon-and-word badge and keeps the confidence visible', async () => {
    const view = render(ReviewField, { props: { field: receiptNumber, modelValue: 'BH-73104' } })

    const input = view.getByLabelText('Receipt number')
    expect(view.getByText('Check')).toBeTruthy()
    expect(view.getByText('One character was unclear. · 84% sure')).toBeTruthy()
    expect(input.getAttribute('aria-describedby')).toBe('review-orderNumber-helper')

    await fireEvent.update(input, 'BH-731O4')
    expect(view.emitted()['update:modelValue']?.[0]).toEqual(['BH-731O4'])
  })

  it('announces validation errors on the field itself', () => {
    const view = render(ReviewField, {
      props: { field: receiptNumber, modelValue: '', error: 'Enter the receipt number.' },
    })

    expect(view.getByLabelText('Receipt number').getAttribute('aria-invalid')).toBe('true')
    expect(view.getByText('Enter the receipt number.')).toBeTruthy()
  })

  it('asks for a value the extractor could not find', () => {
    const view = render(ReviewField, {
      props: {
        field: {
          ...receiptNumber,
          key: 'warrantyPeriod',
          label: 'Warranty',
          value: '',
          found: false,
        },
        modelValue: '',
      },
    })

    expect(view.getByText('Missing')).toBeTruthy()
    expect(view.getByPlaceholderText('Add warranty')).toBeTruthy()
    expect(view.getByLabelText('Warranty').getAttribute('aria-invalid')).toBe('true')
  })

  it('stops flagging a value once the person corrects it', async () => {
    const view = render(ReviewField, { props: { field: receiptNumber, modelValue: 'BH-73104' } })
    await view.rerender({ field: receiptNumber, modelValue: 'BH-73105' })

    expect(view.queryByText('Check')).toBeNull()
    expect(view.getByText('Changed by you.')).toBeTruthy()
  })
})
