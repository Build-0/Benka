import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { cget, cset } from './cache.js'
import Icon from './Icon.jsx'
import Hero from './Hero.jsx'

const KINDS = [
  { key: 'body', label: '身體', color: '#2f9e9a', icon: 'barbell' },
  { key: 'mind', label: '心靈', color: '#6a58a8', icon: 'heart' },
]
const kindOf = (k) => KINDS.find((x) => x.key === k) || KINDS[0]

export default function Habits() {
  const [rows, setRows] = useState(() => cget('habits'))
  const [err, setErr] = useState('')
  const [kind, setKind] = useState('all')
  const [editing, setEditing] = useState(null)

  const load = async () => {
    const { data, error } = await supabase.from('habits').select('*').order('created_at', { ascending: false })
    if (error) { setErr(error.message); setRows((r) => r || []) } else { setErr(''); setRows(data); cset('habits', data) }
  }
  useEffect(() => { load() }, [])

  const all = rows || []
  const shown = all.filter((r) => kind === 'all' || r.kind === kind)

  return (
    <>
      <Hero
        title="小習慣"
        icon="heart"
        sub={rows ? '對身心有好處的小事' : '載入中…'}
        stats={rows ? [
          { n: all.length, label: '習慣' },
          ...KINDS.map((k) => ({ n: all.filter((r) => r.kind === k.key).length, label: k.label })),
        ] : []}
        action={<button className="primary add" onClick={() => setEditing({})}><Icon n="plus" />新增</button>}
      />
      {err && <div className="card errbox">讀取失敗:{err}</div>}

      <div className="stickyf">
        <div className="chips">
          <button className={'chip' + (kind === 'all' ? ' on' : '')} onClick={() => setKind('all')}>全部</button>
          {KINDS.map((k) => (
            <button key={k.key} className={'chip' + (kind === k.key ? ' on' : '')} onClick={() => setKind(k.key)}>{k.label}</button>
          ))}
        </div>
      </div>

      {rows && shown.length === 0 && !err && (
        <div className="empty muted">{all.length === 0 ? '還沒有習慣,按右下角「＋」記下第一個。' : '這一類還沒有習慣。'}</div>
      )}

      <div className="grid">
        {shown.map((r) => {
          const k = kindOf(r.kind)
          return (
            <article key={r.id} className="idea" style={{ '--c': k.color }} onClick={() => setEditing(r)}>
              <div className="stripe" />
              <div className="ib">
                <h3>{r.title}</h3>
                {r.why && <p>{r.why}</p>}
                <div className="ft">
                  <span className="tg">{k.label}{r.when_text ? ' · ' + r.when_text : ''}</span>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      <button className="fab" onClick={() => setEditing({})} aria-label="新增習慣"><Icon n="plus" /></button>
      {editing && <Editor item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </>
  )
}

function Editor({ item, onClose, onSaved }) {
  const isNew = !item.id
  const [title, setTitle] = useState(item.title || '')
  const [why, setWhy] = useState(item.why || '')
  const [kind, setKind] = useState(item.kind || 'body')
  const [when, setWhen] = useState(item.when_text || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [mode, setMode] = useState(isNew ? 'edit' : 'read')

  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const close = () => closeRef.current()
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    window.history.pushState({ e: 1 }, '')
    window.addEventListener('popstate', close)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', close)
      document.body.style.overflow = ''
      if (window.history.state && window.history.state.e) window.history.back()
    }
  }, [])

  const save = async (e) => {
    e.preventDefault()
    if (!title.trim()) { setErr('請輸入習慣'); return }
    setBusy(true); setErr('')
    const body = { title: title.trim(), why: why.trim() || null, kind, when_text: when.trim() || null }
    const { error } = isNew
      ? await supabase.from('habits').insert(body)
      : await supabase.from('habits').update({ ...body, updated_at: new Date().toISOString() }).eq('id', item.id)
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  const del = async () => {
    if (!window.confirm('確定刪除這個習慣?')) return
    setBusy(true)
    const { error } = await supabase.from('habits').delete().eq('id', item.id)
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  if (mode === 'read') {
    const k = kindOf(item.kind)
    return (
      <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="sheet reader" style={{ '--c': k.color }}>
          <div className="sheet-head">
            <span className="rmeta">{k.label}{item.when_text ? ' · ' + item.when_text : ''}</span>
            <button type="button" className="x" onClick={onClose} aria-label="關閉"><Icon n="x" /></button>
          </div>
          <div className="sheet-body">
            <h2 className="rtitle">{item.title}</h2>
            {item.why ? <div className="rcontent">{item.why}</div> : <div className="muted">(沒有內容)</div>}
          </div>
          <div className="actions">
            <span className="sp" />
            <button type="button" className="ghost" onClick={onClose}>關閉</button>
            <button type="button" className="primary" onClick={() => setMode('edit')}>編輯</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet" onSubmit={save}>
        <div className="sheet-head">
          <h2>{isNew ? '新增習慣' : '編輯習慣'}</h2>
          <button type="button" className="x" onClick={onClose} aria-label="關閉"><Icon n="x" /></button>
        </div>
        <div className="sheet-body">
          <input placeholder="習慣(例如:早上不喝咖啡)" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={isNew} />
          <div className="chips">
            {KINDS.map((k) => (
              <button key={k.key} type="button" className={'chip' + (kind === k.key ? ' on' : '')} onClick={() => setKind(k.key)}>{k.label}</button>
            ))}
          </div>
          <input placeholder="什麼時候(選填,例如:上班日早上)" value={when} onChange={(e) => setWhen(e.target.value)} />
          <textarea placeholder="好處或原因(選填)" rows={10} value={why} onChange={(e) => setWhy(e.target.value)} />
          {err && <div className="err">{err}</div>}
        </div>
        <div className="actions">
          {!isNew && <button type="button" className="danger" onClick={del} disabled={busy}>刪除</button>}
          <span className="sp" />
          <button type="button" className="ghost" onClick={onClose}>取消</button>
          <button className="primary" disabled={busy}>{busy ? '儲存中…' : '儲存'}</button>
        </div>
      </form>
    </div>
  )
}
