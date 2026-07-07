'use client'

import { KanbanColumn } from './KanbanColumn'
import type { Lead, PipelineStage } from '@/types/database'

interface Props {
  stages: PipelineStage[]
  leads: Lead[]
  pipelineId: string
}

export function KanbanBoard({ stages, leads, pipelineId }: Props) {
  const leadsByStage = stages.reduce<Record<string, Lead[]>>((acc, stage) => {
    acc[stage.id] = leads.filter(l => l.stage_id === stage.id)
    return acc
  }, {})

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {stages.map(stage => (
        <KanbanColumn
          key={stage.id}
          stage={stage}
          leads={leadsByStage[stage.id] ?? []}
          allStages={stages}
          pipelineId={pipelineId}
        />
      ))}
      {stages.length === 0 && (
        <p className="text-sm text-gray-500">
          Este pipeline não tem estágios.{' '}
          <a href="/crm/pipelines" className="text-indigo-600 hover:underline">
            Adicione estágios
          </a>{' '}
          primeiro.
        </p>
      )}
    </div>
  )
}
