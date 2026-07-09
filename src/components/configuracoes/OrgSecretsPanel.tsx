'use client'

import { useState, useTransition } from 'react'
import { upsertSecret, revealSecret, testAiConnection, updateAiProvider } from '@/app/(internal)/configuracoes/integracoes/secrets-actions'

interface SecretGroup {
  groupTitle: string
  keys: { key: string; label: string }[]
}

interface Props {
  existingKeys: string[]
  aiProvider: 'gemini' | 'openai'
}

const SECRET_GROUPS: SecretGroup[] = [
  {
    groupTitle: 'Google Ads — Credenciais do App OAuth',
    keys: [
      { key: 'google_ads_client_id', label: 'Client ID' },
      { key: 'google_ads_client_secret', label: 'Client Secret' },
    ],
  },
  {
    groupTitle: 'Meta Ads — Credenciais do App',
    keys: [
      { key: 'meta_app_id', label: 'App ID' },
      { key: 'meta_app_secret', label: 'App Secret' },
    ],
  },
  {
    groupTitle: 'Inteligência Artificial',
    keys: [
      { key: 'gemini_api_key', label: 'Gemini API Key' },
      { key: 'openai_api_key', label: 'OpenAI API Key' },
    ],
  },
]

function SecretField({ secretKey, label, isSet }: { secretKey: string; label: string; isSet: boolean }) {
  const [isPending, startTransition] = useTransition()
  const [editing, setEditing] = useState(false)
  const [revealed, setRevealed] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [newValue, setNewValue] = useState('')

  function handleReveal() {
    startTransition(async () => {
      try {
        const val = await revealSecret(secretKey)
        setRevealed(val)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        await upsertSecret(secretKey, newValue)
        setEditing(false)
        setNewValue('')
        setRevealed(null)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <div className="flex items-center gap-3 py-2 border-b last:border-0">
      <div className="w-40 shrink-0">
        <p className="text-sm font-medium text-gray-700">{label}</p>
        <p className="text-xs text-gray-400">{isSet ? 'Configurado' : 'Não configurado'}</p>
      </div>
      <div className="flex-1 min-w-0">
        {editing ? (
          <form onSubmit={handleSave} className="flex gap-2">
            <input
              value={newValue}
              onChange={e => setNewValue(e.target.value)}
              type="password"
              autoComplete="new-password"
              required
              placeholder="Novo valor"
              className="flex-1 border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <button type="submit" disabled={isPending} className="text-xs bg-indigo-600 text-white rounded px-2 py-1 disabled:opacity-50">
              {isPending ? '…' : 'Salvar'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="text-xs text-gray-400 hover:text-gray-600">
              Cancelar
            </button>
          </form>
        ) : revealed !== null ? (
          <code className="text-xs bg-gray-100 px-2 py-1 rounded font-mono break-all">{revealed || '(vazio)'}</code>
        ) : (
          <code className="text-xs text-gray-400">••••••••</code>
        )}
        {error && <p className="text-xs text-red-600 mt-0.5">{error}</p>}
      </div>
      <div className="flex gap-2 shrink-0">
        {isSet && revealed === null && !editing && (
          <button onClick={handleReveal} disabled={isPending} className="text-xs text-indigo-600 hover:text-indigo-800 underline disabled:opacity-50">
            Revelar
          </button>
        )}
        <button onClick={() => { setEditing(true); setRevealed(null) }} className="text-xs text-gray-500 hover:text-gray-700">
          {isSet ? 'Atualizar' : 'Configurar'}
        </button>
      </div>
    </div>
  )
}

export default function OrgSecretsPanel({ existingKeys, aiProvider }: Props) {
  const [isPending, startTransition] = useTransition()
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({})
  const [currentProvider, setCurrentProvider] = useState<'gemini' | 'openai'>(aiProvider)

  function handleTest(provider: 'gemini' | 'openai') {
    startTransition(async () => {
      const result = await testAiConnection(provider)
      setTestResults(prev => ({ ...prev, [provider]: result }))
    })
  }

  function handleProviderChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const provider = e.target.value as 'gemini' | 'openai'
    setCurrentProvider(provider)
    startTransition(async () => {
      await updateAiProvider(provider)
    })
  }

  return (
    <div className="space-y-8">
      {SECRET_GROUPS.map(group => (
        <div key={group.groupTitle}>
          <h3 className="font-semibold text-gray-800 mb-3">{group.groupTitle}</h3>
          <div className="border rounded-lg bg-white divide-y">
            {group.keys.map(({ key, label }) => (
              <SecretField key={key} secretKey={key} label={label} isSet={existingKeys.includes(key)} />
            ))}
          </div>
          {group.groupTitle.startsWith('Inteligência') && (
            <div className="mt-3 flex items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">Provider padrão:</label>
                <select
                  value={currentProvider}
                  onChange={handleProviderChange}
                  disabled={isPending}
                  className="border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="gemini">Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
              </div>
              {(['gemini', 'openai'] as const).map(provider => (
                <div key={provider} className="flex items-center gap-1">
                  <button
                    onClick={() => handleTest(provider)}
                    disabled={isPending}
                    className="text-xs border px-2 py-1 rounded text-gray-600 hover:text-indigo-600 disabled:opacity-50"
                  >
                    Testar {provider === 'gemini' ? 'Gemini' : 'OpenAI'}
                  </button>
                  {testResults[provider] && (
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${testResults[provider].ok ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {testResults[provider].message}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
