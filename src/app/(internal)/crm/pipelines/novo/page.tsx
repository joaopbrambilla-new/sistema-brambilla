import { createPipeline } from '@/app/(internal)/crm/pipeline-actions'
import { redirect } from 'next/navigation'

export default function NovoPipelinePage() {
  async function handleCreate(formData: FormData) {
    'use server'
    const result = await createPipeline(formData)
    redirect(`/crm/pipelines/${result.id}`)
  }

  return (
    <div className="p-6 max-w-md">
      <h1 className="text-xl font-semibold mb-6">Novo Pipeline</h1>
      <form action={handleCreate} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nome</label>
          <input
            name="name"
            required
            className="w-full border rounded-md px-3 py-2 text-sm"
            placeholder="Ex: Funil de Vendas"
          />
        </div>
        <div className="flex items-center gap-2">
          <input type="checkbox" name="is_default" value="true" id="is_default" />
          <label htmlFor="is_default" className="text-sm text-gray-700">Pipeline padrão</label>
        </div>
        <button
          type="submit"
          className="w-full bg-indigo-600 text-white py-2 rounded-md text-sm hover:bg-indigo-700"
        >
          Criar pipeline
        </button>
      </form>
    </div>
  )
}
