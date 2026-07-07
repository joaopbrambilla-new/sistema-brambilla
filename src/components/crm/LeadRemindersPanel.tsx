'use client'

import { useState, useTransition } from 'react'
import { createReminder, deleteReminder, sendWhatsApp } from '@/app/(internal)/crm/detail-actions'
import type { LeadReminder } from '@/types/database'

interface Props {
  leadId: string
  phone: string | null
  reminders: LeadReminder[]
}

export function LeadRemindersPanel({ leadId, phone, reminders }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [whatsAppMsg, setWhatsAppMsg] = useState('')
  const [isPending, startTransition] = useTransition()

  function handleCreate(formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await createReminder(leadId, formData)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function handleDelete(reminderId: string) {
    if (!confirm('Excluir lembrete?')) return
    setError(null)
    startTransition(async () => {
      try {
        await deleteReminder(reminderId, leadId)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function handleSendWhatsApp() {
    if (!phone) { setError('Lead sem telefone'); return }
    if (!whatsAppMsg.trim()) { setError('Digite uma mensagem'); return }
    setError(null)
    startTransition(async () => {
      try {
        await sendWhatsApp(leadId, phone, whatsAppMsg)
        setWhatsAppMsg('')
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold mb-3">Lembretes</h2>
        <div className="space-y-2 mb-3">
          {reminders.map(r => (
            <div key={r.id} className="flex items-start justify-between p-2 border rounded-md text-sm">
              <div>
                <p className="font-medium">{new Date(r.scheduled_at).toLocaleString('pt-BR')}</p>
                <p className="text-gray-600">{r.message}</p>
                {r.sent && <p className="text-xs text-green-600">Enviado</p>}
              </div>
              {!r.sent && (
                <button onClick={() => handleDelete(r.id)} disabled={isPending}
                  className="text-red-400 hover:text-red-600 text-xs ml-2">
                  Excluir
                </button>
              )}
            </div>
          ))}
          {reminders.length === 0 && <p className="text-sm text-gray-500">Nenhum lembrete.</p>}
        </div>
        <form action={handleCreate} className="space-y-2">
          <input
            name="scheduled_at"
            type="datetime-local"
            required
            className="w-full border rounded-md px-3 py-2 text-sm"
          />
          <textarea
            name="message"
            rows={2}
            placeholder="Mensagem do lembrete..."
            required
            className="w-full border rounded-md px-3 py-2 text-sm"
          />
          <button type="submit" disabled={isPending}
            className="w-full bg-indigo-600 text-white py-2 rounded-md text-sm hover:bg-indigo-700 disabled:opacity-50">
            {isPending ? 'Salvando...' : 'Criar lembrete'}
          </button>
        </form>
      </div>

      {phone && (
        <div>
          <h2 className="text-base font-semibold mb-2">WhatsApp</h2>
          <p className="text-xs text-gray-500 mb-2">Enviar para: {phone}</p>
          <textarea
            rows={3}
            value={whatsAppMsg}
            onChange={e => setWhatsAppMsg(e.target.value)}
            placeholder="Mensagem..."
            className="w-full border rounded-md px-3 py-2 text-sm mb-2"
          />
          <button onClick={handleSendWhatsApp} disabled={isPending || !whatsAppMsg.trim()}
            className="w-full bg-green-600 text-white py-2 rounded-md text-sm hover:bg-green-700 disabled:opacity-50">
            {isPending ? 'Enviando...' : 'Enviar WhatsApp'}
          </button>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
