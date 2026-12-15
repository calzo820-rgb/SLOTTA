'use client'

import { useEffect, useState } from 'react'

type Option = { code_istat: string; name: string; province_code: string | null; province_name: string }

export default function MarketplaceMunicipalityField({ value }: { value: string }) {
  const [query, setQuery] = useState(value)
  const [options, setOptions] = useState<Option[]>([])
  useEffect(() => {
    const search = query.trim()
    if (search.length < 2 || search === value) { setOptions([]); return }
    let cancelled = false
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/public/municipalities?q=${encodeURIComponent(search)}`, { cache: 'no-store' })
        const payload = await response.json().catch(() => null)
        if (!cancelled && response.ok) setOptions((payload?.municipalities || []) as Option[])
      } catch { if (!cancelled) setOptions([]) }
    }, 200)
    return () => { cancelled = true; window.clearTimeout(timeout) }
  }, [query, value])

  return <div className="relative grid gap-1.5 text-sm font-semibold">
    <label htmlFor="marketplace-city">Comune</label>
    <input id="marketplace-city" name="city" value={query} maxLength={80} placeholder="Es. Torino"
      autoComplete="address-level2" role="combobox" aria-autocomplete="list"
      aria-expanded={options.length > 0} aria-controls="marketplace-municipality-options"
      onChange={event => setQuery(event.target.value)}
      className="h-11 rounded-xl border border-slate-300 px-3 font-normal outline-none focus:border-[#1FA7A6] focus:ring-2 focus:ring-[#1FA7A6]/15" />
    {options.length ? <ul id="marketplace-municipality-options" role="listbox" className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
      {options.map(option => <li key={option.code_istat} role="option" aria-selected={query === option.name}>
        <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { setQuery(option.name); setOptions([]) }}
          className="w-full rounded-lg px-3 py-2 text-left hover:bg-teal-50">
          <span className="font-bold">{option.name}</span><span className="ml-2 font-normal text-slate-500">{option.province_code ? `${option.province_code} · ` : ''}{option.province_name}</span>
        </button>
      </li>)}
    </ul> : null}
  </div>
}
