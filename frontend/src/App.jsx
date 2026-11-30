/* eslint-disable react-hooks/set-state-in-effect */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { AlertTriangle, BriefcaseBusiness, Check, ChevronRight, Clock3, History, Home, LoaderCircle, LogOut, Mic, MicOff, PenLine, Phone, RefreshCw, Sparkles, UserRound, Users, Volume2, Wallet, X } from 'lucide-react'

const api = axios.create({ baseURL: '/api' })
api.interceptors.request.use(config => { const token = localStorage.getItem('shramavoice_token'); if (token) config.headers.Authorization = `Bearer ${token}`; return config })
const tr = { en: { home: 'Home', history: 'History', employers: 'Employers', profile: 'Profile', greeting: 'Good day', total: 'Total agreed wages', received: 'Received', pending: 'Pending wages', days: 'Working days', hours: 'Total hours', recent: 'Recent work', add: 'Add work', login: 'Log in', register: 'Create account', listening: 'Listening…' }, hi: { home: 'होम', history: 'इतिहास', employers: 'नियोक्ता', profile: 'प्रोफ़ाइल', greeting: 'नमस्ते', total: 'कुल तय मज़दूरी', received: 'मिला', pending: 'बाकी मज़दूरी', days: 'काम के दिन', hours: 'कुल घंटे', recent: 'हाल का काम', add: 'काम जोड़ें', login: 'लॉग इन', register: 'खाता बनाएं', listening: 'सुन रहा है…' }, kn: { home: 'ಮುಖಪುಟ', history: 'ಇತಿಹಾಸ', employers: 'ಮಾಲೀಕರು', profile: 'ಪ್ರೊಫೈಲ್', greeting: 'ನಮಸ್ಕಾರ', total: 'ಒಟ್ಟು ಒಪ್ಪಿದ ಕೂಲಿ', received: 'ಪಡೆದದ್ದು', pending: 'ಬಾಕಿ ಕೂಲಿ', days: 'ಕೆಲಸದ ದಿನಗಳು', hours: 'ಒಟ್ಟು ಗಂಟೆಗಳು', recent: 'ಇತ್ತೀಚಿನ ಕೆಲಸ', add: 'ಕೆಲಸ ಸೇರಿಸಿ', login: 'ಲಾಗಿನ್', register: 'ಖಾತೆ ತೆರೆಯಿರಿ', listening: 'ಕೇಳುತ್ತಿದೆ…' } }
const AuthContext = createContext(null)
const useAuth = () => useContext(AuthContext)
const money = n => `₹${(Number(n || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const today = () => { const date = new Date(); return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-') }
const isCalendarDate = value => { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const [year, month, day] = value.split('-').map(Number); const date = new Date(year, month - 1, day); return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day }
const toPaise = value => { const rupees = Number(value); if (!Number.isFinite(rupees) || rupees < 0) throw new Error('Enter a valid non-negative amount.'); const paise = Math.round(rupees * 100); if (!Number.isSafeInteger(paise)) throw new Error('Amount is too large.'); return paise }
const message = e => e?.response?.data?.message || e?.message || 'Something went wrong. Please try again.'
const stopTracks = stream => stream?.getTracks().forEach(track => track.stop())
const generateIdempotencyKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`
const MAX_RECORDING_MS = 30_000

function formatDuration(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function audioFileType(mimeType) {
  const type = mimeType.split(';')[0].trim().toLowerCase()
  const supported = {
    'audio/webm': { extension: 'webm', label: 'WebM / Opus' },
    'audio/mp4': { extension: 'mp4', label: 'MP4 / AAC' },
    'audio/ogg': { extension: 'ogg', label: 'Ogg / Opus' },
    'audio/wav': { extension: 'wav', label: 'WAV' },
  }
  return supported[type] ? { mimeType: type, ...supported[type] } : null
}

function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('shramavoice_token')
    if (!token) {
      setLoading(false)
      return
    }

    api.get('/auth/me')
      .then(response => setUser(response.data.user))
      .catch(error => {
        if (error.response?.status === 401) {
          localStorage.removeItem('shramavoice_token')
        } else {
          setAuthError(`Could not restore your session: ${message(error)}`)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  const auth = async (path, values) => {
    setAuthError('')
    const response = await api.post(path, values)
    localStorage.setItem('shramavoice_token', response.data.token)
    setUser(response.data.user)
  }

  const logout = () => {
    localStorage.removeItem('shramavoice_token')
    setUser(null)
    setAuthError('')
  }

  return <AuthContext.Provider value={{ user, loading, authError, login: values => auth('/auth/login', values), register: values => auth('/auth/register', values), logout }}>{children}</AuthContext.Provider>
}
function Loading() { return <div className="min-h-screen grid place-items-center bg-[#f8f5ec] text-[#176044]"><LoaderCircle className="animate-spin" /></div> }
function Protected({ children }) { const { user, loading } = useAuth(); if (loading) return <Loading />; return user ? children : <Navigate to="/login" replace /> }
function Field({ label, value, onChange, type = 'text', ...props }) { return <label className="block text-sm font-semibold">{label}<input className="input mt-2" type={type} value={value} onChange={e => onChange(e.target.value)} {...props} /></label> }
function Modal({ title, onClose, children }) { return <div className="fixed inset-0 z-50 grid place-items-end bg-black/30 md:place-items-center md:p-5"><div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 md:rounded-3xl md:p-7"><div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-black">{title}</h2><button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-slate-100"><X size={20} /></button></div>{children}</div></div> }
function Notice({ text, retry }) { return <div className="mt-5 flex items-center justify-between rounded-2xl bg-red-50 p-4 text-sm text-red-700"><span>{text}</span>{retry && <button onClick={retry} aria-label="Retry"><RefreshCw size={17} /></button>}</div> }

function Landing() { const { user } = useAuth(); if (user) return <Navigate to="/app" replace />; return <div className="min-h-screen bg-[#f8f5ec]"><div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6"><Logo /><div className="grid flex-1 items-center gap-12 py-14 md:grid-cols-2"><div><p className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#dfeee0] px-3 py-1 text-sm font-bold text-[#176044]"><Sparkles size={15} />Voice-first wage ledger</p><h1 className="max-w-xl text-5xl font-black leading-[1.05] tracking-tight md:text-7xl">Your work. Your voice. Your wages.</h1><p className="mt-6 max-w-lg text-lg leading-8 text-slate-600">A simple, multilingual ledger for daily wage workers. Record work, track payments and know what is pending—in Kannada, Hindi or English.</p><div className="mt-8 flex flex-wrap gap-3"><Link to="/register" className="rounded-2xl bg-[#176044] px-6 py-4 font-bold text-white shadow-lg">Create free account <ChevronRight className="ml-1 inline" size={18} /></Link><Link to="/login" className="rounded-2xl border border-[#b8cdbb] px-6 py-4 font-bold text-[#176044]">Log in</Link></div></div><div className="rounded-[2rem] bg-[#dfeee0] p-8 md:p-12"><div className="mx-auto max-w-sm rounded-3xl bg-white p-6 shadow-xl"><span className="text-sm font-bold text-slate-500">Your daily ledger</span><p className="mt-7 text-lg font-black text-[#176044]">Know what you’re owed</p><div className="mt-8 flex items-center gap-3 rounded-2xl bg-[#f8f5ec] p-4"><span className="grid h-12 w-12 place-items-center rounded-full bg-[#176044] text-white"><Mic /></span><span><b className="block">Speak naturally</b><span className="text-sm text-slate-500">“ನಾನು ಇಂದು ಕೆಲಸ ಮಾಡಿದೆ…”</span></span></div></div></div></div></div></div> }
function Logo() { return <Link to="/" className="flex items-center gap-2 text-xl font-black"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#176044] text-white"><Mic size={19} /></span>ShramaVoice</Link> }
function AuthPage({ register }) {
  const { login, register: create, authError } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', phone: '', password: '', language: 'kn' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async event => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await (register ? create(form) : login({ phone: form.phone, password: form.password }))
      navigate('/app')
    } catch (requestError) {
      setError(message(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <div className="min-h-screen bg-[#f8f5ec] px-5 py-8">
    <div className="mx-auto max-w-md"><Logo /></div>
    <form onSubmit={submit} className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-6 shadow-sm md:p-8">
      <h1 className="text-3xl font-black">{register ? 'Start your wage diary' : 'Welcome back'}</h1>
      <p className="mt-2 text-slate-500">{register ? 'Keep every day and every rupee in one place.' : 'Continue tracking your work.'}</p>
      {authError && <Notice text={authError} />}
      {error && <Notice text={error} />}
      <div className="mt-6 space-y-4">
        {register && <Field label="Your name" value={form.name} onChange={value => setForm({ ...form, name: value })} required />}
        <Field label="Phone number" value={form.phone} onChange={value => setForm({ ...form, phone: value.replace(/\D/g, '').slice(0, 10) })} inputMode="numeric" required />
        <Field label="Password" type="password" value={form.password} onChange={value => setForm({ ...form, password: value })} required />
        {register && <label className="block text-sm font-semibold">Language<select className="input mt-2" value={form.language} onChange={event => setForm({ ...form, language: event.target.value })}><option value="kn">ಕನ್ನಡ</option><option value="hi">हिन्दी</option><option value="en">English</option></select></label>}
      </div>
      <button disabled={busy} className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#176044] py-4 font-bold text-white disabled:opacity-60">{busy && <LoaderCircle className="animate-spin" size={18} />}{register ? 'Create account' : 'Log in'}</button>
      <p className="mt-6 text-center text-sm text-slate-500">{register ? 'Already have an account?' : 'New to ShramaVoice?'} <Link className="font-bold text-[#176044]" to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create account'}</Link></p>
    </form>
  </div>
}

function Layout({ children }) { const { user, logout } = useAuth(); const t = tr[user.language]; const location = useLocation(); const nav = [{ to: '/app', label: t.home, icon: Home }, { to: '/history', label: t.history, icon: History }, { to: '/employers', label: t.employers, icon: Users }, { to: '/profile', label: t.profile, icon: UserRound }]; return <div className="min-h-screen bg-[#f8f5ec] pb-24 text-[#163b2d] md:pb-0"><header className="sticky top-0 z-20 border-b border-[#dce4d8] bg-[#f8f5ec]/95 backdrop-blur"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4"><Logo /><div className="hidden items-center gap-2 md:flex">{nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className={`rounded-xl px-3 py-2 text-sm font-semibold ${location.pathname === to ? 'bg-[#dfeee0] text-[#176044]' : 'text-slate-600 hover:bg-white'}`}><Icon size={16} className="mr-1 inline" />{label}</Link>)}<button onClick={logout} className="ml-2 rounded-xl p-2 text-slate-500 hover:bg-white" aria-label="Log out"><LogOut size={18} /></button></div><span className="text-sm font-bold text-[#176044] md:hidden">{user.name.split(' ')[0]}</span></div></header><main className="mx-auto max-w-6xl px-5 py-6 md:py-10">{children}</main><nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t border-[#dce4d8] bg-white/95 px-2 py-2 shadow-lg md:hidden">{nav.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className={`grid place-items-center gap-1 rounded-xl py-2 text-[11px] font-semibold ${location.pathname === to ? 'text-[#176044]' : 'text-slate-500'}`}><Icon size={20} />{label}</Link>)}</nav></div> }

function Stat({ label, value, icon: Icon, accent }) { return <div className={`rounded-2xl p-4 ${accent ? 'bg-[#176044] text-white' : 'bg-white'}`}><Icon size={19} className={accent ? 'text-[#d7f0d5]' : 'text-[#176044]'} /><p className={`mt-4 text-xs font-semibold ${accent ? 'text-[#d7f0d5]' : 'text-slate-500'}`}>{label}</p><p className="mt-1 text-xl font-black md:text-2xl">{value}</p></div> }
function RecordRow({ record }) { const state = { paid: ['Paid', 'bg-[#e4f4e2] text-[#176044]'], partial: ['Partially paid', 'bg-amber-50 text-amber-700'], unpaid: ['Unpaid', 'bg-red-50 text-red-700'] }[record.status] || ['Unpaid', 'bg-red-50 text-red-700']; return <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4"><div className="min-w-0"><p className="truncate font-bold">{record.employerId?.name || 'Employer'}</p><p className="mt-1 text-sm text-slate-500">{new Date(record.workDate).toLocaleDateString('en-IN')} · {record.hoursWorked}h{record.workType ? ` · ${record.workType}` : ''}</p></div><div className="text-right"><p className="font-black">{money(record.agreedWage)}</p><span className={`mt-1 inline-block rounded-full px-2 py-1 text-[11px] font-bold ${state[1]}`}>{state[0]}</span></div></div> }
function Dashboard() { const { user } = useAuth(); const t = tr[user.language]; const [summary, setSummary] = useState(null); const [records, setRecords] = useState([]); const [error, setError] = useState(''); const [entry, setEntry] = useState(false); const [voice, setVoice] = useState(false); const load = async () => { try { setError(''); const [s, r] = await Promise.all([api.get('/dashboard/summary'), api.get('/records')]); setSummary(s.data.summary); setRecords(r.data.records) } catch (e) { setError(message(e)) } }; useEffect(() => { void load() }, []); return <><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-[#176044]">{t.greeting}, {user.name.split(' ')[0]}</p><h1 className="mt-1 text-3xl font-black md:text-4xl">{t.home}</h1></div><div className="flex gap-2"><button onClick={() => setEntry(true)} className="rounded-xl border border-[#b8cdbb] bg-white px-4 py-3 text-sm font-bold text-[#176044]"><PenLine size={17} className="mr-1 inline" />Manual</button><button onClick={() => setVoice(true)} className="rounded-xl bg-[#176044] px-4 py-3 text-sm font-bold text-white"><Mic size={17} className="mr-1 inline" />{t.add}</button></div></div>{error && <Notice text={error} retry={load} />}{summary ? <><div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5"><Stat label={t.total} value={money(summary.totalAgreedWages)} icon={Wallet} /><Stat label={t.received} value={money(summary.totalReceived)} icon={Check} /><Stat label={t.pending} value={money(summary.totalPending)} icon={Clock3} accent /><Stat label={t.days} value={summary.workingDays} icon={BriefcaseBusiness} /><Stat label={t.hours} value={`${summary.totalHours}h`} icon={Clock3} /></div><section className="mt-10"><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black">{t.recent}</h2><Link to="/history" className="text-sm font-bold text-[#176044]">{t.history} <ChevronRight size={16} className="inline" /></Link></div>{records.length ? <div className="space-y-3">{records.slice(0, 5).map(r => <RecordRow key={r._id} record={r} />)}</div> : <div className="rounded-3xl border border-dashed border-[#b8cdbb] bg-white p-10 text-center text-slate-500"><BriefcaseBusiness className="mx-auto mb-3 text-[#176044]" />No work records yet.</div>}</section></> : !error && <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">{[1, 2, 3, 4, 5].map(i => <div className="h-32 animate-pulse rounded-2xl bg-white" key={i} />)}</div>}{entry && <WorkForm onClose={() => setEntry(false)} onSaved={() => { setEntry(false); load() }} />}{voice && <VoiceAssistant onClose={() => setVoice(false)} onSaved={() => { setVoice(false); load() }} />}</> }

function WorkForm({ onClose, onSaved, initial = {} }) {
  const [employers, setEmployers] = useState([])
  const [employersLoading, setEmployersLoading] = useState(true)
  const [form, setForm] = useState({ employerId: '', workDate: today(), hoursWorked: '', workType: '', notes: '', agreedWage: '', ...initial })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)

  useEffect(() => {
    api.get('/employers')
      .then(response => setEmployers(response.data.employers))
      .catch(requestError => setError(message(requestError)))
      .finally(() => setEmployersLoading(false))
  }, [])

  const set = key => value => setForm(current => ({ ...current, [key]: value }))
  const submit = async event => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const hours = Number(form.hoursWorked)
      if (!form.employerId) throw new Error('Please select an employer.')
      if (!isCalendarDate(form.workDate)) throw new Error('Enter a valid work date.')
      if (form.hoursWorked === '' || !Number.isFinite(hours) || hours < 0 || hours > 24) {
        throw new Error('Hours worked must be between 0 and 24.')
      }
      if (form.agreedWage === '') throw new Error('Enter the agreed wage.')
      const agreedWage = toPaise(form.agreedWage)
      await api.post('/records', {
        employerId: form.employerId,
        workDate: form.workDate,
        hoursWorked: hours,
        workType: form.workType.trim(),
        notes: form.notes.trim(),
        agreedWage,
        source: 'manual',
      })
      onSaved()
    } catch (requestError) {
      setError(message(requestError))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <Modal title="Add work record" onClose={onClose}>
    <form onSubmit={submit} className="space-y-4">
      {error && <Notice text={error} />}
      {employersLoading ? <p className="text-sm text-slate-500">Loading employers…</p> : employers.length ? <label className="block text-sm font-semibold">Employer<select className="input mt-2" value={form.employerId} onChange={event => set('employerId')(event.target.value)} required><option value="">Select employer</option>{employers.map(employer => <option key={employer._id} value={employer._id}>{employer.name}</option>)}</select></label> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">Add an employer before recording work.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" value={form.workDate} onChange={set('workDate')} required />
        <Field label="Hours" type="number" min="0" max="24" step="0.5" value={form.hoursWorked} onChange={set('hoursWorked')} required />
      </div>
      <Field label="Work type (optional)" value={form.workType} onChange={set('workType')} />
      <Field label="Agreed wage (₹)" type="number" min="0" step="0.01" value={form.agreedWage} onChange={set('agreedWage')} required />
      <label className="block text-sm font-semibold">Notes (optional)<textarea className="input mt-2 min-h-20" value={form.notes} onChange={event => set('notes')(event.target.value)} /></label>
      <div className="flex gap-3">
        <button type="button" onClick={onClose} className="flex-1 rounded-xl border py-3 font-bold">Cancel</button>
        <button disabled={busy || employersLoading || !employers.length} className="flex-1 rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">{busy ? 'Saving…' : 'Save record'}</button>
      </div>
    </form>
  </Modal>
}

function VoiceAssistant({ onClose, onSaved }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [language, setLanguage] = useState(user.language || 'kn')
  const [status, setStatus] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const [audioFormat, setAudioFormat] = useState('')
  const [transcriptionAvailable, setTranscriptionAvailable] = useState(true)
  const [availabilityLoading, setAvailabilityLoading] = useState(true)
  const [transcriptLanguage, setTranscriptLanguage] = useState('')
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [interpretationBusy, setInterpretationBusy] = useState(false)
  const [review, setReview] = useState(null)
  const sessionRef = useRef(null)
  const statusRef = useRef('idle')
  const timerRef = useRef(null)
  const startedAtRef = useRef(0)
  const uploadLockRef = useRef(false)
  const mountedRef = useRef(false)

  const updateStatus = nextStatus => {
    statusRef.current = nextStatus
    setStatus(nextStatus)
  }

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => {
    mountedRef.current = true
    api.get('/voice/status')
      .then(response => {
        if (!mountedRef.current) return
        if (response.data?.services?.speechToText !== 'Configured') {
          setTranscriptionAvailable(false)
          setError('Voice transcription is unavailable because SARVAM_API_KEY is not configured. You can still type a message.')
          updateStatus('error')
        }
      })
      .catch(requestError => {
        if (!mountedRef.current) return
        setError(`Could not check voice transcription availability: ${message(requestError)}`)
        updateStatus('error')
      })
      .finally(() => {
        if (mountedRef.current) setAvailabilityLoading(false)
      })

    return () => {
      mountedRef.current = false
      clearTimer()
      const session = sessionRef.current
      if (session) {
        session.cancelled = true
        if (session.recorder.state !== 'inactive') {
          try {
            session.recorder.stop()
          } catch {
            session.cancelled = true
          }
        }
        stopTracks(session.stream)
        sessionRef.current = null
      }
    }
  }, [])

  const handleTranscriptionError = requestError => {
    if (requestError.response?.status === 401) {
      logout()
      navigate('/login', { replace: true })
      return
    }

    const responseMessage = requestError.response?.data?.message || ''
    if (/SARVAM_API_KEY not set|key not set/i.test(responseMessage)) {
      setTranscriptionAvailable(false)
      setError('Voice transcription is unavailable because SARVAM_API_KEY is not configured. You can still type a message.')
    } else if (requestError.code === 'ECONNABORTED' || /timeout|timed out|aborted/i.test(responseMessage || requestError.message || '')) {
      setError('Speech recognition timed out. Please try a shorter recording or type your message.')
    } else if (!requestError.response) {
      setError('Could not reach the speech recognition service. Check your connection or type your message.')
    } else {
      setError(responseMessage || 'Speech recognition failed. Please try again or type your message.')
    }
    updateStatus('error')
  }

  const uploadRecording = async session => {
    clearTimer()
    stopTracks(session.stream)
    if (sessionRef.current !== session || session.cancelled || !mountedRef.current) return
    sessionRef.current = null

    if (!session.chunks.length) {
      setError('The recording was empty. Try again or type your message.')
      updateStatus('error')
      return
    }

    const mimeType = session.recorder.mimeType || session.mimeType
    const audioType = audioFileType(mimeType)
    if (!audioType) {
      setError(`Unsupported recording format (${mimeType || 'unknown'}). Try another browser or type your message.`)
      updateStatus('error')
      return
    }

    const blob = new Blob(session.chunks, { type: mimeType })
    if (blob.size === 0) {
      setError('The recording was empty. Try again or type your message.')
      updateStatus('error')
      return
    }
    if (session.uploaded || uploadLockRef.current) return

    session.uploaded = true
    uploadLockRef.current = true
    updateStatus('transcribing')
    setError('')

    const formData = new FormData()
    formData.append('audio', blob, `shrama-voice-${Date.now()}.${audioType.extension}`)
    formData.append('language', session.language)

    try {
      const response = await api.post('/voice/transcribe', formData)
      if (!mountedRef.current) return
      if (!response.data?.success) {
        setError(response.data?.message || 'Speech recognition returned an invalid response.')
        updateStatus('error')
        return
      }
      const transcript = typeof response.data?.transcript === 'string' ? response.data.transcript.trim() : ''
      if (!transcript) {
        setError('No speech was recognized. Try again or type your message.')
        updateStatus('error')
        return
      }

      setText(transcript)
      setTranscriptLanguage(response.data.language || session.language)
      setResult(null)
      updateStatus('ready')
    } catch (requestError) {
      if (!mountedRef.current) return
      handleTranscriptionError(requestError)
    } finally {
      uploadLockRef.current = false
    }
  }

  const stopRecording = () => {
    const session = sessionRef.current
    if (!session || statusRef.current !== 'recording' || session.recorder.state !== 'recording') return
    updateStatus('transcribing')
    clearTimer()
    try {
      session.recorder.stop()
    } catch (stopError) {
      session.cancelled = true
      stopTracks(session.stream)
      sessionRef.current = null
      setError(`Could not stop the recording: ${message(stopError)}`)
      updateStatus('error')
    }
  }

  const startRecording = async () => {
    if (statusRef.current === 'requesting' || statusRef.current === 'recording' || statusRef.current === 'transcribing' || interpretationBusy || !transcriptionAvailable) return
    setError('')

    if (!window.isSecureContext) {
      setError('Microphone access requires a secure browser connection (HTTPS or localhost). You can type your message instead.')
      updateStatus('error')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || typeof window.MediaRecorder.isTypeSupported !== 'function') {
      setError('This browser does not support microphone recording. You can type your message instead.')
      updateStatus('error')
      return
    }

    const supportedTypes = [
      'audio/webm;codecs=opus',
      'audio/mp4;codecs=mp4a.40.2',
      'audio/ogg;codecs=opus',
      'audio/wav',
    ]
    let mimeType
    try {
      mimeType = supportedTypes.find(type => window.MediaRecorder.isTypeSupported(type))
    } catch {
      mimeType = undefined
    }
    if (!mimeType || !audioFileType(mimeType)) {
      setError('This browser cannot record in an audio format supported by Sarvam. You can type your message instead.')
      updateStatus('error')
      return
    }

    updateStatus('requesting')
    setElapsed(0)
    setText('')
    setTranscriptLanguage('')
    setResult(null)
    let stream

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mountedRef.current || statusRef.current !== 'requesting') {
        stopTracks(stream)
        return
      }

      const recorder = new window.MediaRecorder(stream, { mimeType })
      const session = { stream, recorder, chunks: [], mimeType, language, cancelled: false, uploaded: false }
      sessionRef.current = session
      const selectedAudioType = audioFileType(recorder.mimeType || mimeType)
      if (!selectedAudioType) throw new Error('Unsupported recording format.')
      setAudioFormat(selectedAudioType.label)

      recorder.ondataavailable = event => {
        if (event.data.size > 0) session.chunks.push(event.data)
      }
      recorder.onerror = () => {
        session.cancelled = true
        clearTimer()
        stopTracks(stream)
        if (sessionRef.current === session) sessionRef.current = null
        if (mountedRef.current) {
          setError('Recording failed. Check your microphone and try again, or type your message.')
          updateStatus('error')
        }
      }
      recorder.onstop = () => { void uploadRecording(session) }
      recorder.start(250)

      startedAtRef.current = Date.now()
      updateStatus('recording')
      timerRef.current = window.setInterval(() => {
        const duration = Date.now() - startedAtRef.current
        setElapsed(Math.min(duration, MAX_RECORDING_MS))
        if (duration >= MAX_RECORDING_MS) stopRecording()
      }, 200)
    } catch (recordingError) {
      stopTracks(stream)
      if (!mountedRef.current) return
      if (sessionRef.current?.stream === stream) sessionRef.current = null
      if (recordingError.name === 'NotAllowedError' || recordingError.name === 'PermissionDeniedError') {
        setError('Microphone permission was denied. Allow microphone access in browser settings or type your message.')
      } else if (recordingError.name === 'SecurityError') {
        setError('Microphone access is blocked by browser security settings. Check the site permissions or type your message.')
      } else if (recordingError.name === 'NotFoundError' || recordingError.name === 'DevicesNotFoundError') {
        setError('No microphone was detected. Connect a microphone or type your message.')
      } else if (recordingError.name === 'NotReadableError') {
        setError('The microphone is unavailable or in use by another application. Type your message or try again.')
      } else {
        setError(`Could not start microphone recording: ${message(recordingError)}`)
      }
      updateStatus('error')
    }
  }

  const cancelRecording = () => {
    const session = sessionRef.current
    clearTimer()
    if (session) {
      session.cancelled = true
      sessionRef.current = null
      if (session.recorder.state !== 'inactive') {
        try {
          session.recorder.stop()
        } catch {
          session.cancelled = true
        }
      }
      stopTracks(session.stream)
    }
    setElapsed(0)
    setError('')
    updateStatus(transcriptionAvailable ? 'idle' : 'error')
  }

  const recordAgain = () => {
    setText('')
    setTranscriptLanguage('')
    setResult(null)
    setElapsed(0)
    setError('')
    updateStatus(transcriptionAvailable ? 'idle' : 'error')
  }

  const handleProtectedRequestError = requestError => {
    if (requestError.response?.status !== 401) return false
    logout()
    navigate('/login', { replace: true })
    return true
  }

  const interpret = async () => {
    if (!text.trim() || interpretationBusy || statusRef.current === 'recording' || statusRef.current === 'requesting' || statusRef.current === 'transcribing') return
    setInterpretationBusy(true)
    setError('')
    try {
      const response = await api.post('/voice/interpret', { text: text.trim(), language })
      setResult(response.data.result)
    } catch (requestError) {
      if (!handleProtectedRequestError(requestError)) setError(message(requestError))
    } finally {
      setInterpretationBusy(false)
    }
  }

  const reviewRecord = async () => {
    if (!result) return
    if (result.intent !== 'ADD_WORK_RECORD') {
      setError(result.response || 'Nothing was saved.')
      return
    }
    setReview({
      employerName: result.employerName || '',
      workDate: result.workDate || today(),
      hoursWorked: result.hoursWorked ?? '',
      workType: result.workType || '',
      agreedWage: result.agreedWage ?? '',
      receivedWage: result.receivedWage ?? '',
      transcript: text,
    })
  }

  if (review) return <ConfirmationCard initial={review} onClose={onClose} onSaved={onSaved} transcript={text} />

  const statusMessage = {
    idle: 'Tap the microphone to start recording.',
    requesting: 'Requesting microphone permission…',
    recording: `Recording ${formatDuration(elapsed)} / 00:30`,
    transcribing: 'Transcribing audio…',
    ready: 'Transcript ready. Review or edit it below.',
    error: 'Recording unavailable. You can still type your message.',
  }[status]
  const recordingInProgress = status === 'recording'
  const controlsDisabled = status === 'requesting' || status === 'transcribing' || interpretationBusy

  return <Modal title="Voice assistant" onClose={onClose}>
    <div className="text-center">
      <label className="mx-auto block max-w-xs text-left text-sm font-semibold">Language
        <select className="input mt-2" value={language} onChange={event => {
          setLanguage(event.target.value)
          setText('')
          setTranscriptLanguage('')
          setResult(null)
          updateStatus(transcriptionAvailable ? 'idle' : 'error')
        }} disabled={recordingInProgress || controlsDisabled}>
          <option value="kn">ಕನ್ನಡ</option>
          <option value="hi">हिन्दी</option>
          <option value="en">English</option>
        </select>
      </label>

      <button
        onClick={recordingInProgress ? stopRecording : startRecording}
        disabled={controlsDisabled || availabilityLoading || !transcriptionAvailable}
        className={`mx-auto my-6 grid h-28 w-28 place-items-center rounded-full text-white shadow-xl disabled:cursor-not-allowed disabled:opacity-60 ${recordingInProgress ? 'animate-pulse bg-red-600' : 'bg-[#176044]'}`}
        aria-label={recordingInProgress ? 'Stop recording' : status === 'requesting' ? 'Requesting microphone permission' : 'Start recording'}
      >
        {recordingInProgress ? <MicOff size={38} /> : status === 'requesting' || status === 'transcribing' ? <LoaderCircle className="animate-spin" size={38} /> : <Mic size={38} />}
      </button>

      <p className="text-sm font-semibold text-[#176044]" role="status" aria-live="polite">{statusMessage}</p>
      {recordingInProgress && <div className="mt-4 flex h-8 items-center justify-center gap-1" role="img" aria-label="Audio recording in progress">
        {[0, 1, 2, 3, 4, 5, 6].map(index => <span key={index} className="w-1 rounded-full bg-[#176044] animate-pulse" style={{ height: `${12 + (index % 3) * 7}px`, animationDelay: `${index * 80}ms` }} />)}
      </div>}
      {audioFormat && <p className="mt-2 text-xs text-slate-500">Recording format: {audioFormat}</p>}
      {status === 'recording' && <button onClick={cancelRecording} className="mt-4 rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700">Cancel recording</button>}
      {availabilityLoading && <p className="mt-2 text-xs text-slate-500">Checking voice transcription availability…</p>}
    </div>

    {error && <Notice text={error} />}
    <label className="mt-5 block text-sm font-semibold">{transcriptLanguage ? `Transcript (${transcriptLanguage}) — edit before continuing` : 'Transcript or message'}
      <textarea className="input mt-2 min-h-28" placeholder="Or type what you want to say…" value={text} onChange={event => setText(event.target.value)} disabled={recordingInProgress || controlsDisabled} />
    </label>

    {(status === 'ready' || (status === 'error' && transcriptionAvailable)) && <button onClick={recordAgain} disabled={controlsDisabled || !transcriptionAvailable} className="mt-3 w-full rounded-xl border border-[#b8cdbb] py-3 font-bold text-[#176044] disabled:opacity-60">Record again</button>}
    <button onClick={interpret} disabled={!text.trim() || controlsDisabled || recordingInProgress} className="mt-3 w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">{interpretationBusy ? 'Understanding…' : 'Continue'}</button>

    {result && <div className="mt-5 rounded-2xl bg-[#f8f5ec] p-4">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-[#dfeee0] px-2 py-1 text-xs font-bold text-[#176044]">{result.intent}</span>
        <button aria-label="Read aloud" disabled={interpretationBusy} onClick={async () => {
          try {
            const response = await api.post('/voice/speak', { text: result.response, language })
            new Audio(`data:${response.data.mimeType || 'audio/wav'};base64,${response.data.audio}`).play()
          } catch (requestError) {
            if (!handleProtectedRequestError(requestError)) setError(message(requestError))
          }
        }} className="text-[#176044] disabled:opacity-60"><Volume2 size={18} /></button>
      </div>
      <p className="mt-3 text-sm font-medium">{result.response}</p>
      {result.intent === 'ADD_WORK_RECORD' && <button disabled={interpretationBusy} onClick={reviewRecord} className="mt-4 w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">Review and save</button>}
    </div>}
  </Modal>
}

function ConfirmationCard({ initial, onClose, onSaved, transcript }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [employers, setEmployers] = useState([])
  const [employersLoading, setEmployersLoading] = useState(true)
  const [form, setForm] = useState({
    employerId: '',
    newEmployerName: initial.employerName || '',
    employerMode: 'existing', // 'existing' or 'new'
    workDate: initial.workDate || today(),
    hoursWorked: initial.hoursWorked ?? '',
    workType: initial.workType || '',
    agreedWage: initial.agreedWage ?? '',
    receivedWage: initial.receivedWage ?? '',
    paymentMethod: 'cash',
    notes: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const [showNewEmployerConfirm, setShowNewEmployerConfirm] = useState(false)
  const idempotencyKeyRef = useRef(generateIdempotencyKey())
  const submitting = useRef(false)

  useEffect(() => {
    api.get('/employers')
      .then(response => {
        const list = response.data.employers
        setEmployers(list)
        // Try to auto-match employer from voice result
        if (initial.employerName) {
          const name = initial.employerName.toLocaleLowerCase()
          const matches = list.filter(e =>
            e.name.toLocaleLowerCase().includes(name) ||
            name.includes(e.name.toLocaleLowerCase())
          )
          if (matches.length === 1) {
            setForm(f => ({ ...f, employerId: matches[0]._id, employerMode: 'existing' }))
          }
        }
      })
      .catch(requestError => setError(message(requestError)))
      .finally(() => setEmployersLoading(false))
  }, [initial.employerName])

  const set = key => value => setForm(current => ({ ...current, [key]: value }))

  // Computed pending wage (display only — backend recalculates)
  const computedAgreedPaise = (() => { try { return toPaise(form.agreedWage) } catch { return 0 } })()
  const computedReceivedPaise = (() => { try { return form.receivedWage === '' ? null : toPaise(form.receivedWage) } catch { return null } })()
  const computedPending = computedReceivedPaise !== null ? Math.max(0, computedAgreedPaise - computedReceivedPaise) : null

  const submit = async () => {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')

    try {
      // Validate
      if (form.employerMode === 'existing' && !form.employerId) throw new Error('Please select an employer.')
      if (form.employerMode === 'new' && !form.newEmployerName.trim()) throw new Error('Enter the new employer name.')
      if (!isCalendarDate(form.workDate)) throw new Error('Enter a valid work date.')
      const hours = Number(form.hoursWorked)
      if (form.hoursWorked === '' || !Number.isFinite(hours) || hours < 0 || hours > 24) {
        throw new Error('Hours worked must be between 0 and 24.')
      }
      if (form.agreedWage === '') throw new Error('Enter the agreed wage.')
      const agreedWage = toPaise(form.agreedWage)
      let receivedWage
      if (form.receivedWage !== '' && form.receivedWage !== null && form.receivedWage !== undefined) {
        receivedWage = toPaise(form.receivedWage)
        if (receivedWage > agreedWage) throw new Error('Received wage cannot exceed agreed wage.')
      }

      // New employer: require explicit confirmation
      if (form.employerMode === 'new' && !showNewEmployerConfirm) {
        setShowNewEmployerConfirm(true)
        submitting.current = false
        setBusy(false)
        return
      }

      const body = {
        idempotencyKey: idempotencyKeyRef.current,
        workDate: form.workDate,
        workType: form.workType.trim(),
        hoursWorked: hours,
        agreedWage,
        paymentMethod: form.paymentMethod,
        transcript: transcript || '',
        notes: form.notes.trim(),
        source: 'voice',
      }

      if (form.employerMode === 'existing') {
        body.employerId = form.employerId
      } else {
        body.newEmployer = { name: form.newEmployerName.trim() }
      }

      if (receivedWage !== undefined && receivedWage > 0) {
        body.receivedWage = receivedWage
      }

      const response = await api.post('/voice/confirm', body)

      if (response.data.duplicate) {
        setError('This record was already saved. No duplicate was created.')
      }

      setSaved(response.data)
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setError(message(requestError))
      // Generate new idempotency key for next attempt if the error was not a duplicate
      if (!requestError.response?.data?.duplicate) {
        idempotencyKeyRef.current = generateIdempotencyKey()
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  // After successful save, show the saved record and allow closing
  if (saved) {
    const rec = saved.record
    return <Modal title="Work record saved" onClose={() => { onSaved(); onClose() }}>
      <div className="space-y-3">
        {saved.duplicate && <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
          <AlertTriangle size={16} />This record was already saved previously. No duplicate was created.
        </div>}
        <div className="rounded-2xl bg-[#e4f4e2] p-4 text-center">
          <Check className="mx-auto text-[#176044]" size={32} />
          <p className="mt-2 font-bold text-[#176044]">Work record confirmed and saved</p>
        </div>
        <div className="rounded-2xl bg-[#f8f5ec] p-4 space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Employer</span><span className="font-bold">{saved.employer?.name || 'Unknown'}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Date</span><span className="font-bold">{new Date(rec.workDate).toLocaleDateString('en-IN')}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Hours</span><span className="font-bold">{rec.hoursWorked}h</span></div>
          {rec.workType && <div className="flex justify-between"><span className="text-slate-500">Work type</span><span className="font-bold">{rec.workType}</span></div>}
          <div className="flex justify-between"><span className="text-slate-500">Agreed wage</span><span className="font-bold">{money(rec.agreedWage)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Received</span><span className="font-bold">{money(rec.received)}</span></div>
          <div className="flex justify-between font-bold"><span className="text-[#176044]">Pending</span><span className="text-[#176044]">{money(rec.pending)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Status</span><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${rec.status === 'paid' ? 'bg-[#e4f4e2] text-[#176044]' : rec.status === 'partial' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'}`}>{rec.status === 'paid' ? 'Paid' : rec.status === 'partial' ? 'Partially paid' : 'Unpaid'}</span></div>
        </div>
        <button onClick={() => { onSaved(); onClose() }} className="w-full rounded-xl bg-[#176044] py-3 font-bold text-white">Done — refresh dashboard</button>
      </div>
    </Modal>
  }

  return <Modal title="Confirm work record" onClose={onClose}>
    <div className="space-y-4">
      {error && <Notice text={error} />}

      {/* Employer selection */}
      {employersLoading ? <p className="text-sm text-slate-500">Loading employers…</p> : <>
        <div className="flex gap-2">
          <button type="button" onClick={() => { set('employerMode')('existing'); setShowNewEmployerConfirm(false) }} className={`flex-1 rounded-xl py-2 text-sm font-bold ${form.employerMode === 'existing' ? 'bg-[#176044] text-white' : 'border border-[#b8cdbb] text-[#176044]'}`}>Existing employer</button>
          <button type="button" onClick={() => { set('employerMode')('new'); setShowNewEmployerConfirm(false) }} className={`flex-1 rounded-xl py-2 text-sm font-bold ${form.employerMode === 'new' ? 'bg-[#176044] text-white' : 'border border-[#b8cdbb] text-[#176044]'}`}>New employer</button>
        </div>
        {form.employerMode === 'existing' ? (
          employers.length ? <label className="block text-sm font-semibold">Employer
            <select className="input mt-2" value={form.employerId} onChange={event => set('employerId')(event.target.value)}>
              <option value="">Select employer</option>
              {employers.map(employer => <option key={employer._id} value={employer._id}>{employer.name}</option>)}
            </select>
          </label> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">No employers saved yet. Switch to &quot;New employer&quot; to create one.</p>
        ) : <>
          <Field label="New employer name" value={form.newEmployerName} onChange={set('newEmployerName')} required />
          {showNewEmployerConfirm && <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
            <AlertTriangle size={16} className="shrink-0" />
            <span>A new employer &quot;{form.newEmployerName.trim()}&quot; will be created. Click &quot;Confirm and Save&quot; again to proceed.</span>
          </div>}
        </>}
      </>}

      {/* Work details */}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" type="date" value={form.workDate} onChange={set('workDate')} required />
        <Field label="Hours" type="number" min="0" max="24" step="0.5" value={form.hoursWorked} onChange={set('hoursWorked')} required />
      </div>
      <Field label="Work type (optional)" value={form.workType} onChange={set('workType')} />

      {/* Financial details */}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Agreed wage (₹)" type="number" min="0" step="0.01" value={form.agreedWage} onChange={v => { set('agreedWage')(v); setShowNewEmployerConfirm(false) }} required />
        <Field label="Received wage (₹)" type="number" min="0" step="0.01" value={form.receivedWage} onChange={v => { set('receivedWage')(v); setShowNewEmployerConfirm(false) }} placeholder="Leave blank if unknown" />
      </div>

      {computedReceivedPaise !== null && <label className="block text-sm font-semibold">Payment method
        <select className="input mt-2" value={form.paymentMethod} onChange={event => set('paymentMethod')(event.target.value)}>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank">Bank</option>
          <option value="other">Other</option>
        </select>
      </label>}

      {/* Pending wage display */}
      <div className="rounded-2xl bg-[#f8f5ec] p-4">
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div><p className="text-xs text-slate-500">Agreed</p><p className="mt-1 font-black">{form.agreedWage ? money(computedAgreedPaise) : '—'}</p></div>
          <div><p className="text-xs text-slate-500">Received</p><p className="mt-1 font-black">{computedReceivedPaise !== null ? money(computedReceivedPaise) : <span className="text-slate-400">Not specified</span>}</p></div>
          <div><p className="text-xs text-slate-500">Pending</p><p className="mt-1 font-black text-[#176044]">{computedPending !== null ? money(computedPending) : <span className="text-slate-400">—</span>}</p></div>
        </div>
      </div>

      <label className="block text-sm font-semibold">Notes (optional)<textarea className="input mt-2 min-h-20" value={form.notes} onChange={event => set('notes')(event.target.value)} /></label>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button type="button" onClick={onClose} className="flex-1 rounded-xl border py-3 font-bold">Cancel</button>
        <button type="button" onClick={submit} disabled={busy || employersLoading} className="flex-1 rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
          {busy ? <><LoaderCircle className="mr-1 inline animate-spin" size={16} />Saving…</> : showNewEmployerConfirm ? 'Confirm and Save' : 'Confirm and Save'}
        </button>
      </div>
    </div>
  </Modal>
}

function HistoryPage() { const [records, setRecords] = useState([]); const [error, setError] = useState(''); useEffect(() => { api.get('/records').then(r => setRecords(r.data.records)).catch(e => setError(message(e))) }, []); return <><h1 className="text-3xl font-black">Work history</h1><p className="mt-2 text-slate-500">Every day you worked, in one place.</p>{error && <Notice text={error} />}{records.length ? <div className="mt-7 space-y-3">{records.map(r => <RecordRow key={r._id} record={r} />)}</div> : !error && <p className="mt-12 text-center text-slate-500">No records yet.</p>}</> }
function EmployersPage() {
  const emptyForm = { name: '', phone: '', location: '', occupation: '' }
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const submitting = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await api.get('/employers')
      setItems(response.data.employers)
      setError('')
    } catch (requestError) {
      setError(message(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const edit = employer => {
    setEditingId(employer._id)
    setForm({
      name: employer.name || '',
      phone: employer.phone || '',
      location: employer.location || '',
      occupation: employer.occupation || '',
    })
    setSuccess('')
  }

  const cancelEdit = () => {
    setEditingId('')
    setForm(emptyForm)
    setSuccess('')
  }

  const submit = async event => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      if (editingId) {
        await api.patch(`/employers/${editingId}`, form)
        setSuccess('Employer updated.')
      } else {
        await api.post('/employers', form)
        setSuccess('Employer added.')
      }
      setEditingId('')
      setForm(emptyForm)
      await load()
    } catch (requestError) {
      setError(message(requestError))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <>
    <h1 className="text-3xl font-black">Employers</h1>
    <p className="mt-2 text-slate-500">Save names once and reuse them for work records.</p>
    {error && <Notice text={error} />}
    {success && <p role="status" className="mt-5 rounded-2xl bg-[#e4f4e2] p-4 text-sm text-[#176044]">{success}</p>}
    <div className="mt-7 grid gap-6 md:grid-cols-[1fr_1.3fr]">
      <form onSubmit={submit} className="rounded-3xl bg-white p-5">
        <h2 className="font-black">{editingId ? 'Edit employer' : 'Add employer'}</h2>
        <div className="mt-4 space-y-3">
          {Object.keys(form).map(key => <Field key={key} label={key[0].toUpperCase() + key.slice(1)} value={form[key]} onChange={value => setForm(current => ({ ...current, [key]: value }))} required={key === 'name'} />)}
          <div className="flex gap-2">
            {editingId && <button type="button" onClick={cancelEdit} className="flex-1 rounded-xl border py-3 font-bold">Cancel</button>}
            <button disabled={busy} className="w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">{busy ? 'Saving…' : editingId ? 'Update employer' : 'Save employer'}</button>
          </div>
        </div>
      </form>
      <div className="space-y-3">
        {loading ? <p className="rounded-2xl bg-white p-8 text-center text-slate-500">Loading employers…</p> : items.map(employer => <div key={employer._id} className="flex items-start justify-between gap-3 rounded-2xl bg-white p-4">
          <div><p className="font-bold">{employer.name}</p><p className="mt-1 text-sm text-slate-500">{[employer.occupation, employer.location, employer.phone].filter(Boolean).join(' · ') || 'No extra details'}</p></div>
          <button type="button" onClick={() => edit(employer)} className="rounded-lg border px-3 py-2 text-sm font-bold text-[#176044]">Edit</button>
        </div>)}
        {!loading && !items.length && !error && <div className="rounded-2xl border border-dashed border-[#b8cdbb] p-8 text-center text-slate-500">No employers saved yet.</div>}
      </div>
    </div>
  </>
}
function PaymentsPanel({ payments, onPaymentsChange }) {
  const [records, setRecords] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const submitting = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [recordResponse, paymentResponse] = await Promise.all([api.get('/records'), api.get('/payments')])
      setRecords(recordResponse.data.records)
      onPaymentsChange(paymentResponse.data.payments)
      setError('')
    } catch (requestError) {
      setError(message(requestError))
    } finally {
      setLoading(false)
    }
  }, [onPaymentsChange])

  useEffect(() => { void load() }, [load])

  const selectedRecord = records.find(record => record._id === selectedId)
  const pending = selectedRecord?.pending ?? 0

  const submit = async event => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      if (!selectedRecord) throw new Error('Select a work record.')
      const paise = toPaise(amount)
      if (paise === 0) throw new Error('Payment must be greater than zero.')
      if (paise > pending) throw new Error(`Payment exceeds the outstanding wage of ${money(pending)}.`)
      await api.post('/payments', { workRecordId: selectedId, amount: paise, paymentMethod })
      setAmount('')
      setSuccess('Payment recorded.')
      await load()
    } catch (requestError) {
      setError(message(requestError))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <section className="mt-8">
    <h2 className="text-xl font-black">Payments</h2>
    {error && <Notice text={error} />}
    {success && <p role="status" className="mt-4 rounded-2xl bg-[#e4f4e2] p-4 text-sm text-[#176044]">{success}</p>}
    {loading ? <p className="mt-4 rounded-2xl bg-white p-5 text-slate-500">Loading payment details…</p> : <>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <form onSubmit={submit} className="rounded-3xl bg-white p-5">
          <h3 className="font-black">Record a payment</h3>
          {records.length ? <label className="mt-4 block text-sm font-semibold">Work record<select className="input mt-2" value={selectedId} onChange={event => { setSelectedId(event.target.value); setSuccess(''); setError('') }} required>
            <option value="">Select a work record</option>
            {records.map(record => <option key={record._id} value={record._id}>{record.employerId?.name || 'Employer'} · {new Date(record.workDate).toLocaleDateString('en-IN')} · {money(record.agreedWage)}</option>)}
          </select></label> : <p className="mt-3 text-sm text-slate-500">Create a work record before recording a payment.</p>}
          {selectedRecord && <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-xl bg-[#f8f5ec] p-3"><dt className="text-xs text-slate-500">Agreed</dt><dd className="mt-1 font-bold">{money(selectedRecord.agreedWage)}</dd></div>
            <div className="rounded-xl bg-[#f8f5ec] p-3"><dt className="text-xs text-slate-500">Received</dt><dd className="mt-1 font-bold">{money(selectedRecord.received)}</dd></div>
            <div className="rounded-xl bg-[#f8f5ec] p-3"><dt className="text-xs text-slate-500">Outstanding</dt><dd className="mt-1 font-bold">{money(pending)}</dd></div>
          </dl>}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Amount (₹)" type="number" min="0.01" step="0.01" value={amount} onChange={setAmount} required />
            <label className="block text-sm font-semibold">Method<select className="input mt-2" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option><option value="other">Other</option></select></label>
          </div>
          <button disabled={busy || !selectedRecord || pending === 0} className="mt-4 w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">{busy ? 'Saving…' : 'Record payment'}</button>
        </form>
        <div className="rounded-3xl bg-white p-5">
          <h3 className="font-black">Payment history ({payments.length})</h3>
          {payments.length ? <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">{payments.map(payment => {
            const record = records.find(item => item._id === String(payment.workRecordId))
            return <div key={payment._id} className="flex items-start justify-between gap-3 border-b border-[#e7ece5] pb-3 last:border-0">
              <div><p className="font-semibold">{record?.employerId?.name || 'Employer'} · {payment.paymentMethod}</p><p className="text-xs text-slate-500">{new Date(payment.paymentDate).toLocaleDateString('en-IN')}</p></div>
              <p className="font-black">{money(payment.amount)}</p>
            </div>
          })}</div> : <p className="mt-4 text-sm text-slate-500">No payments recorded yet.</p>}
        </div>
      </div>
    </>}
  </section>
}

function ProfilePage() {
  const { user, logout } = useAuth()
  const [payments, setPayments] = useState([])
  return <>
    <h1 className="text-3xl font-black">Profile</h1>
    <div className="mt-7 rounded-3xl bg-white p-6">
      <div className="flex items-center gap-4">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-[#dfeee0] text-2xl font-black text-[#176044]">{user.name[0]}</span>
        <div><p className="text-xl font-black">{user.name}</p><p className="text-slate-500"><Phone size={14} className="mr-1 inline" />{user.phone}</p></div>
      </div>
      <div className="mt-7 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#f8f5ec] p-4"><p className="text-xs text-slate-500">Language</p><p className="mt-1 font-black">{user.language === 'kn' ? 'ಕನ್ನಡ' : user.language === 'hi' ? 'हिन्दी' : 'English'}</p></div>
        <div className="rounded-2xl bg-[#f8f5ec] p-4"><p className="text-xs text-slate-500">Payments recorded</p><p className="mt-1 font-black">{payments.length}</p></div>
      </div>
      <button onClick={logout} className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 py-3 font-bold text-red-700"><LogOut size={17} />Log out</button>
    </div>
    <PaymentsPanel payments={payments} onPaymentsChange={setPayments} />
  </>
}
function App() { return <BrowserRouter><AuthProvider><Routes><Route path="/" element={<Landing />} /><Route path="/login" element={<AuthPage />} /><Route path="/register" element={<AuthPage register />} /><Route path="/app" element={<Protected><Layout><Dashboard /></Layout></Protected>} /><Route path="/history" element={<Protected><Layout><HistoryPage /></Layout></Protected>} /><Route path="/employers" element={<Protected><Layout><EmployersPage /></Layout></Protected>} /><Route path="/profile" element={<Protected><Layout><ProfilePage /></Layout></Protected>} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></AuthProvider></BrowserRouter> }
export default App
