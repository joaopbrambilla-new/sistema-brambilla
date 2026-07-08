'use client'

import { useState, useTransition, useRef } from 'react'
import { addComment } from '@/app/(internal)/criativos/comment-actions'

interface Props {
  requestId: string
}

export function RequestCommentForm({ requestId }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = textareaRef.current?.value ?? ''
    setError(null)
    startTransition(async () => {
      try {
        await addComment(requestId, body)
        if (textareaRef.current) textareaRef.current.value = ''
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <textarea
        ref={textareaRef}
        rows={3}
        required
        placeholder="Adicione um comentário ou feedback de revisão..."
        className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={isPending}
        className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-50"
      >
        {isPending ? 'Enviando…' : 'Comentar'}
      </button>
    </form>
  )
}
