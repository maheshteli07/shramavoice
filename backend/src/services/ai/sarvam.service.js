function getApiKey() {
    const key = process.env.SARVAM_API_KEY;

    if (!key) {
        throw new Error("SARVAM_API_KEY not set");
    }

    return key;
}

const languages = {
    en: "en-IN",
    hi: "hi-IN",
    kn: "kn-IN"
};

export async function speechToText(file, language = "kn") {
    const key = getApiKey();

    const formData = new FormData();

    const audio = new Blob(
        [file.buffer],
        { type: file.mimetype }
    );

    formData.append("file", audio, file.originalname);
    formData.append("model", "saaras:v4");
    formData.append("mode", "transcribe");
    formData.append(
        "language_code",
        languages[language] || "kn-IN"
    );

    const response = await fetch(
        "https://api.sarvam.ai/speech-to-text",
        {
            method: "POST",
            headers: {
                "api-subscription-key": key
            },
            body: formData,
            signal: AbortSignal.timeout(45000)
        }
    );

    if (!response.ok) {
        throw new Error(
            `Speech recognition failed: ${response.status}`
        );
    }

    const data = await response.json();

    return {
        transcript: data.transcript,
        language: data.language_code
    };
}

export async function textToSpeech(text, language = "kn") {
    const key = getApiKey();

    const response = await fetch(
        "https://api.sarvam.ai/text-to-speech",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "api-subscription-key": key
            },
            body: JSON.stringify({
                text,
                target_language_code:
                    languages[language] || "kn-IN",
                speaker: "shubh",
                model: "bulbul:v3"
            }),
            signal: AbortSignal.timeout(45000)
        }
    );

    if (!response.ok) {
        throw new Error(
            `Speech generation failed: ${response.status}`
        );
    }

    const data = await response.json();

    if (!data.audios?.[0]) {
        throw new Error("No audio returned");
    }

    return data.audios[0];
}