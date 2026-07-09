import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import type { AppMetadata, UserRole } from '@/types/database'

interface Props {
  children: React.ReactNode
}

export default async function ConfiguracoesLayout({ children }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/dashboard')

  const role = metadata.role as UserRole | undefined

  if (role === 'admin_master') {
    return <>{children}</>
  }

  if (role === 'gestor') {
    // Gestores só acessam /configuracoes/relatorios
    // O redirect condicional por sub-rota é feito nas próprias páginas;
    // aqui garantimos que gestores não veem o hub ou outras sub-páginas
    // injetando o pathname via Server Component não é trivial no layout,
    // então cada sub-página faz seu próprio guard — aqui só bloqueamos roles não-autorizados
    return <>{children}</>
  }

  // social_media, colaborador, sdr, designer, editor → /dashboard
  redirect('/dashboard')
}
