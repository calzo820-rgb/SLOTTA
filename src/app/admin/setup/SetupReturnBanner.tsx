'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSetupMobileAction } from './SetupActionContext'
import { useEffect, useState } from 'react'

type SetupSection = {
  id: 'hours' | 'staff' | 'services'
  incompleteLabel: string
  completeLabel: string
}

type SetupProgressResponse = {
  steps?: Array<{ id: string; complete: boolean }>
}

const SECTION_BY_PATH: Array<{ path: string; section: SetupSection }> = [
  {
    path: '/admin/hours',
    section: {
      id: 'hours',
      incompleteLabel: 'Orari da configurare',
      completeLabel: 'Orari configurati',
    },
  },
  {
    path: '/admin/staff',
    section: {
      id: 'staff',
      incompleteLabel: 'Operatore da configurare',
      completeLabel: 'Operatore configurato',
    },
  },
  {
    path: '/admin/services',
    section: {
      id: 'services',
      incompleteLabel: 'Servizio da configurare',
      completeLabel: 'Servizio configurato',
    },
  },
]

type SectionStatus = 'loading' | 'complete' | 'incomplete' | 'error'

export default function SetupReturnBanner({ visible }: { visible: boolean }) {
  const pathname = usePathname()
  const { mobileAction } = useSetupMobileAction()
  const section = SECTION_BY_PATH.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`))?.section
  const [sectionStatus, setSectionStatus] = useState<SectionStatus>('loading')

  useEffect(() => {
    if (!visible || !section) return

    let cancelled = false

    const refreshStatus = async () => {
      try {
        const response = await fetch('/api/admin/setup-progress', { cache: 'no-store' })
        const payload = await response.json() as SetupProgressResponse
        if (!response.ok) throw new Error('Progress unavailable')

        const step = payload.steps?.find(candidate => candidate.id === section.id)
        if (!cancelled) setSectionStatus(step?.complete ? 'complete' : 'incomplete')
      } catch {
        if (!cancelled) setSectionStatus('error')
      }
    }

    setSectionStatus('loading')
    void refreshStatus()

    const interval = window.setInterval(refreshStatus, 8000)
    const refreshOnVisible = () => {
      if (document.visibilityState === 'visible') void refreshStatus()
    }
    window.addEventListener('focus', refreshStatus)
    document.addEventListener('visibilitychange', refreshOnVisible)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener('focus', refreshStatus)
      document.removeEventListener('visibilitychange', refreshOnVisible)
    }
  }, [visible, section?.id])

  if (!visible || pathname === '/admin/setup') return null

  const statusLabel = !section
    ? null
    : sectionStatus === 'complete'
      ? section.completeLabel
      : sectionStatus === 'incomplete'
        ? section.incompleteLabel
        : sectionStatus === 'loading'
          ? 'Verifica in corso…'
          : 'Stato non disponibile'

  return (
    <>
      <div
        className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_rgba(15,29,45,0.10)] backdrop-blur"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto max-w-7xl px-4 pt-3 md:px-6">
          <div className="flex items-center justify-between gap-3">
            {section && statusLabel ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-w-0 items-center gap-2 text-xs font-bold sm:text-sm"
              >
                <span
                  aria-hidden="true"
                  className={[
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-black',
                    sectionStatus === 'complete'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : sectionStatus === 'incomplete'
                        ? 'border-slate-300 bg-slate-100 text-slate-500'
                        : 'border-slate-300 bg-white text-slate-400',
                  ].join(' ')}
                >
                  {sectionStatus === 'complete' ? '✓' : ''}
                </span>
                <span
                  className={[
                    'truncate',
                    sectionStatus === 'complete' ? 'text-emerald-800' : 'text-slate-700',
                  ].join(' ')}
                >
                  {statusLabel}
                </span>
              </div>
            ) : (
              <span aria-hidden="true" />
            )}

            <Link
              href="/admin/setup"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#FFC145] px-4 text-sm font-black text-[#0F1D2D] shadow-sm transition hover:bg-[#F5B52F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1D2D] focus-visible:ring-offset-2"
            >
              Torna alla guida
            </Link>
          </div>
          {mobileAction && (
            <button
              type="button"
              onClick={mobileAction.onClick}
              disabled={mobileAction.disabled}
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#FFC145] px-4 text-sm font-black text-[#0F1D2D] shadow-sm transition hover:bg-[#F5B52F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1D2D] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 md:hidden"
            >
              {mobileAction.label}
            </button>
          )}
        </div>
      </div>
      <div aria-hidden="true" className={mobileAction ? 'h-40 md:h-20' : 'h-24 md:h-20'} />
    </>
  )
}
