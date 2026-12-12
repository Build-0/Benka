import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.js'
import { cget, cset } from './cache.js'
import Icon from './Icon.jsx'
import Hero from './Hero.jsx'

const p2 = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
const todayStr = () => ymd(new Date())
const dayDiff = (a, b) => Math.round((new Date(a + 'T00:00') - new Date(b + 'T00:00')) / 86400000)
const WD = ['日', '一', '二', '三', '四', '五', '六']
const dayLabel = (s) => {
  const d = dayDiff(todayStr(), s)
  const dt = new Date(s + 'T00:00')
  const base = `${dt.getMonth() + 1}/${dt.getDate()}(${WD[dt.getDay()]})`
  return d === 0 ? '今天 ' + base : d === 1 ? '昨天 ' + base : base
}

// 由紀錄算連續日數、距離上次幾日
function stat(logs) {
  const days = new Set(logs.map((l) => l.log_date))
  const t = todayStr()
  let week = 0
  for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); if (days.has(ymd(d))) week++ }
  const last = [...days].sort().pop()
  return { week, since: last ? dayDiff(t, last) : null }
}

export default function Topics() {
  const [topics, setTopics] = useState(() => cget('topics'))
  const [pr, setPr] = useState(() => cget('topic-pr') || [])
  const [logs, setLogs] = useState(() => cget('topic-logs') || [])
  const [err, setErr] = useState('')
  const [openId, setOpenId] = useState(() => cget('topic-open') || null)
  const [editing, setEditing] = useState(null)
  const [view, setView] = useState(() => cget('topic-view') || 'list')
  const pickView = (v) => { setView(v); cset('topic-view', v) }

  const load = async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('topics').select('*').order('created_at'),
      supabase.from('topic_practices').select('*').order('sort_order').order('created_at'),
      supabase.from('topic_logs').select('*').order('created_at', { ascending: false }).limit(1000),
    ])
    const e = a.error || b.error || c.error
    if (e) { setErr(e.message); setTopics((t) => t || []); return }
    setErr(''); setTopics(a.data); setPr(b.data); setLogs(c.data)
    cset('topics', a.data); cset('topic-pr', b.data); cset('topic-logs', c.data)
  }
  useEffect(() => { load() }, [])
  const open = (id) => { setOpenId(id); cset('topic-open', id); window.scrollTo(0, 0) }

  const cur = (topics || []).find((t) => t.id === openId)
  if (cur) {
    return (
      <Detail
        topic={cur}
        practices={pr.filter((x) => x.topic_id === cur.id)}
        logs={logs.filter((x) => x.topic_id === cur.id)}
        reload={load}
        back={() => open(null)}
        edit={() => setEditing(cur)}
        editing={editing}
        closeEdit={() => setEditing(null)}
        saved={() => { setEditing(null); load() }}
        deleted={() => { setEditing(null); open(null); load() }}
      />
    )
  }

  const t0 = todayStr()
  return (
    <>
      <Hero
        title="主題"
        icon="wave"
        sub={topics ? '圍繞一個主題,持續練習和記錄' : '載入中…'}
        action={<button className="primary add" onClick={() => setEditing({})}><Icon n="plus" />新增</button>}
      />
      {err && <div className="card errbox">讀取失敗:{err}</div>}
      {topics && topics.length === 0 && !err && <div className="empty muted">還沒有主題,按右下角「＋」建立第一個。</div>}
      {topics && topics.length > 0 && (
        <div className="tools tp-tools">
          <span className="muted">{topics.length} 個主題</span>
          <div className="tog" role="group" aria-label="檢視方式">
            <button className={view === 'sq' ? 'on' : ''} onClick={() => pickView('sq')} aria-label="方格"><Icon n="layout-grid" /></button>
            <button className={view === 'list' ? 'on' : ''} onClick={() => pickView('list')} aria-label="長條"><Icon n="list" /></button>
          </div>
        </div>
      )}
      <div className={'tp-list' + (view === 'sq' ? ' sq' : '')}>
        {(topics || []).map((t) => {
          const ps = pr.filter((x) => x.topic_id === t.id && x.kind !== 'trap')
          const ls = logs.filter((x) => x.topic_id === t.id)
          const done = ps.filter((x) => ls.some((l) => l.kind === 'check' && l.practice_id === x.id && l.log_date === t0)).length
          const s = stat(ls)
          const nudge = t.remind_days > 0 && (s.since === null || s.since >= t.remind_days)
          return (
            <article key={t.id} className="tp-card" onClick={() => open(t.id)}>
              <h3>{t.title}</h3>
              {t.motto && <p>{t.motto}</p>}
              <div className="tp-meta">
                {ps.length > 0 && <span className={done === ps.length ? 'ok' : ''}>今日 {done}/{ps.length}</span>}
                <span>{s.since === null ? '' : s.since === 0 ? '今天有記錄' : `距上次 ${s.since} 天`}</span>
                {nudge && <span className="warn">{s.since === null ? '還沒有記錄' : `已 ${s.since} 天沒記錄`}</span>}
              </div>
            </article>
          )
        })}
      </div>
      <button className="fab" onClick={() => setEditing({})} aria-label="新增主題"><Icon n="plus" /></button>
      {editing && <TopicEditor topic={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} onDeleted={() => { setEditing(null); load() }} />}
    </>
  )
}

function Detail({ topic, practices, logs, reload, back, edit, editing, closeEdit, saved, deleted }) {
  const t0 = todayStr()
  const [note, setNote] = useState('')
  const [editId, setEditId] = useState(null)
  const [openNote, setOpenNote] = useState(null)
  const [openLog, setOpenLog] = useState(null)
  const entriesOf = (pid) => logs.filter((l) => l.kind === 'note' && l.practice_id === pid)
  const [manage, setManage] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const pn = Object.fromEntries(practices.map((x) => [x.id, x.title]))
  const s = stat(logs)
  const nudge = topic.remind_days > 0 && (s.since === null || s.since >= topic.remind_days)
  const checked = (pid) => logs.find((l) => l.kind === 'check' && l.practice_id === pid && l.log_date === t0)
  const doItems = practices.filter((x) => x.kind !== 'trap')
  const traps = practices.filter((x) => x.kind === 'trap')
  const done = doItems.filter((x) => checked(x.id)).length

  const run = async (fn) => {
    setBusy(true); setErr('')
    const { error } = await fn()
    setBusy(false)
    if (error) setErr(error.message); else reload()
  }
  const toggle = (p) => {
    const c = checked(p.id)
    return run(() => c
      ? supabase.from('topic_logs').delete().eq('id', c.id)
      : supabase.from('topic_logs').insert({ topic_id: topic.id, kind: 'check', practice_id: p.id, log_date: t0 }))
  }
  const addNote = async () => {
    if (!note.trim()) return
    await run(() => supabase.from('topic_logs').insert({ topic_id: topic.id, kind: 'note', body: note.trim(), log_date: t0 }))
    setNote('')
  }
  const delPractice = (p) => window.confirm(`刪除練習「${p.title}」?相關打卡紀錄也會一併刪除。`) && run(() => supabase.from('topic_practices').delete().eq('id', p.id))
  const delNote = (l) => window.confirm('刪除這則記錄?') && run(() => supabase.from('topic_logs').delete().eq('id', l.id))

  // 時間線:按日分組
  const groups = []
  logs.forEach((l) => {
    let g = groups.find((x) => x.d === l.log_date)
    if (!g) { g = { d: l.log_date, items: [] }; groups.push(g) }
    g.items.push(l)
  })
  groups.sort((a, b) => (a.d < b.d ? 1 : -1))

  return (
    <>
      <button className="tp-back" onClick={back}>‹ 全部主題</button>
      <header className="tp-head">
        <div className="tp-title">
          <h1>{topic.title}</h1>
          <button className="ghost" onClick={edit}>編輯</button>
        </div>
        {topic.motto && <div className="tp-motto">{topic.motto}</div>}
        <div className="tp-meta lt">
          <span>近 7 天記錄 {s.week} 天</span>
          {s.since !== null && <span>{s.since === 0 ? '今天有記錄' : `距上次 ${s.since} 天`}</span>}
        </div>
      </header>

      {nudge && (
        <div className="tp-nudge">
          {s.since === null ? '還沒有任何記錄,今天就從一個小練習或一句感想開始。' : `已經 ${s.since} 天沒有記錄,今天做一個小練習或寫一句?`}
          {(() => { const last = logs.find((l) => l.kind === 'note'); return last ? <div className="q">上次你寫過:「{last.body.length > 50 ? last.body.slice(0, 50) + '…' : last.body}」</div> : null })()}
        </div>
      )}
      {err && <div className="card errbox">{err}</div>}

      <section className="tp-sec">
        <div className="tp-sh">
          <h2>需要做 <span className="muted">{doItems.length ? `今日 ${done}/${doItems.length}` : ''}</span></h2>
          {practices.length > 0 && <button className="tp-link" onClick={() => { setManage(!manage); setEditId(null) }}>{manage ? '完成' : '管理'}</button>}
        </div>
        {doItems.length === 0 && <div className="muted tp-empty">加入固定要做的小練習。</div>}
        {doItems.map((p) => {
          const on = !!checked(p.id)
          if (editId === p.id) return <ItemEdit key={p.id} item={p} onDone={() => { setEditId(null); reload() }} />
          return (
            <div key={p.id}>
              <div className={'tp-pr' + (on ? ' on' : '')} onClick={() => !manage && !busy && toggle(p)}>
                <button className="tp-box" disabled={busy} onClick={(e) => { e.stopPropagation(); toggle(p) }} aria-label={on ? '取消打卡' : '打卡'}>{on ? '✓' : ''}</button>
                <span className="tp-pt">{p.title}</span>
                {p.note && !manage && <button className="tp-info" onClick={(e) => { e.stopPropagation(); setOpenNote(openNote === p.id ? null : p.id) }} aria-label="說明">{openNote === p.id ? '▴' : '▾'}</button>}
                {!manage && <PlusBtn n={entriesOf(p.id).length} on={openLog === p.id} click={(e) => { e.stopPropagation(); setOpenLog(openLog === p.id ? null : p.id) }} />}
                {manage && <button className="tp-link" onClick={(e) => { e.stopPropagation(); setEditId(p.id) }}>編輯</button>}
                {manage && <button className="tp-x" onClick={(e) => { e.stopPropagation(); delPractice(p) }} aria-label="刪除">×</button>}
              </div>
              {openNote === p.id && p.note && <div className="tp-note">{p.note}</div>}
              {openLog === p.id && !manage && <ItemLog topicId={topic.id} item={p} entries={entriesOf(p.id)} reload={reload} del={delNote} />}
            </div>
          )
        })}
        <AddItem topicId={topic.id} kind="do" order={practices.length} ph="加一個要做的事" onAdded={reload} />
      </section>

      <section className="tp-sec trap">
        <div className="tp-sh"><h2>陷阱 <span className="muted">{traps.length ? `${traps.length} 個` : ''}</span></h2></div>
        {traps.length === 0 && <div className="muted tp-empty">記下容易令你失去步調、需要避開的事。</div>}
        {traps.map((p) => editId === p.id
          ? <ItemEdit key={p.id} item={p} onDone={() => { setEditId(null); reload() }} />
          : (
            <div key={p.id} className="tp-trap">
              <div className="tp-trap-h">
                <span className="tp-pt">{p.title}</span>
                {!manage && <PlusBtn n={entriesOf(p.id).length} on={openLog === p.id} click={() => setOpenLog(openLog === p.id ? null : p.id)} />}
                {manage && <button className="tp-link" onClick={() => setEditId(p.id)}>編輯</button>}
                {manage && <button className="tp-x" onClick={() => delPractice(p)} aria-label="刪除">×</button>}
              </div>
              {p.note && <div className="tp-note">{p.note}</div>}
              {openLog === p.id && !manage && <ItemLog topicId={topic.id} item={p} entries={entriesOf(p.id)} reload={reload} del={delNote} />}
            </div>
          ))}
        <AddItem topicId={topic.id} kind="trap" order={practices.length} ph="加一個陷阱" onAdded={reload} />
      </section>

      <section className="tp-sec">
        <div className="tp-sh"><h2>所思所想</h2></div>
        <textarea rows={3} placeholder="寫一句現在的感受或想法…" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="primary tp-save" onClick={addNote} disabled={busy || !note.trim()}>記下來</button>
      </section>

      <section className="tp-sec">
        <div className="tp-sh"><h2>時間線</h2></div>
        {groups.length === 0 && <div className="muted tp-empty">打卡和記錄會出現在這裡。</div>}
        {groups.map((g) => (
          <div key={g.d} className="tp-day">
            <div className="tp-dl">{dayLabel(g.d)}</div>
            {g.items.map((l) => l.kind === 'check'
              ? <div key={l.id} className="tp-ev chk">✓ {pn[l.practice_id] || '練習'}</div>
              : <div key={l.id} className="tp-ev note" onClick={() => delNote(l)}>{l.practice_id && pn[l.practice_id] && <b className="tp-tag">{pn[l.practice_id]}</b>}{l.body}</div>)}
          </div>
        ))}
        {groups.length > 0 && <div className="muted tp-hint">點一則感想可刪除</div>}
      </section>

      {editing && <TopicEditor topic={editing} onClose={closeEdit} onSaved={saved} onDeleted={deleted} />}
    </>
  )
}

function PlusBtn({ n, on, click }) {
  return <button className={'tp-plus' + (on ? ' on' : '') + (n ? ' has' : '')} onClick={click} aria-label="加記錄">{n ? '+' + n : '＋'}</button>
}

function ItemLog({ topicId, item, entries, reload, del }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const add = async () => {
    if (!text.trim()) return
    setBusy(true); setErr('')
    const { error } = await supabase.from('topic_logs').insert({ topic_id: topicId, practice_id: item.id, kind: 'note', body: text.trim(), log_date: todayStr() })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setText(''); reload()
  }
  return (
    <div className="tp-ilog">
      {entries.map((l, i) => (
        <div key={l.id} className="tp-ie" onClick={() => del(l)}>
          <span className="tp-in">+{entries.length - i}</span>
          <span className="tp-id">{dayLabel(l.log_date)}</span>
          <div className="tp-it">{l.body}</div>
        </div>
      ))}
      <div className="tp-add">
        <input placeholder="加一則(例如:今天又遇到…)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="ghost" onClick={add} disabled={busy || !text.trim()}>加入</button>
      </div>
      {err && <div className="err">{err}</div>}
      {entries.length > 0 && <div className="muted tp-hint">點一則可刪除</div>}
    </div>
  )
}

function AddItem({ topicId, kind, order, ph, onAdded }) {
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const add = async () => {
    if (!title.trim()) return
    setBusy(true); setErr('')
    const { error } = await supabase.from('topic_practices').insert({ topic_id: topicId, kind, title: title.trim(), note: note.trim() || null, sort_order: order })
    setBusy(false)
    if (error) { setErr(error.message); return }
    setTitle(''); setNote(''); onAdded()
  }
  return (
    <div className="tp-addbox">
      <div className="tp-add">
        <input placeholder={ph} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="ghost" onClick={add} disabled={busy || !title.trim()}>加入</button>
      </div>
      {title.trim() && <textarea rows={2} placeholder={kind === 'trap' ? '點算?(選填,例如:停一停,問自己想先做邊樣)' : '說明或原因(選填)'} value={note} onChange={(e) => setNote(e.target.value)} />}
      {err && <div className="err">{err}</div>}
    </div>
  )
}

function ItemEdit({ item, onDone }) {
  const [title, setTitle] = useState(item.title)
  const [note, setNote] = useState(item.note || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (!title.trim()) return
    setBusy(true); setErr('')
    const { error } = await supabase.from('topic_practices').update({ title: title.trim(), note: note.trim() || null }).eq('id', item.id)
    setBusy(false)
    if (error) setErr(error.message); else onDone()
  }
  return (
    <div className="tp-addbox edit">
      <input value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea rows={6} value={note} onChange={(e) => setNote(e.target.value)} placeholder="說明(選填)" />
      {err && <div className="err">{err}</div>}
      <div className="tp-eb"><button className="ghost" onClick={onDone}>取消</button><button className="primary" onClick={save} disabled={busy || !title.trim()}>儲存</button></div>
    </div>
  )
}

function TopicEditor({ topic, onClose, onSaved, onDeleted }) {
  const isNew = !topic.id
  const [title, setTitle] = useState(topic.title || '')
  const [motto, setMotto] = useState(topic.motto || '')
  const [days, setDays] = useState(topic.remind_days ?? 0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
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
    if (!title.trim()) { setErr('請輸入主題名稱'); return }
    setBusy(true); setErr('')
    const body = { title: title.trim(), motto: motto.trim() || null, remind_days: Number(days) || 0 }
    const { error } = isNew ? await supabase.from('topics').insert(body) : await supabase.from('topics').update(body).eq('id', topic.id)
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }
  const del = async () => {
    if (!window.confirm('刪除這個主題?所有練習和記錄會一併刪除,無法復原。')) return
    setBusy(true)
    const { error } = await supabase.from('topics').delete().eq('id', topic.id)
    setBusy(false)
    if (error) setErr(error.message); else onDeleted()
  }
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet" onSubmit={save}>
        <div className="sheet-head">
          <h2>{isNew ? '新增主題' : '編輯主題'}</h2>
          <button type="button" className="x" onClick={onClose} aria-label="關閉"><Icon n="x" /></button>
        </div>
        <div className="sheet-body">
          <input placeholder="主題(例如:節奏)" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={isNew} />
          <textarea placeholder="一句核心的話(每次打開都會看到,例如:慢慢來,不用趕)" rows={3} value={motto} onChange={(e) => setMotto(e.target.value)} />
          <label className="tp-rd">提醒
            <select value={days} onChange={(e) => setDays(e.target.value)}>
              <option value={0}>不提醒(想做才做)</option>
              {[3, 5, 7, 14].map((n) => <option key={n} value={n}>超過 {n} 天沒有記錄時提醒</option>)}
            </select>
          </label>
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
