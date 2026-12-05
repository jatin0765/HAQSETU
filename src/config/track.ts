// The problem statement this project is submitted under. ONE place to change it; the header reads from here.
// Sub-track 02 text: "a farmer alert and registry desk … hand over to a human professional whenever the AI is unsure".
export const TRACK = {
    event: 'Code Relay 5.0',
    track: 'Web2 · AI for Bharat',
    subTrack: 'Sub-track 02',
    name: 'Healthcare, Education & Rural Livelihoods',
    nameHi: 'स्वास्थ्य, शिक्षा और ग्रामीण आजीविका',
} as const;
export const TRACK_LINE = `${TRACK.event} · ${TRACK.track} · ${TRACK.subTrack}: ${TRACK.name}`;
export const TRACK_LINE_HI = `कोड रिले 5.0 · Web2 · AI फॉर भारत · सब-ट्रैक 02: ${TRACK.nameHi}`;
