import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import { cget, cset, cclear } from './cache.js'
import Login from './Login.jsx'
import Icon from './Icon.jsx'
import Ideas from './Ideas.jsx'
import Supplements from './Supplements.jsx'
import Board from './Board.jsx'
import Ability from './Ability.jsx'
import Topics from './Topics.jsx'
import Habits from './Habits.jsx'
import { VersionBadge, UpdatePrompt } from './Version.jsx'

// 之後每個模組加落呢個表，手機底部分頁 / 闊畫面側邊欄會自動出現。
const MODULES = [
  { key: 'ideas', label: '想法', icon: 'bulb' },
  { key: 'supp', label: '保健品', icon: 'pill', more: true, sub: '每日服用清單', color: '#3f7fbf' },
  { key: 'board', label: '看板', icon: 'calendar-time' },
  { key: 'ability', label: '鍛煉', icon: 'barbell' },
  { key: 'habits', label: '習慣', icon: 'heart', more: true, sub: '對身心有益的小事', color: '#c97a8f' },
  { key: 'topics', label: '主題', icon: 'wave' },
]

export default function App() {
  const [session, setSession] = useState(undefined)
  const [menu, setMenu] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [tab, setTab] = useState(() => {
    const t = cget('tab')
    return MODULES.some((m) => m.key === t) ? t : 'ideas'
  })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const isMoreSub = MODULES.some((m) => m.more && m.key === tab)
  const go = (k) => { setMoreOpen(false); setTab(k); cset('tab', k); window.scrollTo(0, 0) }
  const logout = async () => { cclear(); setMenu(false); await supabase.auth.signOut() }

  if (session === undefined) return <div className="center muted">載入中…</div>
  if (!session) return <><Login /><div className="toprow fixed"><VersionBadge /></div><UpdatePrompt /></>

  return (
    <div className="shell">
      <UpdatePrompt />
      <nav className="nav">
        <div className="brand">照行</div>
        {MODULES.map((m) => (
          <button key={m.key} className={'navbtn' + (m.more ? ' mo' : '') + (tab === m.key ? ' on' : '')} onClick={() => go(m.key)}>
            <Icon n={m.icon} />
            <span>{m.label}</span>
          </button>
        ))}
        <button className={'navbtn moreb' + (isMoreSub || moreOpen ? ' on' : '')} onClick={() => setMoreOpen(true)}>
          <Icon n="layout-grid" />
          <span>更多</span>
        </button>
        <button className="navbtn out" onClick={() => setMenu(true)}>
          <Icon n="user" />
          <span>帳戶</span>
        </button>
      </nav>
      <main className={"main" + (tab === "board" ? " wide" : "")}>
        <div className="toprow">
          <VersionBadge />
          <button className="acct" onClick={() => setMenu(true)} aria-label="帳戶"><Icon n="user" /></button>
        </div>
        {tab === 'ideas' && <Ideas />}
        {tab === 'supp' && <Supplements />}
        {tab === 'board' && <Board />}
        {tab === 'ability' && <Ability />}
        {tab === 'habits' && <Habits />}
        {tab === 'topics' && <Topics />}
      </main>

      {moreOpen && (
        <div className="backdrop moresheet" onMouseDown={(e) => e.target === e.currentTarget && setMoreOpen(false)}>
          <div className="msheet">
            <div className="msheet-h"><h2>更多模組</h2><button className="ghost" onClick={() => setMoreOpen(false)}>關閉</button></div>
            <div className="mgrid">
              {MODULES.filter((m) => m.more).map((m) => (
                <button key={m.key} className="mcard" onClick={() => go(m.key)}>
                  <span className="mico" style={{ color: m.color }}><Icon n={m.icon} /></span>
                  <b>{m.label}</b>
                  <span>{m.sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {menu && (
        <div className="backdrop upd" onMouseDown={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="updbox">
            <div className="updico"><Icon n="user" /></div>
            <h2>帳戶</h2>
            <div className="email">{session.user.email}</div>
            <button className="danger" onClick={logout}>登出</button>
            <button className="ghost" onClick={() => setMenu(false)}>取消</button>
          </div>
        </div>
      )}
    </div>
  )
}
