import { useId, useState, type KeyboardEvent } from 'react'

export interface GeographyOption {
  value: string
  label: string
  detail?: string
}

export function GeographySearch<T extends GeographyOption>({ label, suggestionsLabel, groups, selectedLabel, descriptionId, selectExact, onSelect }: {
  label: string
  suggestionsLabel: string
  groups: { label?: string; options: T[] }[]
  selectedLabel?: string
  descriptionId?: string
  selectExact?: boolean
  onSelect: (option: T) => void
}) {
  const id = useId()
  const [edit, setEdit] = useState<{ selected?: string; query: string }>()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<string>()
  const value = edit && edit.selected === selectedLabel ? edit.query : selectedLabel ?? ''
  const query = value === selectedLabel ? '' : value.trim().toLocaleLowerCase('en-US')
  const matches = open ? groups.map(group => ({
    ...group,
    options: group.options.filter(option => option.label.toLocaleLowerCase('en-US').includes(query)).slice(0, 7),
  })).filter(group => group.options.length) : []
  const options = matches.flatMap(group => group.options)
  const activeIndex = options.findIndex(option => option.value === active)
  const optionId = (option: T) => `${id}-${option.value}`
  const close = () => { setOpen(false); setActive(undefined) }
  const choose = (option: T) => {
    setEdit(undefined)
    close()
    onSelect(option)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else if (event.key === 'Enter' && open && options.length) {
      event.preventDefault()
      choose(options[Math.max(0, activeIndex)])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { setOpen(true); return }
      const nextIndex = event.key === 'ArrowDown' ? Math.min(options.length - 1, activeIndex + 1)
        : activeIndex === -1 ? options.length - 1 : Math.max(0, activeIndex - 1)
      const next = options[nextIndex]
      if (!next) return
      setActive(next.value)
      document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' })
    }
  }
  return <div className="geography-search" data-open={open}>
    <label className="sr-only" htmlFor={id}>{label}</label>
    <input className="site-control" id={id} type="search" role="combobox" placeholder={label} autoComplete="off"
      aria-describedby={descriptionId} aria-autocomplete="list" aria-expanded={open}
      aria-controls={open ? `${id}-results` : undefined}
      aria-activedescendant={activeIndex >= 0 ? optionId(options[activeIndex]) : undefined}
      value={value} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close} onKeyDown={onKeyDown}
      onChange={event => {
        const next = event.target.value
        const exact = selectExact && groups.flatMap(group => group.options).find(option =>
          option.label.toLocaleLowerCase('en-US') === next.toLocaleLowerCase('en-US'))
        if (exact) { choose(exact); return }
        setEdit({ selected: selectedLabel, query: next })
        setActive(undefined)
        setOpen(true)
      }} />
    {open && <div className="geography-results" tabIndex={-1}>
      <div id={`${id}-results`} role="listbox" aria-label={suggestionsLabel}>
        {matches.map(group => <div key={group.label ?? ''} role={group.label ? 'group' : 'presentation'} aria-label={group.label}>
          {group.label && <div className="suggestion-group" aria-hidden="true">{group.label}</div>}
          {group.options.map(option => <div key={option.value} id={optionId(option)} role="option"
            aria-selected={option.value === active} onMouseDown={event => event.preventDefault()}
            onClick={() => choose(option)}>
            <span>{option.label}</span>{option.detail && <small>{option.detail}</small>}
          </div>)}
        </div>)}
      </div>
      {!options.length && <p role="status">No matches.</p>}
    </div>}
  </div>
}
