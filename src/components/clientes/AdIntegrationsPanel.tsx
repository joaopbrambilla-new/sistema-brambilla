'use client'

import { useState, useTransition } from 'react'
import { getAdAuthUrl, disconnectAdIntegration } from '@/app/(internal)/clientes/[id]/ad-integration-actions'
import type { AdIntegration } from '@/types/database'

const PLATFORM_LABELS = { google_ads: 'Google Ads', meta: 'Meta Ads' } as const

interface Props {
  clientId: string
  integrations: AdIntegration[]
  canManage: boolean
}

export default function AdIntegrationsPanel({ clientId, integrations, canManage }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const platforms: Array<'google_ads' | 'meta'> = ['google_ads', 'meta']

  function handleConnect(platform: 'google_ads' | 'meta') {
    setError(null)
    startTransition(async () => {
      try {
        const url = await getAdAuthUrl(clientId, platform)
        window.location.href = url
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleDisconnect(integrationId: string) {
    if (!confirm('Desconectar esta integração? Os tokens de acesso serão removidos.')) return
    setError(null)
    startTransition(async () => {
      try {
        await disconnectAdIntegration(integrationId)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <div className="border rounded-lg p-4 bg-white">
      <h2 className="text-base font-medium mb-3">Integrações de Ads</h2>
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      <div className="space-y-3">
        {platforms.map(platform => {
          const integration = integrations.find(i => i.platform === platform)
          const label = PLATFORM_LABELS[platform]
          return (
            <div key={platform} className="flex items-center justify-between py-2 border-b last:border-0">
              <div>
                <p className="text-sm font-medium text-gray-800">{label}</p>
                {integration ? (
                  <p className="text-xs text-gray-500">
                    Conta: {integration.account_id}
                    {integration.token_expires_at && (
                      <> · Expira: {new Date(integration.token_expires_at).toLocaleDateString('pt-BR')}</>
                    )}
                  </p>
                ) : (
                  <p className="text-xs text-gray-400">Não conectado</p>
                )}
              </div>
              {canManage ? (
                integration ? (
                  <button
                    onClick={() => handleDisconnect(integration.id)}
                    disabled={isPending}
                    className="text-xs text-red-600 hover:text-red-800 disabled:opacity-50"
                  >
                    Desconectar
                  </button>
                ) : (
                  <button
                    onClick={() => handleConnect(platform)}
                    disabled={isPending}
                    className="text-xs px-3 py-1 bg-indigo-600 text-white rounded hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {isPending ? 'Aguarde…' : 'Conectar'}
                  </button>
                )
              ) : (
                <span className="text-xs text-gray-400">
                  {integration ? 'Conectado' : 'Não conectado'}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
