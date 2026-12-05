# Hosting, demo video and demo day

## Live link and QR code
`index.html` is the whole app in one self-contained static file, so the repository itself can host the live demo.
1. Push the repository to a public GitHub repo.
2. Settings → Pages → Source: deploy from a branch → `main`, folder `/ (root)` → Save.
3. The live demo is `https://<username>.github.io/<repo>/`. The build template is `src/template.html`;
   `build.mjs` turns it into `index.html`.
4. Open the link on a phone, then make a QR code for it and put it on the last slide of the deck.

Never put an API key in a hosted file.

## Demo video
The submitted demo video (3 minutes or less) shows one complete journey (alert SMS -> call -> report ->
case "NOT filed" -> officer ticket and photo -> complete) and one failure path (consent withdrawal: 0 then 1,
reload, +72 h, no farmer SMS or call). Keep a copy of the video and `index.html` on a pen drive for demo day.

## Demo day checklist
- [ ] Settings → Reset demo data
- [ ] Run the 3-minute demo once
- [ ] Test the mic, or skip it and use the keypad
- [ ] Demo video and `index.html` copied to a pen drive
- [ ] Everyone has read `JUDGE_QA.md`
