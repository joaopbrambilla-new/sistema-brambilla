'use client'

import { useState, useTransition, useRef } from 'react'
import { uploadAttachment, removeAttachment } from '@/app/(internal)/criativos/attachment-actions'
import type { CreativeRequestAttachment } from '@/types/database'

interface Props {
  requestId: string
  attachments: (CreativeRequestAttachment & { signedUrl: string | null })[]
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function AttachmentSection({ requestId, attachments }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('file', file)
    setError(null)
    startTransition(async () => {
      try {
        await uploadAttachment(requestId, formData)
        if (inputRef.current) inputRef.current.value = ''
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleRemove(storagePath: string) {
    if (!confirm('Remover este arquivo?')) return
    setError(null)
    startTransition(async () => {
      try {
        await removeAttachment(requestId, storagePath)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <div className="space-y-3">
      {/* File list */}
      {attachments.length > 0 && (
        <ul className="space-y-1">
          {attachments.map(att => (
            <li key={att.storage_path} className="flex items-center justify-between border rounded px-3 py-2 text-sm">
              <div className="flex-1 min-w-0">
                {att.signedUrl ? (
                  <a
                    href={att.signedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 hover:underline truncate block"
                  >
                    {att.filename}
                  </a>
                ) : (
                  <span className="text-gray-700 truncate block">{att.filename}</span>
                )}
                <span className="text-xs text-gray-400">{formatBytes(att.size)}</span>
              </div>
              <button
                onClick={() => handleRemove(att.storage_path)}
                disabled={isPending}
                className="ml-3 text-xs text-red-400 hover:text-red-600 disabled:opacity-50 shrink-0"
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Upload input */}
      <div>
        <label className="cursor-pointer inline-flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800">
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={handleUpload}
            disabled={isPending}
          />
          {isPending ? 'Enviando…' : '+ Adicionar arquivo'}
        </label>
        <p className="text-xs text-gray-400 mt-0.5">Máximo 20MB</p>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
