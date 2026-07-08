import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { TaskTemplateForm } from '@/components/tarefas/TaskTemplateForm'
import { TaskTemplateRow } from '@/components/tarefas/TaskTemplateRow'
import type { AppMetadata } from '@/types/database'

export default async function TaskTemplatesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = (user?.app_metadata as AppMetadata)?.role

  if (role !== 'admin_master' && role !== 'gestor') redirect('/tarefas')

  const [{ data: templates }, { data: clients }] = await Promise.all([
    supabase
      .from('task_templates')
      .select('*')
      .order('trigger_type', { ascending: true })
      .order('position', { ascending: true }),
    supabase
      .from('clients')
      .select('id, name')
      .is('deleted_at', null)
      .order('name', { ascending: true }),
  ])

  return (
    <div className="p-6 max-w-3xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Modelos de Tarefas</h1>
      </div>

      <div className="mb-8 border rounded-lg p-4 bg-white">
        <h2 className="text-base font-medium mb-4">Novo modelo</h2>
        <TaskTemplateForm clients={clients ?? []} />
      </div>

      <div className="space-y-2">
        {(templates ?? []).length === 0 ? (
          <p className="text-sm text-gray-500">Nenhum modelo criado.</p>
        ) : (
          (templates ?? []).map(t => (
            <TaskTemplateRow key={t.id} template={t} clients={clients ?? []} />
          ))
        )}
      </div>
    </div>
  )
}
