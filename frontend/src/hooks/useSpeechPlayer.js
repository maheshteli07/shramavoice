import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Reusable hook for Sarvam TTS playback with Play, Replay, Stop, and graceful error handling.
 */
export function useSpeechPlayer({ api, language, onUnauthorized, t }) {
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'playing'
  const [ttsAvailable, setTtsAvailable] = useState(true)
  const [ttsNotice, setTtsNotice] = useState('')
  const [lastText, setLastText] = useState('')
  const audioRef = useRef(null)
  const cacheRef = useRef(new Map()) // cache `${lang}:${text}` -> dataUrl
  const mountedRef = useRef(true)

  const stop = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.currentTime = 0
      } catch {
        // Ignore audio element cleanup errors
      }
      audioRef.current = null
    }
    if (mountedRef.current) {
      setStatus('idle')
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (audioRef.current) {
        try {
          audioRef.current.pause()
        } catch {
          // Ignore
        }
        audioRef.current = null
      }
    }
  }, [])

  const playDataUrl = useCallback(async (dataUrl) => {
    stop()
    const audio = new Audio(dataUrl)
    audioRef.current = audio

    audio.onended = () => {
      if (audioRef.current === audio) audioRef.current = null
      if (mountedRef.current) setStatus('idle')
    }
    audio.onerror = () => {
      if (audioRef.current === audio) audioRef.current = null
      if (mountedRef.current) {
        setStatus('idle')
        setTtsNotice(t.ttsUnavailable)
      }
    }

    setStatus('playing')
    try {
      await audio.play()
    } catch {
      // Browser autoplay policy may block play() when not directly triggered by a user gesture
      if (audioRef.current === audio) audioRef.current = null
      if (mountedRef.current) setStatus('idle')
    }
  }, [stop, t.ttsUnavailable])

  const speak = useCallback(async (text, overrideLang) => {
    const cleanText = String(text || '').trim()
    if (!cleanText) return
    const targetLang = overrideLang || language
    setLastText(cleanText)
    setTtsNotice('')

    const cacheKey = `${targetLang}:${cleanText}`
    const cached = cacheRef.current.get(cacheKey)
    if (cached) {
      await playDataUrl(cached)
      return
    }

    stop()
    setStatus('loading')
    try {
      const response = await api.post('/voice/speak', { text: cleanText, language: targetLang })
      if (!mountedRef.current) return
      const dataUrl = `data:${response.data.mimeType || 'audio/wav'};base64,${response.data.audio}`
      cacheRef.current.set(cacheKey, dataUrl)
      setTtsAvailable(true)
      await playDataUrl(dataUrl)
    } catch (err) {
      if (!mountedRef.current) return
      setStatus('idle')
      if (err?.response?.status === 401 && onUnauthorized) {
        onUnauthorized()
        return
      }
      const msg = err?.response?.data?.message || ''
      if (/SARVAM_API_KEY|key not set/i.test(msg) || err?.response?.status === 503 || !err?.response) {
        setTtsAvailable(false)
      }
      setTtsNotice(t.ttsUnavailable)
    }
  }, [api, language, onUnauthorized, playDataUrl, stop, t.ttsUnavailable])

  const replay = useCallback(() => {
    if (lastText) {
      void speak(lastText)
    }
  }, [lastText, speak])

  return {
    status,
    ttsAvailable,
    ttsNotice,
    lastText,
    speak,
    replay,
    stop,
    setTtsAvailable,
  }
}
