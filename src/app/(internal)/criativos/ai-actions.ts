'use server'

import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import { getOrgSecret, getAiProvider } from '@/lib/org-secrets'
import type { AppMetadata, CreativeRequestType } from '@/types/database'

const BLOCK_LABELS: Record<string, string> = {
  historia: 'História da empresa',
  diferenciais: 'Diferenciais',
  publico: 'Público-alvo',
  tom_de_voz: 'Tom de voz',
  outros: 'Outros',
}

const TYPE_LABELS: Record<CreativeRequestType, string> = {
  image: 'imagem/post',
  video: 'vídeo',
  site: 'site/landing page',
}

export async function generateBrief(
  clientId: string,
  requestType: CreativeRequestType,
  title: string,
): Promise<string> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  const organizationId = metadata?.organization_id
  const actorId = user.id

  const provider = await getAiProvider(organizationId)
  const secretKey = provider === 'openai' ? 'openai_api_key' : 'gemini_api_key'
  const envFallback = provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.LLM_API_KEY
  const apiKey = await getOrgSecret(organizationId, secretKey, envFallback)
  if (!apiKey) throw new Error(`IA não configurada: configure ${secretKey} em Configurações › Integrações`)

  // Verify client belongs to org
  const { data: client } = await supabase
    .from('clients')
    .select('id, name')
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (!client) throw new Error('Cliente inválido')

  const { data: blocks } = await supabase
    .from('knowledge_blocks')
    .select('block_type, title, content')
    .eq('client_id', clientId)
    .order('position', { ascending: true })

  const blocksSection = (blocks ?? [])
    .filter(b => b.content)
    .map(b => `**${BLOCK_LABELS[b.block_type] ?? b.block_type}**${b.title ? ` — ${b.title}` : ''}:\n${b.content}`)
    .join('\n\n')

  const prompt = `Você é um especialista em marketing digital e redação criativa para agências de tráfego pago.
Com base no perfil do cliente abaixo, escreva um brief criativo detalhado para um ${TYPE_LABELS[requestType]}.

TÍTULO DA PEÇA: ${title}
CLIENTE: ${client.name}

${blocksSection ? `PERFIL DO CLIENTE:\n${blocksSection}` : 'Nenhum perfil cadastrado — use informações genéricas de marketing digital.'}

Escreva o brief em português do Brasil. Inclua: objetivo, público-alvo, mensagem principal, formato sugerido e referências de estilo. Seja específico e objetivo. Máximo 300 palavras.`

  let text: string | undefined
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 800,
      }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error?.message ?? 'Erro na API de IA')
    text = data.choices?.[0]?.message?.content
  } else {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 800 },
        }),
      },
    )
    const data = await res.json()
    if (!res.ok) throw new Error(data.error?.message ?? 'Erro na API de IA')
    text = data.candidates?.[0]?.content?.parts?.[0]?.text
  }

  if (!text) throw new Error('Resposta vazia da API de IA')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'read',
    table_name: 'knowledge_blocks',
    record_id: clientId,
    diff: { ai_generation: true, request_type: requestType },
  })

  return text.trim()
}
