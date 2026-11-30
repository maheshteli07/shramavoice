import { LoaderCircle, RotateCcw, Square, Volume2 } from 'lucide-react'

export function AudioControls({ player, text, t, compact = false }) {
  const isPlaying = player.status === 'playing'
  const isLoading = player.status === 'loading'
  const hasLast = Boolean(player.lastText || text)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {text && (
          <button
            type="button"
            onClick={() => player.speak(text)}
            disabled={isLoading || !player.ttsAvailable}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-[#b8cdbb] bg-white font-bold text-[#176044] hover:bg-[#f8f5ec] disabled:opacity-50 ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'}`}
            aria-label={t.readAloud}
          >
            {isLoading ? <LoaderCircle size={14} className="animate-spin" /> : <Volume2 size={14} />}
            {isLoading ? t.loadingAudio : t.readAloud}
          </button>
        )}

        {hasLast && (
          <button
            type="button"
            onClick={() => (player.lastText ? player.replay() : player.speak(text))}
            disabled={isLoading || !player.ttsAvailable}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-[#b8cdbb] bg-white font-bold text-[#176044] hover:bg-[#f8f5ec] disabled:opacity-50 ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'}`}
            aria-label={t.replayAudio}
          >
            <RotateCcw size={14} />
            {t.replayAudio}
          </button>
        )}

        {isPlaying && (
          <button
            type="button"
            onClick={player.stop}
            className={`inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 font-bold text-red-700 hover:bg-red-100 ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'}`}
            aria-label={t.stopAudio}
          >
            <Square size={12} fill="currentColor" />
            {t.stopAudio}
          </button>
        )}
      </div>

      {player.ttsNotice && (
        <p className="text-xs text-amber-700" role="status">
          {player.ttsNotice}
        </p>
      )}
    </div>
  )
}
