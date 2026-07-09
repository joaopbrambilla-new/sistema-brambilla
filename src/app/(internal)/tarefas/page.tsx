import { createClient } from '@/lib/supabase/server'
import { CreateTaskForm } from '@/components/tarefas/CreateTaskForm'
import { TaskRow } from '@/components/tarefas/TaskRow'
import type { AppMetadata, UserRole, TaskStatus } from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']

const STATUS_FILTER_LABELS: Record<string, string> = {
  all: 'Todas',
  pending: 'Pendentes',
  in_progress: 'Em andamento',
  done: 'Concluídas',
  cancelled: 'Canceladas',
}

interface Props {
  searchParams: { status?: string; client?: string }
}

export default async function TarefasPage({ searchParams }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = (user?.app_metadata as AppMetadata)?.role as UserRole
  const canDelete = MANAGER_ROLES.includes(role)

  const VALID_FILTER_STATUSES = ['pending', 'in_progress', 'done', 'cancelled', 'all'] as const
  const rawStatus = searchParams.status
  const statusFilter = rawStatus && (VALID_FILTER_STATUSES as readonly string[]).includes(rawStatus)
    ? rawStatus as TaskStatus | 'all'
    : undefined
  const clientFilter = searchParams.client

  let query = supabase
    .from('tasks')
    .select('*, client:clients(id, name), assignee:profiles!assigned_to(id, full_name)')
    .is('deleted_at', null)
    .order('due_date', { ascending: true, nullsFirst: false })

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter)
  }
  if (clientFilter) {
    query = query.eq('client_id', clientFilter)
  }

  const [{ data: tasks }, { data: clients }, { data: members }] = await Promise.all([
    query,
    supabase
      .from('clients')
      .select('id, name')
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('user_type', 'internal')
      .order('full_name', { ascending: true }),
  ])

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Tarefas</h1>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 mb-4 border-b">
        {Object.entries(STATUS_FILTER_LABELS).map(([value, label]) => {
          const active = (!searchParams.status && value === 'all') || searchParams.status === value
          return (
            <a
              key={value}
              href={(() => {
                const params = new URLSearchParams()
                if (value !== 'all') params.set('status', value)
                if (clientFilter) params.set('client', clientFilter)
                const qs = params.toString()
                return qs ? `/tarefas?${qs}` : '/tarefas'
              })()}
              className={`px-3 py-2 text-sm rounded-t-md ${
                active
                  ? 'bg-white border border-b-white -mb-px text-indigo-600 font-medium'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {label}
            </a>
          )
        })}
      </div>

      {/* Task list */}
      <div className="space-y-2 mb-8">
        {(tasks ?? []).length === 0 ? (
          <p className="text-sm text-gray-500 py-4">Nenhuma tarefa encontrada.</p>
        ) : (
          (tasks ?? []).map(task => (
            <TaskRow
              key={task.id}
              task={task}
              canDelete={canDelete}
              members={members ?? []}
            />
          ))
        )}
      </div>

      {/* Create task form */}
      <div className="border rounded-lg p-4 bg-white">
        <h2 className="text-base font-medium mb-4">Nova tarefa</h2>
        <CreateTaskForm
          clients={clients ?? []}
          members={members ?? []}
        />
      </div>
    </div>
  )
}
