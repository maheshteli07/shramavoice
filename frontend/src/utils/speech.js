const YES_PHRASES = new Set([
  // English
  'yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'confirm', 'confirmed', 'save', 'save it', 'correct', 'right', 'yes save', 'yes confirm', 'sure',
  // Kannada (script + transliteration)
  'ಹೌದು', 'ಹೂಂ', 'ಸರಿ', 'ಉಳಿಸಿ', 'ದೃಢೀಕರಿಸಿ', 'ಸರಿಯಾಗಿದೆ', 'ಹೌದು ಉಳಿಸಿ', 'ಹೌದು ಸರಿ',
  'haudu', 'houdu', 'howdu', 'sari', 'ulisi', 'haudu ulisi',
  // Hindi (script + transliteration)
  'हाँ', 'हां', 'जी', 'जी हाँ', 'जी हां', 'ठीक है', 'सही है', 'सेव करें', 'सेव करो', 'पुष्टि करें', 'हाँ सेव करो', 'हां सेव करो',
  'haan', 'ha', 'han', 'ji', 'ji haan', 'theek hai', 'thik hai', 'sahi hai', 'save karo', 'haan save karo',
])

const NO_PHRASES = new Set([
  // English
  'no', 'nope', 'nah', 'cancel', 'stop', 'dont save', "don't save", 'do not save', 'no cancel', 'abort',
  // Kannada (script + transliteration)
  'ಇಲ್ಲ', 'ಬೇಡ', 'ರದ್ದು', 'ರದ್ದುಮಾಡಿ', 'ಉಳಿಸಬೇಡಿ', 'ಇಲ್ಲ ಬೇಡ',
  'illa', 'beda', 'raddu', 'illa beda',
  // Hindi (script + transliteration)
  'नहीं', 'ना', 'मत करो', 'रद्द करें', 'रद्द करो', 'मत सेव करो', 'नहीं चाहिए',
  'nahi', 'nahin', 'na', 'mat karo', 'radh karo', 'radd karo',
])

function normalizeSpeech(text) {
  return String(text || '')
    .trim()
    .toLocaleLowerCase()
    .replace(/[.,!?।॥"'`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Parses a transcript for an unambiguous yes/no confirmation in English, Kannada, or Hindi.
 * Returns 'yes', 'no', or 'ambiguous'.
 * Never treats ambiguous or multi-clause speech as approval.
 */
export function parseYesNoResponse(transcript) {
  const normalized = normalizeSpeech(transcript)
  if (!normalized) return 'ambiguous'

  const isYes = YES_PHRASES.has(normalized)
  const isNo = NO_PHRASES.has(normalized)

  if (isYes && !isNo) return 'yes'
  if (isNo && !isYes) return 'no'
  return 'ambiguous'
}

function rupeesText(paise) {
  const value = Number(paise || 0) / 100
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

export function buildConfirmationSpeech({
  language,
  employerName,
  workDate,
  hoursWorked,
  agreedPaise,
  receivedPaise,
  pendingPaise,
}) {
  const emp = employerName || (language === 'kn' ? 'ಮಾಲೀಕರು' : language === 'hi' ? 'नियोक्ता' : 'employer')
  const agreed = rupeesText(agreedPaise)
  const hasReceived = receivedPaise !== null && receivedPaise !== undefined
  const received = hasReceived ? rupeesText(receivedPaise) : null
  const pending = pendingPaise !== null && pendingPaise !== undefined ? rupeesText(pendingPaise) : null

  if (language === 'kn') {
    const payPart = hasReceived
      ? `ಪಡೆದ ಹಣ ${received} ರೂಪಾಯಿ, ಬಾಕಿ ${pending} ರೂಪಾಯಿ.`
      : 'ಪಡೆದ ಹಣ ನಮೂದಿಸಿಲ್ಲ.'
    return `ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ. ಮಾಲೀಕರು ${emp}, ದಿನಾಂಕ ${workDate}, ${hoursWorked} ಗಂಟೆಗಳು, ಒಪ್ಪಿದ ಕೂಲಿ ${agreed} ರೂಪಾಯಿ. ${payPart} ಉಳಿಸಲು ಹೌದು ಎಂದು ಹೇಳಿ, ಅಥವಾ ತಿದ್ದುಪಡಿ ಹೇಳಿ.`
  }

  if (language === 'hi') {
    const payPart = hasReceived
      ? `मिला पैसा ${received} रुपये, बाकी ${pending} रुपये।`
      : 'मिला पैसा बताया नहीं गया है।'
    return `कृपया जांचें। नियोक्ता ${emp}, तारीख ${workDate}, ${hoursWorked} घंटे, तय मज़दूरी ${agreed} रुपये। ${payPart} सेव करने के लिए हाँ बोलें, या सुधार बताएं।`
  }

  const payPart = hasReceived
    ? `Received ${received} rupees, pending ${pending} rupees.`
    : 'Received wage is not specified.'
  return `Please review. Employer ${emp}, date ${workDate}, ${hoursWorked} hours, agreed wage ${agreed} rupees. ${payPart} Say yes to save, no to cancel, or speak corrections.`
}

export function buildSavedRecordSpeech({
  language,
  employerName,
  agreedPaise,
  receivedPaise,
  pendingPaise,
}) {
  const emp = employerName || (language === 'kn' ? 'ಮಾಲೀಕರು' : language === 'hi' ? 'नियोक्ता' : 'employer')
  const agreed = rupeesText(agreedPaise)
  const received = rupeesText(receivedPaise)
  const pending = rupeesText(pendingPaise)

  if (language === 'kn') {
    return `ಕೆಲಸದ ದಾಖಲೆ ಉಳಿಸಲಾಗಿದೆ. ಮಾಲೀಕರು ${emp}. ಒಪ್ಪಿದ ಕೂಲಿ ${agreed} ರೂಪಾಯಿ, ಪಡೆದದ್ದು ${received} ರೂಪಾಯಿ, ಬಾಕಿ ${pending} ರೂಪಾಯಿ.`
  }
  if (language === 'hi') {
    return `काम का रिकॉर्ड सेव हो गया है। नियोक्ता ${emp}। तय मज़दूरी ${agreed} रुपये, मिला ${received} रुपये, बाकी ${pending} रुपये।`
  }
  return `Work record saved for ${emp}. Agreed wage ${agreed} rupees, received ${received} rupees, pending ${pending} rupees.`
}

export function buildPaymentSpeech({ language, employerName, amountPaise, pendingPaise }) {
  const emp = employerName || (language === 'kn' ? 'ಮಾಲೀಕರು' : language === 'hi' ? 'नियोक्ता' : 'employer')
  const amount = rupeesText(amountPaise)
  const pending = rupeesText(pendingPaise)

  if (language === 'kn') {
    return `${emp} ಅವರಿಂದ ${amount} ರೂಪಾಯಿ ಪಾವತಿ ದಾಖಲಾಗಿದೆ. ಉಳಿದ ಬಾಕಿ ${pending} ರೂಪಾಯಿ.`
  }
  if (language === 'hi') {
    return `${emp} से ${amount} रुपये का भुगतान दर्ज हो गया है। शेष बाकी ${pending} रुपये है।`
  }
  return `Payment of ${amount} rupees recorded for ${emp}. Remaining pending balance is ${pending} rupees.`
}

export function buildQuerySpeech({ intent, language, summary, records }) {
  const totalAgreed = rupeesText(summary?.totalAgreedWages || 0)
  const totalReceived = rupeesText(summary?.totalReceived || 0)
  const totalPending = rupeesText(summary?.totalPending || 0)
  const workingDays = summary?.workingDays || 0
  const totalHours = summary?.totalHours || 0
  const totalRecords = summary?.totalRecords || 0

  if (intent === 'GET_PENDING_WAGES') {
    if (language === 'kn') {
      return `ನಿಮ್ಮ ಒಟ್ಟು ಬಾಕಿ ಕೂಲಿ ${totalPending} ರೂಪಾಯಿ. ಒಟ್ಟು ಒಪ್ಪಿದ ಕೂಲಿ ${totalAgreed} ರೂಪಾಯಿ ಮತ್ತು ಪಡೆದ ಹಣ ${totalReceived} ರೂಪಾಯಿ.`
    }
    if (language === 'hi') {
      return `आपकी कुल बाकी मज़दूरी ${totalPending} रुपये है। कुल तय मज़दूरी ${totalAgreed} रुपये और मिला पैसा ${totalReceived} रुपये है।`
    }
    return `Your total pending wages are ${totalPending} rupees, out of ${totalAgreed} rupees agreed and ${totalReceived} rupees received.`
  }

  if (intent === 'GET_TOTAL_EARNINGS') {
    if (language === 'kn') {
      return `ನಿಮ್ಮ ಒಟ್ಟು ಒಪ್ಪಿದ ಕೂಲಿ ${totalAgreed} ರೂಪಾಯಿ. ಇದರಲ್ಲಿ ${totalReceived} ರೂಪಾಯಿ ಪಡೆದಿದ್ದೀರಿ ಮತ್ತು ${totalPending} ರೂಪಾಯಿ ಬಾಕಿ ಇದೆ.`
    }
    if (language === 'hi') {
      return `आपकी कुल तय मज़दूरी ${totalAgreed} रुपये है। इसमें से ${totalReceived} रुपये मिल चुके हैं और ${totalPending} रुपये बाकी हैं।`
    }
    return `Your total agreed earnings are ${totalAgreed} rupees. You have received ${totalReceived} rupees, with ${totalPending} rupees pending.`
  }

  if (intent === 'GET_WORKING_DAYS') {
    if (language === 'kn') {
      return `ನೀವು ಒಟ್ಟು ${workingDays} ದಿನಗಳು ಮತ್ತು ${totalHours} ಗಂಟೆಗಳು ಕೆಲಸ ಮಾಡಿದ್ದೀರಿ.`
    }
    if (language === 'hi') {
      return `आपने कुल ${workingDays} दिन और ${totalHours} घंटे काम किया है।`
    }
    return `You have worked ${workingDays} days for a total of ${totalHours} hours.`
  }

  if (intent === 'GET_WORK_HISTORY') {
    const latest = records?.[0]
    if (!latest) {
      if (language === 'kn') return 'ನಿಮ್ಮ ಬಳಿ ಇನ್ನೂ ಯಾವುದೇ ಕೆಲಸದ ದಾಖಲೆಗಳಿಲ್ಲ.'
      if (language === 'hi') return 'आपके पास अभी कोई काम का रिकॉर्ड नहीं है।'
      return 'You have no work records yet.'
    }
    const latestEmp = latest.employerId?.name || ''
    const latestWage = rupeesText(latest.agreedWage)
    if (language === 'kn') {
      return `ನಿಮ್ಮ ಬಳಿ ಒಟ್ಟು ${totalRecords} ಕೆಲಸದ ದಾಖಲೆಗಳಿವೆ. ಇತ್ತೀಚಿನ ಕೆಲಸ ${latestEmp} ಜೊತೆ ${latestWage} ರೂಪಾಯಿ.`
    }
    if (language === 'hi') {
      return `आपके पास कुल ${totalRecords} काम के रिकॉर्ड हैं। सबसे हाल का काम ${latestEmp} के साथ ${latestWage} रुपये का है।`
    }
    return `You have ${totalRecords} work records. Your most recent work was with ${latestEmp} for ${latestWage} rupees.`
  }

  return ''
}
