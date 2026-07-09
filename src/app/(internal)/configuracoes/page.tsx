import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata, UserRole } from '@/types/database'

export default async function ConfiguracoesHubPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  const role = metadata.role as UserRole | undefined

  // Gestores → direto para relatórios
  if (role !== 'admin_master') redirect('/configuracoes/relatorios')

  // Status badges calculados server-side
  const [
    { count: uazapiCount },
    { data: adIntegrations },
  ] = await Promise.all([
    supabase
      .from('uazapi_instances')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true),
    supabase
      .from('ad_integrations')
      .select('token_expires_at')
      .lt('token_expires_at', new Date().toISOString()),
  ])

  const expiredTokens = adIntegrations?.length ?? 0

  const cards = [
    {
      href: '/configuracoes/organizacao',
      title: 'Organização',
      description: 'Nome, slug e plano da agência',
      badge: null,
      badgeVariant: undefined,
    },
    {
      href: '/configuracoes/equipe',
      title: 'Equipe',
      description: 'Membros, convites e papéis',
      badge: null,
      badgeVariant: undefined,
    },
    {
      href: '/configuracoes/integracoes',
      title: 'Integrações',
      description: 'WhatsApp, Google Ads, Meta Ads e IA',
      badge: uazapiCount
        ? `${uazapiCount} instância${uazapiCount === 1 ? '' : 's'} ativa${uazapiCount === 1 ? '' : 's'}`
        : expiredTokens > 0
        ? `${expiredTokens} token${expiredTokens === 1 ? '' : 's'} expirado${expiredTokens === 1 ? '' : 's'}`
        : null,
      badgeVariant: expiredTokens > 0 ? 'error' : 'info',
    },
    {
      href: '/configuracoes/webhooks',
      title: 'Webhooks',
      description: 'URL de entrada, roteamento e logs',
      badge: null,
      badgeVariant: undefined,
    },
    {
      href: '/configuracoes/relatorios',
      title: 'Relatórios',
      description: 'Período padrão e métricas incluídas',
      badge: null,
      badgeVariant: undefined,
    },
  ]

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-2xl font-bold mb-2">Configurações</h1>
      <p className="text-sm text-gray-500 mb-8">Central de configuração da Brambilla Digital.</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {cards.map(card => (
          <Link
            key={card.href}
            href={card.href}
            className="group block bg-white border border-gray-200 rounded-xl p-5 hover:border-indigo-400 hover:shadow-sm transition-all"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold text-gray-900 group-hover:text-indigo-600">
                {card.title}
              </h2>
              {card.badge && (
                <span
                  className={`shrink-0 text-xs font-medium px-2 py-0.5 rounded-full ${
                    card.badgeVariant === 'error'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-indigo-100 text-indigo-700'
                  }`}
                >
                  {card.badge}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500 mt-1">{card.description}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
