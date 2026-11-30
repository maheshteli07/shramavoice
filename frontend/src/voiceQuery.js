const messages = {
  en: {
    noRecords: 'You do not have any work records yet.',
    noEmployerRecords: name => `I could not find work records for ${name}.`,
    clarifyEmployer: name => `I could not match ${name} to one employer. Please choose the right employer.`,
    ambiguousEmployer: name => `I found more than one employer matching ${name}. Please choose one.`,
    pending: (amount, name) => name ? `${name} owes you ${amount} in pending wages.` : `Your pending wages are ${amount}.`,
    agreed: (amount, name) => name ? `Your agreed wages with ${name} total ${amount}.` : `Your total agreed wages are ${amount}.`,
    received: (amount, name) => name ? `You have received ${amount} from ${name}.` : `You have received ${amount} in total.`,
    days: (count, name) => name ? `You have worked ${count} days for ${name}.` : `You have worked ${count} days.`,
    history: (count, shown, name) => `${count} work records${name ? ` for ${name}` : ''}. Showing the latest ${shown}.`,
  },
  hi: {
    noRecords: 'अभी आपके कोई काम के रिकॉर्ड नहीं हैं।',
    noEmployerRecords: name => `${name} के लिए काम का कोई रिकॉर्ड नहीं मिला।`,
    clarifyEmployer: name => `${name} का सही नियोक्ता नहीं मिला। कृपया सूची से चुनें।`,
    ambiguousEmployer: name => `${name} नाम के कई नियोक्ता मिले। कृपया सही नियोक्ता चुनें।`,
    pending: (amount, name) => name ? `${name} के काम की आपकी बकाया मजदूरी ${amount} है।` : `आपकी कुल बकाया मजदूरी ${amount} है।`,
    agreed: (amount, name) => name ? `${name} के साथ आपकी तय मजदूरी ${amount} है।` : `आपकी कुल तय मजदूरी ${amount} है।`,
    received: (amount, name) => name ? `${name} से आपको ${amount} मिल चुके हैं।` : `आपको कुल ${amount} मिल चुके हैं।`,
    days: (count, name) => name ? `आपने ${name} के लिए ${count} दिन काम किया है।` : `आपने ${count} दिन काम किया है।`,
    history: (count, shown, name) => `${name ? `${name} के लिए ` : ''}${count} काम के रिकॉर्ड मिले। नवीनतम ${shown} दिखाए जा रहे हैं।`,
  },
  kn: {
    noRecords: 'ಇನ್ನೂ ಯಾವುದೇ ಕೆಲಸದ ದಾಖಲೆಗಳಿಲ್ಲ.',
    noEmployerRecords: name => `${name} ಅವರ ಕೆಲಸದ ದಾಖಲೆಗಳು ಸಿಗಲಿಲ್ಲ.`,
    clarifyEmployer: name => `${name} ಎಂಬ ನಿಖರ ಮಾಲೀಕರು ಸಿಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಪಟ್ಟಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ.`,
    ambiguousEmployer: name => `${name} ಹೆಸರಿನ ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಮಾಲೀಕರು ಸಿಕ್ಕಿದ್ದಾರೆ. ಸರಿಯಾದವರನ್ನು ಆಯ್ಕೆಮಾಡಿ.`,
    pending: (amount, name) => name ? `${name} ಅವರಿಂದ ನಿಮಗೆ ${amount} ಕೂಲಿ ಬಾಕಿ ಇದೆ.` : `ನಿಮಗೆ ಒಟ್ಟು ${amount} ಕೂಲಿ ಬಾಕಿ ಇದೆ.`,
    agreed: (amount, name) => name ? `${name} ಅವರೊಂದಿಗೆ ಒಪ್ಪಿದ ಕೂಲಿ ${amount}.` : `ಒಟ್ಟು ಒಪ್ಪಿದ ಕೂಲಿ ${amount}.`,
    received: (amount, name) => name ? `${name} ಅವರಿಂದ ನೀವು ${amount} ಪಡೆದಿದ್ದೀರಿ.` : `ನೀವು ಒಟ್ಟು ${amount} ಪಡೆದಿದ್ದೀರಿ.`,
    days: (count, name) => name ? `ನೀವು ${name} ಅವರಿಗಾಗಿ ${count} ದಿನ ಕೆಲಸ ಮಾಡಿದ್ದೀರಿ.` : `ನೀವು ${count} ದಿನ ಕೆಲಸ ಮಾಡಿದ್ದೀರಿ.`,
    history: (count, shown, name) => `${name ? `${name} ಅವರ ` : ''}ಒಟ್ಟು ${count} ಕೆಲಸದ ದಾಖಲೆಗಳಿವೆ. ಇತ್ತೀಚಿನ ${shown} ತೋರಿಸಲಾಗಿದೆ.`,
  },
}

function normalizedName(value) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

function employerId(record) {
  return String(record.employerId?._id || record.employerId || '')
}

function employersIn(records) {
  const employers = new Map()
  records.forEach(record => {
    const id = employerId(record)
    const name = record.employerId?.name
    if (id && name && !employers.has(id)) employers.set(id, { id, name })
  })
  return [...employers.values()]
}

export function resolveVoiceEmployer(records, requestedName) {
  const employers = employersIn(records)
  if (!requestedName?.trim()) return { type: 'all', employers }

  const requested = normalizedName(requestedName)
  const exact = employers.filter(employer => normalizedName(employer.name) === requested)
  if (exact.length === 1) return { type: 'matched', employers: exact }
  if (exact.length > 1) return { type: 'ambiguous', employers: exact }

  const partial = employers.filter(employer => {
    const name = normalizedName(employer.name)
    return name.includes(requested) || requested.includes(name)
  })
  if (partial.length) return { type: 'clarify', employers: partial }
  return { type: 'not-found', employers }
}

function sumPaise(records, field) {
  return records.reduce((sum, record) => {
    const amount = record[field]
    if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(sum + amount)) {
      throw new Error(`Invalid ${field} amount in work records.`)
    }
    return sum + amount
  }, 0)
}

function formatMoney(paise) {
  if (!Number.isSafeInteger(paise) || paise < 0) throw new Error('Invalid wage total.')
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function workDay(record) {
  const date = new Date(record.workDate)
  if (Number.isNaN(date.getTime())) throw new Error('Invalid work date in records.')
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function buildReadOnlyVoiceResult({ intent, records, summary, earningsType, language, employerName }) {
  const t = messages[language] || messages.en
  if (!records.length) {
    return {
      response: employerName ? t.noEmployerRecords(employerName) : t.noRecords,
      data: { kind: 'empty', records: [] },
    }
  }

  const sortedRecords = [...records].sort((a, b) => new Date(b.workDate) - new Date(a.workDate))
  const name = employerName || ''

  if (intent === 'GET_PENDING_WAGES') {
    const amountPaise = employerName ? sumPaise(records, 'pending') : summary.totalPending
    return { response: t.pending(formatMoney(amountPaise), name), data: { kind: 'amount', metric: 'pending', amountPaise } }
  }

  if (intent === 'GET_TOTAL_EARNINGS') {
    const metric = earningsType === 'received' ? 'received' : 'agreedWage'
    const amountPaise = employerName
      ? sumPaise(records, metric)
      : metric === 'received' ? summary.totalReceived : summary.totalAgreedWages
    const value = formatMoney(amountPaise)
    return {
      response: metric === 'received' ? t.received(value, name) : t.agreed(value, name),
      data: { kind: 'amount', metric: metric === 'received' ? 'received' : 'agreed', amountPaise },
    }
  }

  if (intent === 'GET_WORKING_DAYS') {
    const count = employerName
      ? new Set(records.map(workDay)).size
      : summary.workingDays
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid working-day total.')
    return { response: t.days(count, name), data: { kind: 'days', count } }
  }

  if (intent === 'GET_WORK_HISTORY') {
    const recentRecords = sortedRecords.slice(0, 5)
    return {
      response: t.history(records.length, recentRecords.length, name),
      data: { kind: 'history', count: records.length, records: recentRecords },
    }
  }

  throw new Error(`Unsupported read-only voice intent: ${intent}`)
}

export function clarificationMessage(type, employerName, language) {
  const t = messages[language] || messages.en
  return type === 'ambiguous'
    ? t.ambiguousEmployer(employerName)
    : t.clarifyEmployer(employerName)
}
