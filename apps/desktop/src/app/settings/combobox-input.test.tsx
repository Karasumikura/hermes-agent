import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { stubMenuDomApis } from '@/test/jsdom'

import { ComboboxInput } from './combobox-input'
import { ConfigField } from './config-field'

beforeAll(stubMenuDomApis)
afterEach(cleanup)

it('names the voice and TTS model fields after their visible settings labels', () => {
  render(
    <>
      <ConfigField
        enumOptions={['alloy', 'ash']}
        labelOverride="OpenAI Voice"
        onChange={vi.fn()}
        schema={{ type: 'string' }}
        schemaKey="tts.openai.voice"
        value="alloy"
      />
      <ConfigField
        enumOptions={['gpt-4o-mini-tts', 'tts-1']}
        labelOverride="OpenAI TTS Model"
        onChange={vi.fn()}
        schema={{ type: 'string' }}
        schemaKey="tts.openai.model"
        value="gpt-4o-mini-tts"
      />
    </>
  )

  expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'OpenAI Voice' }).value).toBe('alloy')
  expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'OpenAI TTS Model' }).value).toBe('gpt-4o-mini-tts')
})

it('reports the visible keyboard highlight without committing it or moving focus', async () => {
  const onChange = vi.fn()
  const picker = (value: string) => (
    <ComboboxInput
      aria-label="Chat Font"
      onChange={onChange}
      options={['Atkinson Hyperlegible', 'Lexend']}
      value={value}
    />
  )
  const { rerender } = render(picker('Lexend'))
  const input = screen.getByRole<HTMLInputElement>('combobox', { name: 'Chat Font' })

  act(() => input.focus())
  const listbox = await screen.findByRole('listbox')
  expect(input.getAttribute('aria-controls')).toBe(listbox.id)
  expect(input.hasAttribute('aria-activedescendant')).toBe(false)

  fireEvent.keyDown(input, { key: 'ArrowDown' })
  const first = within(listbox).getByRole('option', { name: 'Atkinson Hyperlegible' })
  await waitFor(() => expect(input.getAttribute('aria-activedescendant')).toBe(first.id))
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  const second = within(listbox).getByRole('option', { name: 'Lexend' })
  await waitFor(() => expect(input.getAttribute('aria-activedescendant')).toBe(second.id))
  expect(input.ownerDocument.activeElement).toBe(input)
  expect(input.value).toBe('Lexend')
  expect(onChange).not.toHaveBeenCalled()

  fireEvent.keyDown(input, { key: 'ArrowUp' })
  await waitFor(() => expect(input.getAttribute('aria-activedescendant')).toBe(first.id))
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onChange).toHaveBeenCalledWith('Atkinson Hyperlegible')
  expect(input.getAttribute('aria-expanded')).toBe('false')
  expect(input.hasAttribute('aria-controls')).toBe(false)
  expect(input.hasAttribute('aria-activedescendant')).toBe(false)

  fireEvent.keyDown(input, { key: 'ArrowDown' })
  await screen.findByRole('listbox')
  fireEvent.change(input, { target: { value: 'Private font name' } })
  expect(onChange).toHaveBeenLastCalledWith('Private font name')
  rerender(picker('Private font name'))
  expect(input.value).toBe('Private font name')
  expect(input.getAttribute('aria-expanded')).toBe('false')
  expect(input.hasAttribute('aria-activedescendant')).toBe(false)
})
