import { LoginForm } from '@/components/auth/LoginForm'

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-center mb-2 text-gray-900">
          Brambilla Digital
        </h1>
        <p className="text-center text-sm text-gray-500 mb-8">
          Sistema Operacional
        </p>
        <LoginForm />
      </div>
    </div>
  )
}
