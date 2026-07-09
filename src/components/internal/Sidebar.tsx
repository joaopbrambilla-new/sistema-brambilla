import Link from 'next/link'
import type { UserRole } from '@/types/database'

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/clientes', label: 'Clientes' },
  { href: '/crm', label: 'CRM' },
  { href: '/tarefas', label: 'Tarefas' },
  { href: '/criativos', label: 'Criativos' },
  { href: '/relatorios', label: 'Relatórios' },
]

export function Sidebar({ role }: { role?: UserRole }) {
  return (
    <aside className="w-56 bg-gray-900 text-white flex flex-col shrink-0">
      <div className="p-5 border-b border-gray-700">
        <span className="font-bold text-sm tracking-wide">Brambilla Digital</span>
      </div>
      <nav className="flex-1 p-3 space-y-0.5">
        {NAV_ITEMS.map(item => (
          <Link
            key={item.href}
            href={item.href}
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            {item.label}
          </Link>
        ))}
        {(role === 'admin_master' || role === 'gestor') && (
          <Link
            href="/crm/pipelines"
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            Pipelines
          </Link>
        )}
        {(role === 'admin_master' || role === 'gestor') && (
          <Link
            href="/tarefas/templates"
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            Modelos de Tarefas
          </Link>
        )}
        {role === 'admin_master' && (
          <Link
            href="/configuracoes"
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            Configurações
          </Link>
        )}
        {role === 'gestor' && (
          <Link
            href="/configuracoes/relatorios"
            className="block px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            Config. Relatórios
          </Link>
        )}
      </nav>
    </aside>
  )
}
