import { createClient } from '@/lib/supabase/server'
import { deletePipeline } from '@/app/(internal)/crm/pipeline-actions'
import Link from 'next/link'

export default async function PipelinesPage() {
  const supabase = await createClient()
  const { data: pipelines } = await supabase
    .from('pipelines')
    .select('id, name, client_id, is_default, created_at')
    .order('created_at', { ascending: true })

  return (
    <div className="p-6 max-w-3xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Pipelines</h1>
        <Link
          href="/crm/pipelines/novo"
          className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm hover:bg-indigo-700"
        >
          Novo pipeline
        </Link>
      </div>
      <div className="space-y-2">
        {pipelines?.map(pipeline => (
          <div key={pipeline.id} className="flex items-center justify-between p-4 border rounded-lg bg-white">
            <div>
              <span className="font-medium text-sm">{pipeline.name}</span>
              {pipeline.is_default && (
                <span className="ml-2 text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded">
                  padrão
                </span>
              )}
              {pipeline.client_id && (
                <span className="ml-2 text-xs text-gray-500">cliente</span>
              )}
            </div>
            <div className="flex gap-2">
              <Link
                href={`/crm/pipelines/${pipeline.id}`}
                className="text-sm text-indigo-600 hover:underline"
              >
                Estágios
              </Link>
              <form action={deletePipeline.bind(null, pipeline.id)}>
                <button
                  type="submit"
                  className="text-sm text-red-500 hover:underline"
                  onClick={e => { if (!confirm('Excluir pipeline?')) e.preventDefault() }}
                >
                  Excluir
                </button>
              </form>
            </div>
          </div>
        ))}
        {!pipelines?.length && (
          <p className="text-sm text-gray-500">Nenhum pipeline criado ainda.</p>
        )}
      </div>
    </div>
  )
}
