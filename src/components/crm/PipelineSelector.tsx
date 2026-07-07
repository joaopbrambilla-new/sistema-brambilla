'use client'

interface Pipeline {
  id: string
  name: string
}

interface Props {
  pipelines: Pipeline[]
  activePipelineId: string
}

export function PipelineSelector({ pipelines, activePipelineId }: Props) {
  return (
    <select
      defaultValue={activePipelineId}
      onChange={e => {
        window.location.href = `/crm?pipeline=${e.target.value}`
      }}
      className="border rounded-md px-3 py-1.5 text-sm"
    >
      {pipelines.map(p => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </select>
  )
}
