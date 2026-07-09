import { redirect } from 'next/navigation'

export default function AdminPage() {
  redirect('/configuracoes/equipe')
}

export async function generateMetadata() {
  return {}
}
