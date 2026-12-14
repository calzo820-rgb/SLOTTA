'use client'

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { MarketplaceCategory } from '@/lib/marketplaceTypes'

type Preference = { opt_in: boolean; category: MarketplaceCategory | null; description: string | null }
const empty: Preference = { opt_in: false, category: null, description: '' }

export default function MarketplaceOptInSection() {
  const [value, setValue] = useState<Preference>(empty)
  const [canOptIn, setCanOptIn] = useState(false)
  const [reason, setReason] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setLoading(true); setError(null)
    try {
      const response = await fetch('/api/admin/marketplace', { cache: 'no-store' })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || 'Impossibile caricare le impostazioni.')
      setValue({ ...empty, ...payload.preference })
      setCanOptIn(payload.canOptIn === true)
      setReason(payload.reason ?? null)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossibile caricare le impostazioni.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage(null); setError(null)
    try {
      const response = await fetch('/api/admin/marketplace', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || 'Impossibile salvare le impostazioni.')
      setValue({ ...empty, ...payload.preference }); setMessage('Preferenze Marketplace salvate.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Impossibile salvare le impostazioni.') }
    finally { setSaving(false) }
  }

  return <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
    <div className="border-b border-[#D7EEF0] bg-gradient-to-r from-[#F3FBFB] to-[#F8FAFC] px-5 py-4">
      <p className="text-sm font-black uppercase tracking-wide text-[#1FA7A6]">Visibilità su Slotta</p>
      <h2 className="mt-1 text-xl font-black text-[#0F1D2D]">Marketplace</h2>
    </div>
    <form onSubmit={save} className="grid gap-4 p-5">
      <p className="text-sm leading-6 text-slate-600">Se vuoi, puoi far trovare la tua attività nel Marketplace Slotta. L’adesione è facoltativa, inclusa nel tuo piano e senza commissioni sulle prenotazioni.</p>
      {loading ? <p className="text-sm text-slate-500">Caricamento preferenze…</p> : <>
        <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold leading-5">
          <input type="checkbox" checked={value.opt_in} disabled={!canOptIn && !value.opt_in}
            onChange={e => setValue(v => ({ ...v, opt_in: e.target.checked }))} className="mt-0.5 h-5 w-5 accent-[#1FA7A6]" />
          <span>Consento di mostrare la mia attività nel Marketplace Slotta.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-bold">Categoria
          <select value={value.category ?? ''} required={value.opt_in}
            onChange={e => setValue(v => ({ ...v, category: (e.target.value || null) as MarketplaceCategory | null }))}
            className="h-11 rounded-xl border border-slate-300 bg-white px-3 font-normal outline-none focus:border-[#1FA7A6] focus:ring-2 focus:ring-[#1FA7A6]/15">
            <option value="">Seleziona una categoria</option><option value="hairdresser">Parrucchiere</option><option value="barber">Barber shop</option><option value="beauty">Centro estetico</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-bold">Descrizione <span className="font-normal text-slate-500">(facoltativa)</span>
          <textarea value={value.description ?? ''} maxLength={500} rows={3}
            onChange={e => setValue(v => ({ ...v, description: e.target.value }))}
            className="rounded-xl border border-slate-300 px-3 py-2 font-normal outline-none focus:border-[#1FA7A6] focus:ring-2 focus:ring-[#1FA7A6]/15"
            placeholder="Presenta brevemente la tua attività" />
          <span className="text-right text-xs font-normal text-slate-500">{(value.description ?? '').length}/500</span>
        </label>
        {!canOptIn && reason ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{reason}</p> : null}
        {message ? <p role="status" className="text-sm font-semibold text-emerald-700">{message}</p> : null}
        {error ? <p role="alert" className="text-sm font-semibold text-red-700">{error}</p> : null}
        <button type="submit" disabled={saving || (value.opt_in && (!canOptIn || !value.category))}
          className="min-h-12 rounded-2xl bg-[#FFC145] px-5 py-3 text-sm font-black text-[#0F1D2D] shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? 'Salvataggio…' : 'Salva preferenze'}
        </button>
      </>}
    </form>
  </section>
}
