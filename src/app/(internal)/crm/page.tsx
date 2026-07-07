import { createClient } from '@/lib/supabase/server'
import { KanbanBoard } from '@/components/crm/KanbanBoard'
import { PipelineSelector } from '@/components/crm/PipelineSelector'
import Link from 'next/link'

interface Props {
  searchParams: { pipeline?: string }
}

export default async function CrmPage({ searchParams }: Props) {
  const supabase = await createClient()

  const { data: pipelines } = await supabase
    .from('pipelines')
    .select('id, name, is_default, client_id')
    .order('created_at', { ascending: true })

  // Determine active pipeline: from query param, then default, then first
  const activePipelineId =
    searchParams.pipeline ??
    pipelines?.find(p => p.is_default && !p.client_id)?.id ??
    pipelines?.[0]?.id

  if (!pipelines?.length) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold mb-4">CRM</h1>
        <p className="text-sm text-gray-500">
          Nenhum pipeline criado.{' '}
          <Link href="/crm/pipelines" className="text-indigo-600 hover:underline">
            Criar pipeline
          </Link>
        </p>
      </div>
    )
  }

  const [{ data: stages }, { data: leads }] = await Promise.all([
    supabase
      .from('pipeline_stages')
      .select('*')
      .eq('pipeline_id', activePipelineId!)
      .order('position', { ascending: true }),
    supabase
      .from('leads')
      .select('*')
      .eq('pipeline_id', activePipelineId!)
      .is('deleted_at', null),
  ])

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">CRM</h1>
        <div className="flex items-center gap-3">
          <PipelineSelector
            pipelines={pipelines}
            activePipelineId={activePipelineId!}
          />
        </div>
      </div>
      <KanbanBoard
        stages={stages ?? []}
        leads={leads ?? []}
        pipelineId={activePipelineId!}
      />
    </div>
  )
}
