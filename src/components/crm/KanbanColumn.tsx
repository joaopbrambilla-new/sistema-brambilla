'use client'

import { useState } from 'react'
import { LeadCard } from './LeadCard'
import { CreateLeadForm } from './CreateLeadForm'
import type { Lead, PipelineStage } from '@/types/database'

interface Props {
  stage: PipelineStage
  leads: Lead[]
  allStages: PipelineStage[]
  pipelineId: string
}

export function KanbanColumn({ stage, leads, allStages, pipelineId }: Props) {
  const [showForm, setShowForm] = useState(false)

  return (
    <div className="flex flex-col w-72 shrink-0">
      <div
        className="flex items-center justify-between px-3 py-2 rounded-t-lg text-white text-sm font-medium"
        style={{ backgroundColor: stage.color }}
      >
        <span>{stage.name}</span>
        <span className="bg-black/20 text-xs px-1.5 py-0.5 rounded-full">{leads.length}</span>
      </div>
      <div className="bg-gray-100 rounded-b-lg flex-1 p-2 space-y-2 min-h-32">
        {leads.map(lead => (
          <LeadCard key={lead.id} lead={lead} stages={allStages} />
        ))}
        <button
          onClick={() => setShowForm(true)}
          className="w-full text-xs text-gray-500 hover:text-gray-700 py-1 border border-dashed border-gray-300 rounded"
        >
          + Adicionar lead
        </button>
      </div>
      {showForm && (
        <CreateLeadForm
          pipelineId={pipelineId}
          stages={allStages}
          defaultStageId={stage.id}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  )
}
