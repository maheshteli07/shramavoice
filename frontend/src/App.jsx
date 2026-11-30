/* eslint-disable react-hooks/set-state-in-effect */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { AlertTriangle, BriefcaseBusiness, Check, ChevronRight, Clock3, Globe, History, Home, LoaderCircle, LogOut, Mic, MicOff, PenLine, Phone, RefreshCw, Sparkles, UserRound, Users, Wallet, X } from 'lucide-react'
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, formatTemplate, translations } from './utils/translations'
import { buildConfirmationSpeech, buildPaymentSpeech, buildQuerySpeech, buildSavedRecordSpeech, parseYesNoResponse } from './utils/speech'
import { useSpeechPlayer } from './hooks/useSpeechPlayer'
import { AudioControls } from './components/common/AudioControls'

const api = axios.create({ baseURL: '/api' })
api.interceptors.request.use(config => {
  const token = localStorage.getItem('shramavoice_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const LANGUAGE_STORAGE_KEY = 'shramavoice_language'
const isSupportedLanguage = lang => SUPPORTED_LANGUAGES.includes(lang)
const getStoredLanguage = () => {
  const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY)
  return isSupportedLanguage(stored) ? stored : null
}

const AuthContext = createContext(null)
const useAuth = () => useContext(AuthContext)

const money = n => `₹${(Number(n || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const today = () => {
  const date = new Date()
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
const isCalendarDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}
const toPaise = (value, t) => {
  const rupees = Number(value)
  if (!Number.isFinite(rupees) || rupees < 0) throw new Error(t.errValidAmount)
  const paise = Math.round(rupees * 100)
  if (!Number.isSafeInteger(paise)) throw new Error(t.errAmountTooLarge)
  return paise
}
const message = (e, fallback = 'Something went wrong. Please try again.') => e?.response?.data?.message || e?.message || fallback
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

function pickSupportedAudioMimeType() {
  const supportedTypes = [
    'audio/webm;codecs=opus',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/ogg;codecs=opus',
    'audio/wav',
  ]
  try {
    return supportedTypes.find(type => window.MediaRecorder.isTypeSupported(type))
  } catch {
    return undefined
  }
}

function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [language, setLanguageState] = useState(() => getStoredLanguage() || 'kn')

  const t = translations[language] || translations.kn

  const setLanguage = useCallback(async (nextLang) => {
    if (!isSupportedLanguage(nextLang)) return
    localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang)
    setLanguageState(nextLang)
    setUser(current => (current ? { ...current, language: nextLang } : current))

    if (localStorage.getItem('shramavoice_token')) {
      try {
        await api.patch('/auth/language', { language: nextLang })
      } catch {
        // Keep localStorage preference even if backend sync fails temporarily
      }
    }
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('shramavoice_token')
    if (!token) {
      setLoading(false)
      return
    }

    api.get('/auth/me')
      .then(response => {
        const fetchedUser = response.data.user
        const storedLang = getStoredLanguage()
        const resolvedLang = storedLang || (isSupportedLanguage(fetchedUser?.language) ? fetchedUser.language : 'kn')
        localStorage.setItem(LANGUAGE_STORAGE_KEY, resolvedLang)
        setLanguageState(resolvedLang)
        setUser({ ...fetchedUser, language: resolvedLang })
      })
      .catch(error => {
        if (error.response?.status === 401) {
          localStorage.removeItem('shramavoice_token')
        } else {
          const activeT = translations[getStoredLanguage() || 'kn'] || translations.en
          setAuthError(`${activeT.sessionRestoreError}: ${message(error, activeT.somethingWrong)}`)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  const auth = async (path, values) => {
    setAuthError('')
    const response = await api.post(path, values)
    localStorage.setItem('shramavoice_token', response.data.token)
    const loggedInUser = response.data.user
    const storedLang = getStoredLanguage()
    const resolvedLang = storedLang || (isSupportedLanguage(loggedInUser?.language) ? loggedInUser.language : 'kn')
    localStorage.setItem(LANGUAGE_STORAGE_KEY, resolvedLang)
    setLanguageState(resolvedLang)
    setUser({ ...loggedInUser, language: resolvedLang })
  }

  const logout = () => {
    localStorage.removeItem('shramavoice_token')
    setUser(null)
    setAuthError('')
  }

  return (
    <AuthContext.Provider value={{ user, loading, authError, language, setLanguage, t, login: values => auth('/auth/login', values), register: values => auth('/auth/register', values), logout }}>
      {children}
    </AuthContext.Provider>
  )
}

function LanguageSwitcher({ compact = false, disabled = false }) {
  const { language, setLanguage, t } = useAuth()
  return (
    <label className={`inline-flex items-center gap-1.5 ${compact ? 'text-xs' : 'text-sm'} font-semibold text-[#163b2d]`}>
      <Globe size={compact ? 14 : 16} className="text-[#176044]" aria-hidden="true" />
      <select
        aria-label={t.language}
        disabled={disabled}
        value={language}
        onChange={e => void setLanguage(e.target.value)}
        className={`rounded-xl border border-[#d7e1d5] bg-white font-semibold text-[#163b2d] outline-none focus:border-[#176044] disabled:opacity-60 ${compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-sm'}`}
      >
        {SUPPORTED_LANGUAGES.map(code => (
          <option key={code} value={code}>{LANGUAGE_LABELS[code]}</option>
        ))}
      </select>
    </label>
  )
}

function Loading() {
  return <div className="min-h-screen grid place-items-center bg-[#f8f5ec] text-[#176044]"><LoaderCircle className="animate-spin" /></div>
}

function Protected({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  return user ? children : <Navigate to="/login" replace />
}

function Field({ label, value, onChange, type = 'text', ...props }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input className="input mt-2" type={type} value={value} onChange={e => onChange(e.target.value)} {...props} />
    </label>
  )
}

function Modal({ title, onClose, children }) {
  const { t } = useAuth()
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/30 md:place-items-center md:p-5">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 md:rounded-3xl md:p-7">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-black">{title}</h2>
          <button onClick={onClose} aria-label={t.close} className="rounded-full p-2 hover:bg-slate-100"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Notice({ text, retry }) {
  const { t } = useAuth()
  return (
    <div className="mt-5 flex items-center justify-between rounded-2xl bg-red-50 p-4 text-sm text-red-700" role="alert">
      <span>{text}</span>
      {retry && <button onClick={retry} aria-label={t.retry}><RefreshCw size={17} /></button>}
    </div>
  )
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 text-xl font-black">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#176044] text-white"><Mic size={19} /></span>
      ShramaVoice
    </Link>
  )
}

function Landing() {
  const { user, t } = useAuth()
  if (user) return <Navigate to="/app" replace />
  return (
    <div className="min-h-screen bg-[#f8f5ec]">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <LanguageSwitcher />
        </div>
        <div className="grid flex-1 items-center gap-12 py-14 md:grid-cols-2">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#dfeee0] px-3 py-1 text-sm font-bold text-[#176044]"><Sparkles size={15} />{t.tagline}</p>
            <h1 className="max-w-xl text-5xl font-black leading-[1.05] tracking-tight md:text-7xl">{t.heroTitle}</h1>
            <p className="mt-6 max-w-lg text-lg leading-8 text-slate-600">{t.heroDesc}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="rounded-2xl bg-[#176044] px-6 py-4 font-bold text-white shadow-lg">{t.createFreeAccount} <ChevronRight className="ml-1 inline" size={18} /></Link>
              <Link to="/login" className="rounded-2xl border border-[#b8cdbb] px-6 py-4 font-bold text-[#176044]">{t.login}</Link>
            </div>
          </div>
          <div className="rounded-[2rem] bg-[#dfeee0] p-8 md:p-12">
            <div className="mx-auto max-w-sm rounded-3xl bg-white p-6 shadow-xl">
              <span className="text-sm font-bold text-slate-500">{t.dailyLedger}</span>
              <p className="mt-7 text-lg font-black text-[#176044]">{t.knowOwed}</p>
              <div className="mt-8 flex items-center gap-3 rounded-2xl bg-[#f8f5ec] p-4">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-[#176044] text-white"><Mic /></span>
                <span>
                  <b className="block">{t.speakNaturally}</b>
                  <span className="text-sm text-slate-500">“ನಾನು ಇಂದು ಕೆಲಸ ಮಾಡಿದೆ…”</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function AuthPage({ register }) {
  const { login, register: create, authError, language, setLanguage, t } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', phone: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async event => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await (register ? create({ ...form, language }) : login({ phone: form.phone, password: form.password }))
      navigate('/app')
    } catch (requestError) {
      setError(message(requestError, t.somethingWrong))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f5ec] px-5 py-8">
      <div className="mx-auto flex max-w-md items-center justify-between gap-3">
        <Logo />
        <LanguageSwitcher compact />
      </div>
      <form onSubmit={submit} className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-6 shadow-sm md:p-8">
        <h1 className="text-3xl font-black">{register ? t.startDiary : t.welcomeBack}</h1>
        <p className="mt-2 text-slate-500">{register ? t.registerSub : t.loginSub}</p>
        {authError && <Notice text={authError} />}
        {error && <Notice text={error} />}
        <div className="mt-6 space-y-4">
          {register && <Field label={t.yourName} value={form.name} onChange={value => setForm({ ...form, name: value })} required />}
          <Field label={t.phoneNumber} value={form.phone} onChange={value => setForm({ ...form, phone: value.replace(/\D/g, '').slice(0, 10) })} inputMode="numeric" required />
          <Field label={t.password} type="password" value={form.password} onChange={value => setForm({ ...form, password: value })} required />
          {register && (
            <label className="block text-sm font-semibold">
              {t.language}
              <select className="input mt-2" value={language} onChange={event => void setLanguage(event.target.value)}>
                {SUPPORTED_LANGUAGES.map(code => (
                  <option key={code} value={code}>{LANGUAGE_LABELS[code]}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <button disabled={busy} className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#176044] py-4 font-bold text-white disabled:opacity-60">
          {busy && <LoaderCircle className="animate-spin" size={18} />}
          {register ? t.register : t.login}
        </button>
        <p className="mt-6 text-center text-sm text-slate-500">
          {register ? t.alreadyHaveAccount : t.newToApp}{' '}
          <Link className="font-bold text-[#176044]" to={register ? '/login' : '/register'}>
            {register ? t.login : t.register}
          </Link>
        </p>
      </form>
    </div>
  )
}

function Layout({ children }) {
  const { user, logout, t } = useAuth()
  const location = useLocation()
  const nav = [
    { to: '/app', label: t.home, icon: Home },
    { to: '/history', label: t.history, icon: History },
    { to: '/employers', label: t.employers, icon: Users },
    { to: '/profile', label: t.profile, icon: UserRound },
  ]
  return (
    <div className="min-h-screen bg-[#f8f5ec] pb-24 text-[#163b2d] md:pb-0">
      <header className="sticky top-0 z-20 border-b border-[#dce4d8] bg-[#f8f5ec]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-5 py-4">
          <Logo />
          <div className="hidden items-center gap-2 md:flex">
            {nav.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className={`rounded-xl px-3 py-2 text-sm font-semibold ${location.pathname === to ? 'bg-[#dfeee0] text-[#176044]' : 'text-slate-600 hover:bg-white'}`}>
                <Icon size={16} className="mr-1 inline" />{label}
              </Link>
            ))}
            <LanguageSwitcher compact />
            <button onClick={logout} className="ml-1 rounded-xl p-2 text-slate-500 hover:bg-white" aria-label={t.logout}><LogOut size={18} /></button>
          </div>
          <div className="flex items-center gap-2 md:hidden">
            <LanguageSwitcher compact />
            <span className="text-sm font-bold text-[#176044]">{user.name.split(' ')[0]}</span>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-6 md:py-10">{children}</main>
      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t border-[#dce4d8] bg-white/95 px-2 py-2 shadow-lg md:hidden">
        {nav.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={`grid place-items-center gap-1 rounded-xl py-2 text-[11px] font-semibold ${location.pathname === to ? 'text-[#176044]' : 'text-slate-500'}`}>
            <Icon size={20} />{label}
          </Link>
        ))}
      </nav>
    </div>
  )
}

function Stat({ label, value, icon: Icon, accent }) {
  return (
    <div className={`rounded-2xl p-4 ${accent ? 'bg-[#176044] text-white' : 'bg-white'}`}>
      <Icon size={19} className={accent ? 'text-[#d7f0d5]' : 'text-[#176044]'} />
      <p className={`mt-4 text-xs font-semibold ${accent ? 'text-[#d7f0d5]' : 'text-slate-500'}`}>{label}</p>
      <p className="mt-1 text-xl font-black md:text-2xl">{value}</p>
    </div>
  )
}

function RecordRow({ record }) {
  const { t } = useAuth()
  const state = {
    paid: [t.paid, 'bg-[#e4f4e2] text-[#176044]'],
    partial: [t.partial, 'bg-amber-50 text-amber-700'],
    unpaid: [t.unpaid, 'bg-red-50 text-red-700'],
  }[record.status] || [t.unpaid, 'bg-red-50 text-red-700']
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4">
      <div className="min-w-0">
        <p className="truncate font-bold">{record.employerId?.name || t.employer}</p>
        <p className="mt-1 text-sm text-slate-500">
          {new Date(record.workDate).toLocaleDateString('en-IN')} · {record.hoursWorked}h{record.workType ? ` · ${record.workType}` : ''}
        </p>
      </div>
      <div className="text-right">
        <p className="font-black">{money(record.agreedWage)}</p>
        <span className={`mt-1 inline-block rounded-full px-2 py-1 text-[11px] font-bold ${state[1]}`}>{state[0]}</span>
      </div>
    </div>
  )
}

function Dashboard() {
  const { user, t } = useAuth()
  const [summary, setSummary] = useState(null)
  const [records, setRecords] = useState([])
  const [error, setError] = useState('')
  const [entry, setEntry] = useState(false)
  const [voice, setVoice] = useState(false)

  const load = useCallback(async () => {
    try {
      setError('')
      const [s, r] = await Promise.all([api.get('/dashboard/summary'), api.get('/records')])
      setSummary(s.data.summary)
      setRecords(r.data.records)
    } catch (e) {
      setError(message(e, t.somethingWrong))
    }
  }, [t.somethingWrong])

  useEffect(() => { void load() }, [load])

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#176044]">{t.greeting}, {user.name.split(' ')[0]}</p>
          <h1 className="mt-1 text-3xl font-black md:text-4xl">{t.home}</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setEntry(true)} className="rounded-xl border border-[#b8cdbb] bg-white px-4 py-3 text-sm font-bold text-[#176044]"><PenLine size={17} className="mr-1 inline" />{t.manual}</button>
          <button onClick={() => setVoice(true)} className="rounded-xl bg-[#176044] px-4 py-3 text-sm font-bold text-white"><Mic size={17} className="mr-1 inline" />{t.add}</button>
        </div>
      </div>
      {error && <Notice text={error} retry={load} />}
      {summary ? (
        <>
          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label={t.total} value={money(summary.totalAgreedWages)} icon={Wallet} />
            <Stat label={t.received} value={money(summary.totalReceived)} icon={Check} />
            <Stat label={t.pending} value={money(summary.totalPending)} icon={Clock3} accent />
            <Stat label={t.days} value={summary.workingDays} icon={BriefcaseBusiness} />
            <Stat label={t.hours} value={`${summary.totalHours}h`} icon={Clock3} />
          </div>
          <section className="mt-10">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black">{t.recent}</h2>
              <Link to="/history" className="text-sm font-bold text-[#176044]">{t.history} <ChevronRight size={16} className="inline" /></Link>
            </div>
            {records.length ? (
              <div className="space-y-3">{records.slice(0, 5).map(r => <RecordRow key={r._id} record={r} />)}</div>
            ) : (
              <div className="rounded-3xl border border-dashed border-[#b8cdbb] bg-white p-10 text-center text-slate-500">
                <BriefcaseBusiness className="mx-auto mb-3 text-[#176044]" />{t.noRecords}
              </div>
            )}
          </section>
        </>
      ) : !error && (
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[1, 2, 3, 4, 5].map(i => <div className="h-32 animate-pulse rounded-2xl bg-white" key={i} />)}
        </div>
      )}
      {entry && <WorkForm onClose={() => setEntry(false)} onSaved={() => { setEntry(false); load() }} />}
      {voice && <VoiceAssistant onClose={() => setVoice(false)} onSaved={() => { setVoice(false); load() }} />}
    </>
  )
}

function WorkForm({ onClose, onSaved, initial = {} }) {
  const { t } = useAuth()
  const [employers, setEmployers] = useState([])
  const [employersLoading, setEmployersLoading] = useState(true)
  const [form, setForm] = useState({ employerId: '', workDate: today(), hoursWorked: '', workType: '', notes: '', agreedWage: '', ...initial })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)

  useEffect(() => {
    api.get('/employers')
      .then(response => setEmployers(response.data.employers))
      .catch(requestError => setError(message(requestError, t.somethingWrong)))
      .finally(() => setEmployersLoading(false))
  }, [t.somethingWrong])

  const set = key => value => setForm(current => ({ ...current, [key]: value }))
  const submit = async event => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const hours = Number(form.hoursWorked)
      if (!form.employerId) throw new Error(t.errSelectEmployer)
      if (!isCalendarDate(form.workDate)) throw new Error(t.errValidDate)
      if (form.hoursWorked === '' || !Number.isFinite(hours) || hours < 0 || hours > 24) {
        throw new Error(t.errValidHours)
      }
      if (form.agreedWage === '') throw new Error(t.errEnterAgreedWage)
      const agreedWage = toPaise(form.agreedWage, t)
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
      setError(message(requestError, t.somethingWrong))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <Modal title={t.addWorkRecord} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice text={error} />}
        {employersLoading ? (
          <p className="text-sm text-slate-500">{t.loadingEmployers}</p>
        ) : employers.length ? (
          <label className="block text-sm font-semibold">
            {t.employer}
            <select className="input mt-2" value={form.employerId} onChange={event => set('employerId')(event.target.value)} required>
              <option value="">{t.selectEmployer}</option>
              {employers.map(employer => <option key={employer._id} value={employer._id}>{employer.name}</option>)}
            </select>
          </label>
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">{t.addEmployerFirst}</p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.date} type="date" value={form.workDate} onChange={set('workDate')} required />
          <Field label={t.hoursLabel} type="number" min="0" max="24" step="0.5" value={form.hoursWorked} onChange={set('hoursWorked')} required />
        </div>
        <Field label={t.workType} value={form.workType} onChange={set('workType')} />
        <Field label={t.agreedWageLabel} type="number" min="0" step="0.01" value={form.agreedWage} onChange={set('agreedWage')} required />
        <label className="block text-sm font-semibold">
          {t.notesLabel}
          <textarea className="input mt-2 min-h-20" value={form.notes} onChange={event => set('notes')(event.target.value)} />
        </label>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border py-3 font-bold">{t.cancel}</button>
          <button disabled={busy || employersLoading || !employers.length} className="flex-1 rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
            {busy ? t.saving : t.saveRecord}
          </button>
        </div>
      </form>
    </Modal>
  )
}

const QUERY_INTENTS = new Set([
  'GET_PENDING_WAGES',
  'GET_TOTAL_EARNINGS',
  'GET_WORKING_DAYS',
  'GET_WORK_HISTORY',
])

function VoiceAssistant({ onClose, onSaved }) {
  const { logout, language, setLanguage, t } = useAuth()
  const navigate = useNavigate()
  const [status, setStatus] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const [audioFormat, setAudioFormat] = useState('')
  const [transcriptionAvailable, setTranscriptionAvailable] = useState(true)
  const [availabilityLoading, setAvailabilityLoading] = useState(true)
  const [transcriptLanguage, setTranscriptLanguage] = useState('')
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [querySpeechText, setQuerySpeechText] = useState('')
  const [error, setError] = useState('')
  const [interpretationBusy, setInterpretationBusy] = useState(false)
  const [review, setReview] = useState(null)
  const sessionRef = useRef(null)
  const statusRef = useRef('idle')
  const timerRef = useRef(null)
  const startedAtRef = useRef(0)
  const uploadLockRef = useRef(false)
  const mountedRef = useRef(false)

  const handleProtectedRequestError = useCallback(requestError => {
    if (requestError.response?.status !== 401) return false
    logout()
    navigate('/login', { replace: true })
    return true
  }, [logout, navigate])

  const player = useSpeechPlayer({
    api,
    language,
    onUnauthorized: () => {
      logout()
      navigate('/login', { replace: true })
    },
    t,
  })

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
        const services = response.data?.services || {}
        if (services.speechToText !== 'Configured') {
          setTranscriptionAvailable(false)
          setError(t.sttUnavailable)
          updateStatus('error')
        }
        if (services.textToSpeech !== 'Configured') {
          player.setTtsAvailable(false)
        }
      })
      .catch(requestError => {
        if (!mountedRef.current) return
        setError(`${t.voiceStatusCheckFailed}: ${message(requestError, t.somethingWrong)}`)
        updateStatus('error')
      })
      .finally(() => {
        if (mountedRef.current) setAvailabilityLoading(false)
      })

    return () => {
      mountedRef.current = false
      clearTimer()
      player.stop()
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
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleTranscriptionError = requestError => {
    if (handleProtectedRequestError(requestError)) return

    const responseMessage = requestError.response?.data?.message || ''
    if (/SARVAM_API_KEY not set|key not set/i.test(responseMessage)) {
      setTranscriptionAvailable(false)
      setError(t.sttUnavailable)
    } else if (requestError.code === 'ECONNABORTED' || /timeout|timed out|aborted/i.test(responseMessage || requestError.message || '')) {
      setError(t.errSttTimeout)
    } else if (!requestError.response) {
      setError(t.errSttReach)
    } else {
      setError(responseMessage || t.errSttFailed)
    }
    updateStatus('error')
  }

  const uploadRecording = async session => {
    clearTimer()
    stopTracks(session.stream)
    if (sessionRef.current !== session || session.cancelled || !mountedRef.current) return
    sessionRef.current = null

    if (!session.chunks.length) {
      setError(t.errEmptyRecording)
      updateStatus('error')
      return
    }

    const mimeType = session.recorder.mimeType || session.mimeType
    const audioType = audioFileType(mimeType)
    if (!audioType) {
      setError(t.errMicFormat)
      updateStatus('error')
      return
    }

    const blob = new Blob(session.chunks, { type: mimeType })
    if (blob.size === 0) {
      setError(t.errEmptyRecording)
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
        setError(response.data?.message || t.errSttFailed)
        updateStatus('error')
        return
      }
      const transcript = typeof response.data?.transcript === 'string' ? response.data.transcript.trim() : ''
      if (!transcript) {
        setError(t.errNoSpeech)
        updateStatus('error')
        return
      }

      setText(transcript)
      setTranscriptLanguage(response.data.language || session.language)
      setResult(null)
      setQuerySpeechText('')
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
      setError(message(stopError, t.somethingWrong))
      updateStatus('error')
    }
  }

  const startRecording = async () => {
    if (statusRef.current === 'requesting' || statusRef.current === 'recording' || statusRef.current === 'transcribing' || interpretationBusy || !transcriptionAvailable) return
    player.stop()
    setError('')

    if (!window.isSecureContext) {
      setError(t.errMicSecure)
      updateStatus('error')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || typeof window.MediaRecorder.isTypeSupported !== 'function') {
      setError(t.errMicUnsupported)
      updateStatus('error')
      return
    }

    const mimeType = pickSupportedAudioMimeType()
    if (!mimeType || !audioFileType(mimeType)) {
      setError(t.errMicFormat)
      updateStatus('error')
      return
    }

    updateStatus('requesting')
    setElapsed(0)
    setText('')
    setTranscriptLanguage('')
    setResult(null)
    setQuerySpeechText('')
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
      if (!selectedAudioType) throw new Error(t.errMicFormat)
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
          setError(t.errSttFailed)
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
        setError(t.errMicDenied)
      } else if (recordingError.name === 'SecurityError') {
        setError(t.errMicSecurity)
      } else if (recordingError.name === 'NotFoundError' || recordingError.name === 'DevicesNotFoundError') {
        setError(t.errMicNotFound)
      } else if (recordingError.name === 'NotReadableError') {
        setError(t.errMicBusy)
      } else {
        setError(message(recordingError, t.somethingWrong))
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
    player.stop()
    setText('')
    setTranscriptLanguage('')
    setResult(null)
    setQuerySpeechText('')
    setElapsed(0)
    setError('')
    updateStatus(transcriptionAvailable ? 'idle' : 'error')
  }

  const interpret = async () => {
    if (!text.trim() || interpretationBusy || statusRef.current === 'recording' || statusRef.current === 'requesting' || statusRef.current === 'transcribing') return
    player.stop()
    setInterpretationBusy(true)
    setError('')
    setQuerySpeechText('')
    try {
      const response = await api.post('/voice/interpret', { text: text.trim(), language })
      const interpreted = response.data.result
      setResult(interpreted)

      if (QUERY_INTENTS.has(interpreted.intent)) {
        const [summaryRes, recordsRes] = await Promise.all([
          api.get('/dashboard/summary'),
          interpreted.intent === 'GET_WORK_HISTORY' ? api.get('/records') : Promise.resolve({ data: { records: [] } }),
        ])
        const accurateText = buildQuerySpeech({
          intent: interpreted.intent,
          language,
          summary: summaryRes.data.summary,
          records: recordsRes.data.records,
        })
        setQuerySpeechText(accurateText)
        if (accurateText && player.ttsAvailable) {
          void player.speak(accurateText, language)
        }
      } else if (interpreted.intent !== 'ADD_WORK_RECORD' && interpreted.response && player.ttsAvailable) {
        void player.speak(interpreted.response, language)
      }
    } catch (requestError) {
      if (!handleProtectedRequestError(requestError)) setError(message(requestError, t.somethingWrong))
    } finally {
      setInterpretationBusy(false)
    }
  }

  const reviewRecord = () => {
    if (!result) return
    if (result.intent !== 'ADD_WORK_RECORD') {
      setError(result.response || t.somethingWrong)
      return
    }
    player.stop()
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

  if (review) {
    return (
      <ConfirmationCard
        initial={review}
        onClose={onClose}
        onSaved={onSaved}
        transcript={text}
        transcriptionAvailable={transcriptionAvailable}
        ttsAvailable={player.ttsAvailable}
      />
    )
  }

  const statusMessage = {
    idle: t.idlePrompt,
    requesting: t.requestingMic,
    recording: formatTemplate(t.recordingProgress, { time: formatDuration(elapsed) }),
    transcribing: t.transcribingAudio,
    ready: t.transcriptReady,
    error: t.recordingUnavailable,
  }[status]
  const recordingInProgress = status === 'recording'
  const controlsDisabled = status === 'requesting' || status === 'transcribing' || interpretationBusy
  const displayResponseText = querySpeechText || result?.response || ''

  return (
    <Modal title={t.voiceAssistant} onClose={onClose}>
      <div className="text-center">
        <label className="mx-auto block max-w-xs text-left text-sm font-semibold">
          {t.language}
          <select
            className="input mt-2"
            value={language}
            onChange={event => {
              void setLanguage(event.target.value)
              player.stop()
              setText('')
              setTranscriptLanguage('')
              setResult(null)
              setQuerySpeechText('')
              updateStatus(transcriptionAvailable ? 'idle' : 'error')
            }}
            disabled={recordingInProgress || controlsDisabled}
          >
            {SUPPORTED_LANGUAGES.map(code => (
              <option key={code} value={code}>{LANGUAGE_LABELS[code]}</option>
            ))}
          </select>
        </label>

        <button
          onClick={recordingInProgress ? stopRecording : startRecording}
          disabled={controlsDisabled || availabilityLoading || !transcriptionAvailable}
          className={`mx-auto my-6 grid h-28 w-28 place-items-center rounded-full text-white shadow-xl disabled:cursor-not-allowed disabled:opacity-60 ${recordingInProgress ? 'animate-pulse bg-red-600' : 'bg-[#176044]'}`}
          aria-label={recordingInProgress ? t.cancelRecording : status === 'requesting' ? t.requestingMic : t.add}
        >
          {recordingInProgress ? <MicOff size={38} /> : status === 'requesting' || status === 'transcribing' ? <LoaderCircle className="animate-spin" size={38} /> : <Mic size={38} />}
        </button>

        <p className="text-sm font-semibold text-[#176044]" role="status" aria-live="polite">{statusMessage}</p>
        {recordingInProgress && (
          <div className="mt-4 flex h-8 items-center justify-center gap-1" role="img" aria-label={t.listening}>
            {[0, 1, 2, 3, 4, 5, 6].map(index => (
              <span key={index} className="w-1 rounded-full bg-[#176044] animate-pulse" style={{ height: `${12 + (index % 3) * 7}px`, animationDelay: `${index * 80}ms` }} />
            ))}
          </div>
        )}
        {audioFormat && <p className="mt-2 text-xs text-slate-500">{t.recordingFormat}: {audioFormat}</p>}
        {status === 'recording' && <button onClick={cancelRecording} className="mt-4 rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-700">{t.cancelRecording}</button>}
        {availabilityLoading && <p className="mt-2 text-xs text-slate-500">{t.checkingVoice}</p>}
      </div>

      {error && <Notice text={error} />}

      <label className="mt-5 block text-sm font-semibold">
        {transcriptLanguage ? formatTemplate(t.transcriptEditLabel, { lang: transcriptLanguage }) : t.transcriptOrMessage}
        <textarea className="input mt-2 min-h-28" placeholder={t.typePlaceholder} value={text} onChange={event => setText(event.target.value)} disabled={recordingInProgress || controlsDisabled} />
      </label>

      {(status === 'ready' || (status === 'error' && transcriptionAvailable)) && (
        <button onClick={recordAgain} disabled={controlsDisabled || !transcriptionAvailable} className="mt-3 w-full rounded-xl border border-[#b8cdbb] py-3 font-bold text-[#176044] disabled:opacity-60">{t.recordAgain}</button>
      )}
      <button onClick={interpret} disabled={!text.trim() || controlsDisabled || recordingInProgress} className="mt-3 w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
        {interpretationBusy ? t.understanding : t.continueBtn}
      </button>

      {result && (
        <div className="mt-5 space-y-3 rounded-2xl bg-[#f8f5ec] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#dfeee0] px-2 py-1 text-xs font-bold text-[#176044]">{result.intent}</span>
          </div>
          <p className="text-sm font-medium">{displayResponseText}</p>
          <AudioControls player={player} text={displayResponseText} t={t} compact />
          {result.intent === 'ADD_WORK_RECORD' && (
            <button disabled={interpretationBusy} onClick={reviewRecord} className="w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
              {t.reviewAndSave}
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}

function ConfirmationCard({ initial, onClose, onSaved, transcript, transcriptionAvailable = true, ttsAvailable = true }) {
  const { logout, language, t } = useAuth()
  const navigate = useNavigate()
  const [employers, setEmployers] = useState([])
  const [employersLoading, setEmployersLoading] = useState(true)
  const [form, setForm] = useState({
    employerId: '',
    newEmployerName: initial.employerName || '',
    employerMode: 'existing',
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
  const [voiceNotice, setVoiceNotice] = useState('')
  const [saved, setSaved] = useState(null)
  const [showNewEmployerConfirm, setShowNewEmployerConfirm] = useState(false)
  const [needsRenewedConfirmation, setNeedsRenewedConfirmation] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [voiceProcessing, setVoiceProcessing] = useState(false)

  const idempotencyKeyRef = useRef(generateIdempotencyKey())
  const submitting = useRef(false)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const initialReadRef = useRef(false)

  const player = useSpeechPlayer({
    api,
    language,
    onUnauthorized: () => {
      logout()
      navigate('/login', { replace: true })
    },
    t,
  })

  useEffect(() => {
    if (!ttsAvailable) player.setTtsAvailable(false)
  }, [ttsAvailable]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.get('/employers')
      .then(response => {
        const list = response.data.employers
        setEmployers(list)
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
      .catch(requestError => setError(message(requestError, t.somethingWrong)))
      .finally(() => setEmployersLoading(false))
  }, [initial.employerName, t.somethingWrong])

  useEffect(() => {
    return () => {
      player.stop()
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try { recorderRef.current.stop() } catch { /* ignore */ }
      }
      stopTracks(streamRef.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const set = key => value => setForm(current => ({ ...current, [key]: value }))

  const computedAgreedPaise = (() => { try { return form.agreedWage === '' ? 0 : toPaise(form.agreedWage, t) } catch { return 0 } })()
  const computedReceivedPaise = (() => { try { return form.receivedWage === '' ? null : toPaise(form.receivedWage, t) } catch { return null } })()
  const computedPending = computedReceivedPaise !== null ? Math.max(0, computedAgreedPaise - computedReceivedPaise) : null

  const activeEmployerName = form.employerMode === 'existing'
    ? (employers.find(e => e._id === form.employerId)?.name || initial.employerName || '')
    : form.newEmployerName.trim()

  const confirmationSpeechText = buildConfirmationSpeech({
    language,
    employerName: activeEmployerName,
    workDate: form.workDate,
    hoursWorked: form.hoursWorked === '' ? 0 : form.hoursWorked,
    agreedPaise: computedAgreedPaise,
    receivedPaise: computedReceivedPaise,
    pendingPaise: computedPending,
  })

  // Auto-read confirmation summary once employers finish loading
  useEffect(() => {
    if (!employersLoading && !initialReadRef.current && !saved) {
      initialReadRef.current = true
      if (ttsAvailable) {
        void player.speak(confirmationSpeechText, language)
      }
    }
  }, [employersLoading]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (submitting.current) return
    player.stop()
    submitting.current = true
    setBusy(true)
    setError('')
    setVoiceNotice('')

    try {
      if (form.employerMode === 'existing' && !form.employerId) throw new Error(t.errSelectEmployer)
      if (form.employerMode === 'new' && !form.newEmployerName.trim()) throw new Error(t.errNewEmployerName)
      if (!isCalendarDate(form.workDate)) throw new Error(t.errValidDate)
      const hours = Number(form.hoursWorked)
      if (form.hoursWorked === '' || !Number.isFinite(hours) || hours < 0 || hours > 24) {
        throw new Error(t.errValidHours)
      }
      if (form.agreedWage === '') throw new Error(t.errEnterAgreedWage)
      const agreedWage = toPaise(form.agreedWage, t)
      let receivedWage
      if (form.receivedWage !== '' && form.receivedWage !== null && form.receivedWage !== undefined) {
        receivedWage = toPaise(form.receivedWage, t)
        if (receivedWage > agreedWage) throw new Error(t.errReceivedExceedsAgreed)
      }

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
        setError(t.duplicateSavedNotice)
      }

      setNeedsRenewedConfirmation(false)
      setSaved(response.data)

      const rec = response.data.record
      const savedSpeech = buildSavedRecordSpeech({
        language,
        employerName: response.data.employer?.name || activeEmployerName,
        agreedPaise: rec.agreedWage,
        receivedPaise: rec.received,
        pendingPaise: rec.pending,
      })
      if (ttsAvailable) {
        void player.speak(savedSpeech, language)
      }
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setError(message(requestError, t.somethingWrong))
      if (!requestError.response?.data?.duplicate) {
        idempotencyKeyRef.current = generateIdempotencyKey()
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const processVoiceConfirmationOrCorrection = async (blob, mimeType) => {
    setVoiceProcessing(true)
    setError('')
    setVoiceNotice('')
    try {
      const audioType = audioFileType(mimeType)
      if (!audioType || blob.size === 0) {
        setError(t.errEmptyRecording)
        return
      }

      const formData = new FormData()
      formData.append('audio', blob, `confirm-voice-${Date.now()}.${audioType.extension}`)
      formData.append('language', language)

      const sttRes = await api.post('/voice/transcribe', formData)
      const spoken = typeof sttRes.data?.transcript === 'string' ? sttRes.data.transcript.trim() : ''
      if (!spoken) {
        setError(t.errNoSpeech)
        return
      }

      const decision = parseYesNoResponse(spoken)
      if (decision === 'yes') {
        // Explicit yes triggers save (if new employer requires second confirmation, submit() handles it)
        setNeedsRenewedConfirmation(false)
        await submit()
        return
      }
      if (decision === 'no') {
        onClose()
        return
      }

      // Not a standalone yes/no — interpret as a spoken correction
      const interpretRes = await api.post('/voice/interpret', { text: spoken, language })
      const extracted = interpretRes.data?.result

      if (!extracted || extracted.intent === 'UNKNOWN') {
        setVoiceNotice(t.ambiguousVoiceNotice)
        return
      }

      const updatedFields = []
      let financialChanged = false
      const nextForm = { ...form }

      if (extracted.agreedWage !== null && extracted.agreedWage !== undefined) {
        nextForm.agreedWage = extracted.agreedWage
        updatedFields.push(t.agreedShort)
        financialChanged = true
      }
      if (extracted.receivedWage !== null && extracted.receivedWage !== undefined) {
        nextForm.receivedWage = extracted.receivedWage
        updatedFields.push(t.receivedShort)
        financialChanged = true
      }
      if (extracted.hoursWorked !== null && extracted.hoursWorked !== undefined) {
        nextForm.hoursWorked = extracted.hoursWorked
        updatedFields.push(t.hoursLabel)
      }
      if (extracted.workDate) {
        nextForm.workDate = extracted.workDate
        updatedFields.push(t.date)
      }
      if (extracted.workType) {
        nextForm.workType = extracted.workType
        updatedFields.push(t.workType)
      }
      if (extracted.employerName) {
        const lower = extracted.employerName.toLocaleLowerCase()
        const matches = employers.filter(e =>
          e.name.toLocaleLowerCase().includes(lower) || lower.includes(e.name.toLocaleLowerCase())
        )
        if (matches.length === 1) {
          nextForm.employerMode = 'existing'
          nextForm.employerId = matches[0]._id
        } else {
          nextForm.employerMode = 'new'
          nextForm.newEmployerName = extracted.employerName
        }
        updatedFields.push(t.employer)
      }

      if (!updatedFields.length) {
        setVoiceNotice(t.ambiguousVoiceNotice)
        return
      }

      setForm(nextForm)
      setShowNewEmployerConfirm(false)
      if (financialChanged) {
        setNeedsRenewedConfirmation(true)
      }
      setVoiceNotice(formatTemplate(t.correctionApplied, { fields: updatedFields.join(', ') }))

      // Read back the updated summary aloud
      const nextAgreed = (() => { try { return nextForm.agreedWage === '' ? 0 : toPaise(nextForm.agreedWage, t) } catch { return 0 } })()
      const nextReceived = (() => { try { return nextForm.receivedWage === '' ? null : toPaise(nextForm.receivedWage, t) } catch { return null } })()
      const nextPending = nextReceived !== null ? Math.max(0, nextAgreed - nextReceived) : null
      const nextEmpName = nextForm.employerMode === 'existing'
        ? (employers.find(e => e._id === nextForm.employerId)?.name || activeEmployerName)
        : nextForm.newEmployerName.trim()

      const updatedSpeech = buildConfirmationSpeech({
        language,
        employerName: nextEmpName,
        workDate: nextForm.workDate,
        hoursWorked: nextForm.hoursWorked === '' ? 0 : nextForm.hoursWorked,
        agreedPaise: nextAgreed,
        receivedPaise: nextReceived,
        pendingPaise: nextPending,
      })
      if (ttsAvailable) {
        void player.speak(updatedSpeech, language)
      }
    } catch (err) {
      if (err?.response?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setError(message(err, t.somethingWrong))
    } finally {
      setVoiceProcessing(false)
    }
  }

  const toggleVoiceConfirm = async () => {
    if (voiceListening) {
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop()
      }
      setVoiceListening(false)
      return
    }

    if (!transcriptionAvailable || voiceProcessing || busy) return
    player.stop()
    setError('')
    setVoiceNotice('')

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError(t.errMicUnsupported)
      return
    }

    const mimeType = pickSupportedAudioMimeType()
    if (!mimeType) {
      setError(t.errMicFormat)
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const chunks = []
      const recorder = new window.MediaRecorder(stream, { mimeType })
      recorderRef.current = recorder

      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }
      recorder.onstop = () => {
        stopTracks(stream)
        streamRef.current = null
        recorderRef.current = null
        setVoiceListening(false)
        const recMime = recorder.mimeType || mimeType
        const blob = new Blob(chunks, { type: recMime })
        void processVoiceConfirmationOrCorrection(blob, recMime)
      }
      recorder.start(250)
      setVoiceListening(true)
    } catch (err) {
      setError(message(err, t.errMicDenied))
      setVoiceListening(false)
    }
  }

  if (saved) {
    const rec = saved.record
    const savedSpeech = buildSavedRecordSpeech({
      language,
      employerName: saved.employer?.name || activeEmployerName,
      agreedPaise: rec.agreedWage,
      receivedPaise: rec.received,
      pendingPaise: rec.pending,
    })
    return (
      <Modal title={t.workRecordSaved} onClose={() => { player.stop(); onSaved(); onClose() }}>
        <div className="space-y-3">
          {saved.duplicate && (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
              <AlertTriangle size={16} />{t.duplicateSavedNotice}
            </div>
          )}
          <div className="rounded-2xl bg-[#e4f4e2] p-4 text-center">
            <Check className="mx-auto text-[#176044]" size={32} />
            <p className="mt-2 font-bold text-[#176044]">{t.recordConfirmedSaved}</p>
          </div>
          <div className="space-y-2 rounded-2xl bg-[#f8f5ec] p-4 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">{t.employer}</span><span className="font-bold">{saved.employer?.name || t.unknown}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">{t.date}</span><span className="font-bold">{new Date(rec.workDate).toLocaleDateString('en-IN')}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">{t.hoursLabel}</span><span className="font-bold">{rec.hoursWorked}h</span></div>
            {rec.workType && <div className="flex justify-between"><span className="text-slate-500">{t.workType}</span><span className="font-bold">{rec.workType}</span></div>}
            <div className="flex justify-between"><span className="text-slate-500">{t.agreedShort}</span><span className="font-bold">{money(rec.agreedWage)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">{t.receivedShort}</span><span className="font-bold">{money(rec.received)}</span></div>
            <div className="flex justify-between font-bold"><span className="text-[#176044]">{t.pendingShort}</span><span className="text-[#176044]">{money(rec.pending)}</span></div>
            <div className="flex justify-between">
              <span className="text-slate-500">{t.statusLabel}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${rec.status === 'paid' ? 'bg-[#e4f4e2] text-[#176044]' : rec.status === 'partial' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'}`}>
                {rec.status === 'paid' ? t.paid : rec.status === 'partial' ? t.partial : t.unpaid}
              </span>
            </div>
          </div>
          <AudioControls player={player} text={savedSpeech} t={t} compact />
          <button onClick={() => { player.stop(); onSaved(); onClose() }} className="w-full rounded-xl bg-[#176044] py-3 font-bold text-white">{t.doneRefresh}</button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title={t.confirmWorkRecord} onClose={() => { player.stop(); onClose() }}>
      <div className="space-y-4">
        {error && <Notice text={error} />}

        {needsRenewedConfirmation && (
          <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800" role="status">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{t.renewedConfirmRequired}</span>
          </div>
        )}

        {voiceNotice && (
          <div className="rounded-xl bg-[#dfeee0] p-3 text-sm font-medium text-[#176044]" role="status">
            {voiceNotice}
          </div>
        )}

        {/* Spoken summary + Voice confirmation / correction controls */}
        <div className="space-y-2 rounded-2xl bg-[#f8f5ec] p-3.5">
          <AudioControls player={player} text={confirmationSpeechText} t={t} compact />
          {transcriptionAvailable && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => void toggleVoiceConfirm()}
                disabled={busy || voiceProcessing}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold ${voiceListening ? 'animate-pulse bg-red-600 text-white' : 'border border-[#176044] bg-white text-[#176044]'} disabled:opacity-50`}
              >
                {voiceProcessing ? <LoaderCircle size={14} className="animate-spin" /> : voiceListening ? <MicOff size={14} /> : <Mic size={14} />}
                {voiceProcessing ? t.transcribingAudio : voiceListening ? t.stopAndProcess : t.speakConfirmOrCorrection}
              </button>
              <p className="mt-1.5 text-[11px] text-slate-500">{t.voiceConfirmPrompt}</p>
            </div>
          )}
        </div>

        {/* Employer selection */}
        {employersLoading ? (
          <p className="text-sm text-slate-500">{t.loadingEmployers}</p>
        ) : (
          <>
            <div className="flex gap-2">
              <button type="button" onClick={() => { set('employerMode')('existing'); setShowNewEmployerConfirm(false) }} className={`flex-1 rounded-xl py-2 text-sm font-bold ${form.employerMode === 'existing' ? 'bg-[#176044] text-white' : 'border border-[#b8cdbb] text-[#176044]'}`}>{t.existingEmployer}</button>
              <button type="button" onClick={() => { set('employerMode')('new'); setShowNewEmployerConfirm(false) }} className={`flex-1 rounded-xl py-2 text-sm font-bold ${form.employerMode === 'new' ? 'bg-[#176044] text-white' : 'border border-[#b8cdbb] text-[#176044]'}`}>{t.newEmployer}</button>
            </div>
            {form.employerMode === 'existing' ? (
              employers.length ? (
                <label className="block text-sm font-semibold">
                  {t.employer}
                  <select className="input mt-2" value={form.employerId} onChange={event => set('employerId')(event.target.value)}>
                    <option value="">{t.selectEmployer}</option>
                    {employers.map(employer => <option key={employer._id} value={employer._id}>{employer.name}</option>)}
                  </select>
                </label>
              ) : (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">{t.noEmployersSwitch}</p>
              )
            ) : (
              <>
                <Field label={t.newEmployerName} value={form.newEmployerName} onChange={set('newEmployerName')} required />
                {showNewEmployerConfirm && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                    <AlertTriangle size={16} className="shrink-0" />
                    <span>{formatTemplate(t.newEmployerConfirmPrompt, { name: form.newEmployerName.trim() })}</span>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* Work details */}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.date} type="date" value={form.workDate} onChange={set('workDate')} required />
          <Field label={t.hoursLabel} type="number" min="0" max="24" step="0.5" value={form.hoursWorked} onChange={set('hoursWorked')} required />
        </div>
        <Field label={t.workType} value={form.workType} onChange={set('workType')} />

        {/* Financial details */}
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t.agreedWageLabel}
            type="number"
            min="0"
            step="0.01"
            value={form.agreedWage}
            onChange={v => { set('agreedWage')(v); setShowNewEmployerConfirm(false); setNeedsRenewedConfirmation(true) }}
            required
          />
          <Field
            label={t.receivedWageLabel}
            type="number"
            min="0"
            step="0.01"
            value={form.receivedWage}
            onChange={v => { set('receivedWage')(v); setShowNewEmployerConfirm(false); setNeedsRenewedConfirmation(true) }}
            placeholder={t.leaveBlankUnknown}
          />
        </div>

        {computedReceivedPaise !== null && (
          <label className="block text-sm font-semibold">
            {t.paymentMethod}
            <select className="input mt-2" value={form.paymentMethod} onChange={event => set('paymentMethod')(event.target.value)}>
              <option value="cash">{t.methodCash}</option>
              <option value="upi">{t.methodUpi}</option>
              <option value="bank">{t.methodBank}</option>
              <option value="other">{t.methodOther}</option>
            </select>
          </label>
        )}

        {/* Pending wage display */}
        <div className="rounded-2xl bg-[#f8f5ec] p-4">
          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <div><p className="text-xs text-slate-500">{t.agreedShort}</p><p className="mt-1 font-black">{form.agreedWage !== '' ? money(computedAgreedPaise) : '—'}</p></div>
            <div><p className="text-xs text-slate-500">{t.receivedShort}</p><p className="mt-1 font-black">{computedReceivedPaise !== null ? money(computedReceivedPaise) : <span className="text-slate-400">{t.notSpecified}</span>}</p></div>
            <div><p className="text-xs text-slate-500">{t.pendingShort}</p><p className="mt-1 font-black text-[#176044]">{computedPending !== null ? money(computedPending) : <span className="text-slate-400">—</span>}</p></div>
          </div>
        </div>

        <label className="block text-sm font-semibold">
          {t.notesLabel}
          <textarea className="input mt-2 min-h-20" value={form.notes} onChange={event => set('notes')(event.target.value)} />
        </label>

        {/* Action buttons */}
        <div className="flex gap-3">
          <button type="button" onClick={() => { player.stop(); onClose() }} className="flex-1 rounded-xl border py-3 font-bold">{t.cancel}</button>
          <button type="button" onClick={() => { setNeedsRenewedConfirmation(false); void submit() }} disabled={busy || employersLoading} className="flex-1 rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
            {busy ? <><LoaderCircle className="mr-1 inline animate-spin" size={16} />{t.saving}</> : t.confirmAndSave}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function HistoryPage() {
  const { t } = useAuth()
  const [records, setRecords] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    api.get('/records')
      .then(r => setRecords(r.data.records))
      .catch(e => setError(message(e, t.somethingWrong)))
  }, [t.somethingWrong])
  return (
    <>
      <h1 className="text-3xl font-black">{t.workHistory}</h1>
      <p className="mt-2 text-slate-500">{t.workHistorySub}</p>
      {error && <Notice text={error} />}
      {records.length ? (
        <div className="mt-7 space-y-3">{records.map(r => <RecordRow key={r._id} record={r} />)}</div>
      ) : !error && (
        <p className="mt-12 text-center text-slate-500">{t.noRecords}</p>
      )}
    </>
  )
}

function EmployersPage() {
  const { t } = useAuth()
  const emptyForm = { name: '', phone: '', location: '', occupation: '' }
  const fieldLabels = {
    name: t.fieldName,
    phone: t.fieldPhone,
    location: t.fieldLocation,
    occupation: t.fieldOccupation,
  }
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
      setError(message(requestError, t.somethingWrong))
    } finally {
      setLoading(false)
    }
  }, [t.somethingWrong])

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
        setSuccess(t.employerUpdated)
      } else {
        await api.post('/employers', form)
        setSuccess(t.employerAdded)
      }
      setEditingId('')
      setForm(emptyForm)
      await load()
    } catch (requestError) {
      setError(message(requestError, t.somethingWrong))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="text-3xl font-black">{t.employersTitle}</h1>
      <p className="mt-2 text-slate-500">{t.employersSub}</p>
      {error && <Notice text={error} />}
      {success && <p role="status" className="mt-5 rounded-2xl bg-[#e4f4e2] p-4 text-sm text-[#176044]">{success}</p>}
      <div className="mt-7 grid gap-6 md:grid-cols-[1fr_1.3fr]">
        <form onSubmit={submit} className="rounded-3xl bg-white p-5">
          <h2 className="font-black">{editingId ? t.editEmployer : t.addEmployer}</h2>
          <div className="mt-4 space-y-3">
            {Object.keys(form).map(key => (
              <Field key={key} label={fieldLabels[key]} value={form[key]} onChange={value => setForm(current => ({ ...current, [key]: value }))} required={key === 'name'} />
            ))}
            <div className="flex gap-2">
              {editingId && <button type="button" onClick={cancelEdit} className="flex-1 rounded-xl border py-3 font-bold">{t.cancel}</button>}
              <button disabled={busy} className="w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
                {busy ? t.saving : editingId ? t.updateEmployer : t.saveEmployer}
              </button>
            </div>
          </div>
        </form>
        <div className="space-y-3">
          {loading ? (
            <p className="rounded-2xl bg-white p-8 text-center text-slate-500">{t.loadingEmployers}</p>
          ) : items.map(employer => (
            <div key={employer._id} className="flex items-start justify-between gap-3 rounded-2xl bg-white p-4">
              <div>
                <p className="font-bold">{employer.name}</p>
                <p className="mt-1 text-sm text-slate-500">{[employer.occupation, employer.location, employer.phone].filter(Boolean).join(' · ') || t.noExtraDetails}</p>
              </div>
              <button type="button" onClick={() => edit(employer)} className="rounded-lg border px-3 py-2 text-sm font-bold text-[#176044]">{t.edit}</button>
            </div>
          ))}
          {!loading && !items.length && !error && (
            <div className="rounded-2xl border border-dashed border-[#b8cdbb] p-8 text-center text-slate-500">{t.noEmployersYet}</div>
          )}
        </div>
      </div>
    </>
  )
}

function PaymentsPanel({ payments, onPaymentsChange }) {
  const { logout, language, t } = useAuth()
  const navigate = useNavigate()
  const [records, setRecords] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [spokenConfirmation, setSpokenConfirmation] = useState('')
  const submitting = useRef(false)

  const player = useSpeechPlayer({
    api,
    language,
    onUnauthorized: () => {
      logout()
      navigate('/login', { replace: true })
    },
    t,
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [recordResponse, paymentResponse] = await Promise.all([api.get('/records'), api.get('/payments')])
      setRecords(recordResponse.data.records)
      onPaymentsChange(paymentResponse.data.payments)
      setError('')
    } catch (requestError) {
      setError(message(requestError, t.somethingWrong))
    } finally {
      setLoading(false)
    }
  }, [onPaymentsChange, t.somethingWrong])

  useEffect(() => { void load() }, [load])

  const selectedRecord = records.find(record => record._id === selectedId)
  const pending = selectedRecord?.pending ?? 0

  const methodLabels = {
    cash: t.methodCash,
    upi: t.methodUpi,
    bank: t.methodBank,
    other: t.methodOther,
  }

  const submit = async event => {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    setSuccess('')
    setSpokenConfirmation('')
    try {
      if (!selectedRecord) throw new Error(t.errSelectWorkRecord)
      const paise = toPaise(amount, t)
      if (paise === 0) throw new Error(t.errPaymentZero)
      if (paise > pending) throw new Error(formatTemplate(t.errPaymentExceeds, { amount: money(pending) }))

      const response = await api.post('/payments', { workRecordId: selectedId, amount: paise, paymentMethod })
      const nextPending = response.data.pending ?? Math.max(0, pending - paise)
      const speech = buildPaymentSpeech({
        language,
        employerName: selectedRecord.employerId?.name || t.employer,
        amountPaise: paise,
        pendingPaise: nextPending,
      })

      setAmount('')
      setSuccess(t.paymentRecorded)
      setSpokenConfirmation(speech)
      if (player.ttsAvailable) {
        void player.speak(speech, language)
      }
      await load()
    } catch (requestError) {
      setError(message(requestError, t.somethingWrong))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <section className="mt-8">
      <h2 className="text-xl font-black">{t.paymentsTitle}</h2>
      {error && <Notice text={error} />}
      {success && (
        <div role="status" className="mt-4 space-y-2 rounded-2xl bg-[#e4f4e2] p-4 text-sm text-[#176044]">
          <p className="font-bold">{success}</p>
          {spokenConfirmation && (
            <>
              <p>{spokenConfirmation}</p>
              <AudioControls player={player} text={spokenConfirmation} t={t} compact />
            </>
          )}
        </div>
      )}
      {loading ? (
        <p className="mt-4 rounded-2xl bg-white p-5 text-slate-500">{t.loadingPayments}</p>
      ) : (
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <form onSubmit={submit} className="rounded-3xl bg-white p-5">
            <h3 className="font-black">{t.recordPayment}</h3>
            {records.length ? (
              <label className="mt-4 block text-sm font-semibold">
                {t.workRecordLabel}
                <select className="input mt-2" value={selectedId} onChange={event => { setSelectedId(event.target.value); setSuccess(''); setError(''); setSpokenConfirmation('') }} required>
                  <option value="">{t.selectWorkRecord}</option>
                  {records.map(record => (
                    <option key={record._id} value={record._id}>
                      {record.employerId?.name || t.employer} · {new Date(record.workDate).toLocaleDateString('en-IN')} · {money(record.agreedWage)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="mt-3 text-sm text-slate-500">{t.createRecordBeforePayment}</p>
            )}
            {selectedRecord && (
              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <div className="rounded-xl bg-[#f8f5ec] p-3"><dt className="text-xs text-slate-500">{t.agreedShort}</dt><dd className="mt-1 font-bold">{money(selectedRecord.agreedWage)}</dd></div>
                <div className="rounded-xl bg-[#f8f5ec] p-3"><dt className="text-xs text-slate-500">{t.receivedShort}</dt><dd className="mt-1 font-bold">{money(selectedRecord.received)}</dd></div>
                <div className="rounded-xl bg-[#f8f5ec] p-3"><dt className="text-xs text-slate-500">{t.outstanding}</dt><dd className="mt-1 font-bold">{money(pending)}</dd></div>
              </dl>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Field label={t.amountLabel} type="number" min="0.01" step="0.01" value={amount} onChange={setAmount} required />
              <label className="block text-sm font-semibold">
                {t.methodLabel}
                <select className="input mt-2" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}>
                  <option value="cash">{t.methodCash}</option>
                  <option value="upi">{t.methodUpi}</option>
                  <option value="bank">{t.methodBank}</option>
                  <option value="other">{t.methodOther}</option>
                </select>
              </label>
            </div>
            <button disabled={busy || !selectedRecord || pending === 0} className="mt-4 w-full rounded-xl bg-[#176044] py-3 font-bold text-white disabled:opacity-60">
              {busy ? t.saving : t.recordPaymentBtn}
            </button>
          </form>
          <div className="rounded-3xl bg-white p-5">
            <h3 className="font-black">{t.paymentHistory} ({payments.length})</h3>
            {payments.length ? (
              <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                {payments.map(payment => {
                  const record = records.find(item => item._id === String(payment.workRecordId))
                  return (
                    <div key={payment._id} className="flex items-start justify-between gap-3 border-b border-[#e7ece5] pb-3 last:border-0">
                      <div>
                        <p className="font-semibold">{record?.employerId?.name || t.employer} · {methodLabels[payment.paymentMethod] || payment.paymentMethod}</p>
                        <p className="text-xs text-slate-500">{new Date(payment.paymentDate).toLocaleDateString('en-IN')}</p>
                      </div>
                      <p className="font-black">{money(payment.amount)}</p>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">{t.noPaymentsYet}</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function ProfilePage() {
  const { user, logout, language, setLanguage, t } = useAuth()
  const [payments, setPayments] = useState([])
  return (
    <>
      <h1 className="text-3xl font-black">{t.profile}</h1>
      <div className="mt-7 rounded-3xl bg-white p-6">
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-[#dfeee0] text-2xl font-black text-[#176044]">{user.name[0]}</span>
          <div>
            <p className="text-xl font-black">{user.name}</p>
            <p className="text-slate-500"><Phone size={14} className="mr-1 inline" />{user.phone}</p>
          </div>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#f8f5ec] p-4">
            <p className="text-xs text-slate-500">{t.language}</p>
            <select
              aria-label={t.language}
              className="mt-1 w-full rounded-lg border border-[#d7e1d5] bg-white px-2 py-1.5 font-black text-[#163b2d]"
              value={language}
              onChange={e => void setLanguage(e.target.value)}
            >
              {SUPPORTED_LANGUAGES.map(code => (
                <option key={code} value={code}>{LANGUAGE_LABELS[code]}</option>
              ))}
            </select>
          </div>
          <div className="rounded-2xl bg-[#f8f5ec] p-4">
            <p className="text-xs text-slate-500">{t.paymentsRecordedCount}</p>
            <p className="mt-1 font-black">{payments.length}</p>
          </div>
        </div>
        <button onClick={logout} className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 py-3 font-bold text-red-700"><LogOut size={17} />{t.logout}</button>
      </div>
      <PaymentsPanel payments={payments} onPaymentsChange={setPayments} />
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage register />} />
          <Route path="/app" element={<Protected><Layout><Dashboard /></Layout></Protected>} />
          <Route path="/history" element={<Protected><Layout><HistoryPage /></Layout></Protected>} />
          <Route path="/employers" element={<Protected><Layout><EmployersPage /></Layout></Protected>} />
          <Route path="/profile" element={<Protected><Layout><ProfilePage /></Layout></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
