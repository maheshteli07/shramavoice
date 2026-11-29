import { Mic } from 'lucide-react'

function App() {
  return (
    <div className="min-h-screen bg-green-50 flex flex-col items-center justify-center">
      <h1 className="text-5xl font-bold text-green-900">
        ShramaVoice
      </h1>

      <p className="mt-4 text-lg text-gray-600">
        Every voice matters. Every rupee counts.
      </p>

      <button
        aria-label="Microphone"
        className="mt-10 rounded-full bg-green-700 p-8 text-white shadow-xl"
      >
        <Mic size={48} />
      </button>

      <p className="mt-5 font-medium text-green-800">
        Voice-first wage assistant
      </p>
    </div>
  )
}

export default App