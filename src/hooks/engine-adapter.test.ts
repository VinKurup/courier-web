import { describe, it, expect } from 'vitest'
import { opsToPendingChanges, blocksToReplyText, messagesToThread } from './engine-adapter'
import type { MenuChangeOp } from '#/lib/api'
import type { AgentMessage, StreamingBlock } from './use-agent-chat'

describe('opsToPendingChanges', () => {
  it('maps each op to id+label using opId and summary', () => {
    const ops: MenuChangeOp[] = [
      { opId: 'a', type: 'addModifier', args: {}, summary: 'Add category Drinks' },
      { opId: 'b', type: 'updateModifier', args: {}, summary: 'Add Cola $3' },
    ]
    expect(opsToPendingChanges(ops)).toEqual([
      { id: 'a', label: 'Add category Drinks' },
      { id: 'b', label: 'Add Cola $3' },
    ])
  })
  it('returns [] for null/empty', () => {
    expect(opsToPendingChanges(null)).toEqual([])
    expect(opsToPendingChanges([])).toEqual([])
  })
})

describe('blocksToReplyText', () => {
  it('concatenates text blocks and ignores tool calls', () => {
    const blocks: StreamingBlock[] = [
      { type: 'text', content: 'Adding ' },
      { type: 'tool_call', toolCall: { id: '1', name: 'StageItem', args: {}, status: 'running' } },
      { type: 'text', content: 'Margherita' },
    ]
    expect(blocksToReplyText(blocks)).toBe('Adding Margherita')
  })
  it('returns null when there is no text', () => {
    expect(blocksToReplyText([])).toBeNull()
    expect(blocksToReplyText([{ type: 'tool_call', toolCall: { id: '1', name: 'X', args: {}, status: 'done' } }])).toBeNull()
  })
})

describe('messagesToThread', () => {
  it('keeps user messages and assistant messages with content, drops tool/empty', () => {
    const msgs: AgentMessage[] = [
      { role: 'user', content: 'add cola' },
      { role: 'assistant', content: 'Done.' },
      { role: 'assistant', content: '' },
      { role: 'tool', content: '{"ok":true}', toolName: 'StageItem' },
    ]
    expect(messagesToThread(msgs)).toEqual([
      { role: 'user', content: 'add cola' },
      { role: 'assistant', content: 'Done.' },
    ])
  })
})
