import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { StageManager } from '@/components/crm/StageManager'
import Link from 'next/link'

export default async function PipelineDetailPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()

  const [{ data: pipeline }, { data: stages }] = await Promise.all([
    supabase
      .from('pipelines')
      .select('id, name, is_default, client_id')
      .eq('id', params.id)
      .single(),
    supabase
      .from('pipeline_stages')
      .select('*')
      .eq('pipeline_id', params.id)
      .order('position', { ascending: true }),
  ])

  if (!pipeline) notFound()

  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/crm/pipelines" className="text-sm text-gray-500 hover:text-gray-700">
          ← Pipelines
        </Link>
        <h1 className="text-xl font-semibold">{pipeline.name} — Estágios</h1>
      </div>
      <StageManager pipelineId={params.id} initialStages={stages ?? []} />
    </div>
  )
}
