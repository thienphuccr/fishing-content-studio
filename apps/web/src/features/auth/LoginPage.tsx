import { useAuth } from '@/app/providers/auth-context'
import { loginSchema, type LoginValues } from '@/features/auth/schema'
import { useI18n } from '@/hooks/useI18n'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type CSSProperties } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate } from 'react-router-dom'

const GREEN = '#128a4f'
const GREEN_DARK = '#0c6f3f'
const GREEN_TEXT = '#1aa35a'
const FIELD: CSSProperties = {
  display: 'block',
  height: 52,
  width: '100%',
  margin: 0,
  border: 0,
  borderRadius: 999,
  background: '#e7f6ed',
  padding: '0 24px',
  fontSize: 14,
  color: '#374151',
  outline: 'none',
}

export function LoginPage() {
  const { user, login } = useAuth()
  const { t } = useI18n()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  if (user) return <Navigate to="/" replace />

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null)
    try {
      await login(values.email.trim(), values.password)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('auth.fail'))
    }
  })

  return (
    <div className="flex min-h-full w-full items-center justify-center px-4 py-8" style={{ background: '#d8e6dc' }}>
      <div
        className="grid w-full max-w-[980px] overflow-hidden lg:grid-cols-2"
        style={{ borderRadius: 36, background: '#fff', boxShadow: '0 24px 70px rgba(12,70,40,0.22)' }}
      >
        <section
          className="relative flex min-h-0 flex-col items-center justify-center overflow-hidden px-12 text-center text-white lg:min-h-[640px]"
          style={{ background: GREEN, paddingTop: 72, paddingBottom: 64 }}
        >
          <div className="absolute -top-28 -left-32 rounded-full" style={{ width: '135%', height: '135%', background: GREEN_DARK }} />
          <div className="absolute -right-16 -bottom-20 rounded-full bg-white/10" style={{ width: 280, height: 280 }} />
          <div className="relative z-10 flex w-full max-w-sm flex-col items-center">
            <img
              src="/logo.png"
              alt="Fishing Lab"
              className="object-cover"
              style={{ width: 168, height: 168, borderRadius: '50%' }}
            />
            <p className="text-sm font-semibold tracking-[0.28em] text-white/85 uppercase" style={{ margin: '28px 0 0' }}>
              Fishing Lab
            </p>
            <h1 className="leading-tight font-semibold" style={{ margin: '56px 0 0', fontSize: 36 }}>
              {t('auth.welcomeBack')}
            </h1>
            <p className="mx-auto max-w-[280px] text-sm leading-7 text-white/80" style={{ margin: '18px 0 0' }}>
              {t('auth.hero')}
            </p>
          </div>
        </section>

        <section
          className="relative flex min-h-0 min-w-0 flex-col justify-center overflow-hidden px-10 lg:min-h-[640px] lg:px-16"
          style={{ paddingTop: 72, paddingBottom: 56 }}
        >
          <div className="absolute -top-20 -right-14 rounded-full" style={{ width: 180, height: 180, background: GREEN }} />
          <h2 className="text-center leading-none font-semibold lowercase" style={{ color: GREEN_TEXT, fontSize: 48, margin: 0 }}>
            {t('auth.welcome')}
          </h2>
          <p className="text-center text-sm text-gray-400" style={{ margin: '16px 0 0' }}>
            {t('auth.continue')}
          </p>

          <form className="flex flex-col" style={{ marginTop: 56 }} onSubmit={(event) => void onSubmit(event)}>
            <input
              id="login-email"
              type="email"
              placeholder={t('auth.email')}
              autoComplete="username"
              style={FIELD}
              {...form.register('email')}
            />
            {form.formState.errors.email ? (
              <p className="text-center text-sm text-red-600" style={{ margin: '12px 0 0' }}>
                {form.formState.errors.email.message}
              </p>
            ) : null}
            <input
              id="login-password"
              type="password"
              placeholder={t('auth.password')}
              autoComplete="current-password"
              style={{ ...FIELD, marginTop: 28 }}
              {...form.register('password')}
            />
            {form.formState.errors.password ? (
              <p className="text-center text-sm text-red-600" style={{ margin: '12px 0 0' }}>
                {form.formState.errors.password.message}
              </p>
            ) : null}
            <p className="text-center text-sm" style={{ color: GREEN_TEXT, margin: '20px 0 0' }}>
              {t('auth.forgot')}
            </p>
            {error ? <p className="text-center text-sm text-red-600" style={{ margin: '16px 0 0' }}>{error}</p> : null}
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="w-full text-xs font-semibold tracking-[0.28em] uppercase"
              style={{
                marginTop: 32,
                height: 52,
                border: 0,
                borderRadius: 999,
                background: GREEN_TEXT,
                color: '#fff',
                boxShadow: '0 10px 24px rgba(26,163,90,0.35)',
                opacity: form.formState.isSubmitting ? 0.7 : 1,
              }}
            >
              {form.formState.isSubmitting ? t('auth.loading') : t('auth.submit')}
            </button>
            <p className="text-center text-sm text-gray-400" style={{ margin: '28px 0 0' }}>
              {t('auth.internal')}
            </p>
          </form>
        </section>
      </div>
    </div>
  )
}
