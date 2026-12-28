# Musictutor

Leer muziek maken terwijl je aan je eigen nummer werkt. Van losse klank tot heel nummer, in drie delen: opbouw, harmonie en synthesizer. Daarnaast kijk je in de elektronica van een synth, speel je vrij en bouw je landschappen van geluid.

Speel online: https://mrietnl.github.io/musictutor/

## Openen

Maak eerst `dist/index.html` met `npm install` en `npm run build` (zie Eraan werken). Open dat bestand daarna met dubbelklikken, in Chrome, Edge of Firefox. Het werkt offline.

- Startpagina: kies een onderdeel en een van de zes thema's. Je thema blijft bewaard, en onder Thema wissel je het overal. Elk onderdeel heeft een eigen kleur en een eigen adres, zoals `#harmonie`.
- Uitleg: boven elk onderdeel staat kort wat je er kunt doen. Sluit je de uitleg, dan blijft hij weg tot je op Uitleg klikt.
- Taal: kies op de startpagina Nederlands, Engels, Duits, Frans of Spaans. De eerste keer volgt de app de taal van je browser. Namen die je zelf geeft en alles wat je maakt, blijven gelijk.
- Spelen: muis, de letterrij `A` tot en met `;` (zwarte toetsen op de rij erboven), of een MIDI-keyboard.
- `Z` en `X`: octaaf lager of hoger.
- Opbouw: zet delen op de tijdlijn, sleep ze, en klik lagen aan of uit. Elk deel speelt een loop (A tot en met D).
- Harmonie: kies een loop en per maat een akkoord en teken bas en melodie in de pianorol. Klik zet een noot, slepen verplaatst, dubbelklik wist. Ctrl+Z maakt ongedaan.
- Synthesizer: kies onderin de partij waarvan je de klank wilt vormen.
- Elektronica: hoe de oscillator, het filter, de envelope, de VCA en de LFO van een analoge synth werken, elk in twee of drie stappen, en hoe je ze met elkaar verbindt. De schema's volgen de toets die je speelt. Klik op een onderdeel voor uitleg, en hoor de schakeling in je eigen klank. Dit staat los van je nummer.
- Vrij spelen: een speelveld los van je nummer. Leg bas, akkoord en melodie in het raster (zelfde kolom is tegelijk), kies of dobbel een patroon per hand (Random geeft elke maat een nieuw), laat de handen op elkaar reageren met Handen samen, wissel het akkoord eronder met de grote knoppen of `1` tot en met `8`, en speel mee op de piano.
- Soundscaping: kies een kant-en-klaar landschap of begin met een leeg landschap, en voeg geluiden één voor één toe. De geluiden starten vanzelf op willekeurige momenten. Elk geluid heeft drie eigen knoppen, plus hoe vaak het komt, toeval, breedte, ruimte, volume en een eigen na-effect. Per landschap kies je ook het verloop, een maat en het beeld. Er zijn ook na-effecten over het hele landschap, en een apart venster met beeld dat live meebeweegt. Dit staat los van je nummer en gaat niet mee in een export.
- Modulair: een sequencer met vier sporen start instrumenten via kabels die je zelf legt. Pijlen wijzen de richting van het signaal. Klik op een kabel en je leest waarom hij er zit; elk spoor en elk mixerkanaal heeft Mute en Solo; een metronoom en een ritmesectie kunnen meespelen; een tweede synth speel je zelf op de toetsen; de envelope en het filter laten zien wat ze doen; Vertraagd vertelt per stap wat er gebeurt. Sleep van een uitgang naar een ingang, of klik ze na elkaar aan. Je kunt ook een stem bouwen uit een oscillator, filter, VCA, envelope en LFO. Hoor je niets, dan staat bovenaan wat er ontbreekt.
- Ritme: veertien stijlen, van pop en rock tot bossa nova en jazz, elk in een lichte en een volle versie. Bij jazz, shuffle, reggae en hiphop swingen de noten mee.
- Lessen: onder Opbouw, Harmonie, Synthesizer en Vrij spelen staan de korte lessen van dat onderdeel, samen zestien, die meekijken terwijl je werkt. Na afloop houd je de verandering of zet je alles terug.
- Ik loop vast: onder Opbouw, Harmonie en Synthesizer, met vijf veelvoorkomende problemen en elk drie ideeën, die je aan en uit zet om te vergelijken.
- Bewaren en exporteren: je nummer als bestand, als MIDI of als audio (WAV).
- Knoppen: slepen omhoog of omlaag, met Shift voor fijn werk. Dubbelklikken zet terug.

## Eraan werken

Vereist Node.js 22 of nieuwer.

```
npm install
npm run dev      # ontwikkelversie in de browser
npm test         # tests
npm run build    # maakt dist/index.html opnieuw
```

### Teksten en talen

Schrijf elke tekst op het scherm in het Nederlands, in enkele aanhalingstekens, binnen `tr('…')`. Waarden komen op de plek van `{0}`, `{1}` enzovoort: `tr('Loop {0}', letter)`. Zet de vertalingen in `src/texts/`, in het bestand van dat onderdeel, in de volgorde Engels, Duits, Frans, Spaans:

```
"Loop {0}": ["Loop {0}", "Loop {0}", "Boucle {0}", "Bucle {0}"],
```

Een nieuw onderdeel krijgt een eigen bestand in `src/texts/`; dat wordt vanzelf meegenomen. Elke Nederlandse tekst staat maar één keer in alle bestanden samen. Heeft één woord twee betekenissen, zet dan een aantekening achter een streep: `tr('Spanning|harmonie')`. `npm test` meldt wat er ontbreekt of te veel is. Gebruik `low()` voor een naam midden in een zin en `decimal()` voor een getal met een komma. Vertaal nooit iets dat bewaard wordt of als sleutel dient.

| Bestand in `src/` | Inhoud |
| --- | --- |
| `start-view.ts` | De startpagina, met een tekening per onderdeel |
| `modular.ts`, `modular-modules.ts`, `modular-cables.ts`, `modular-examples.ts` | Modulair: de stappen, de kabels en waarvoor ze dienen, de modules met hun teksten, en de voorbeelden |
| `modular-hands.ts`, `modular-hands-view.ts` | De tweede synth in Modulair, die je zelf bespeelt |
| `modular-backing.ts`, `backing-view.ts` | De metronoom en de ritmesectie die in Modulair en Soundscaping meespelen |
| `modular-player.ts`, `modular-view.ts`, `modular.css` | Het geluid en het scherm van Modulair |
| `i18n.ts`, `texts/`, `language-picker.ts` | De talen: kiezen, opzoeken en alle vertalingen |
| `beta-notice.ts` | De melding bij het eerste bezoek dat de app een bèta is |
| `guide.ts` | De korte uitleg boven elk onderdeel |
| `theme.ts`, `themes.css` | De thema's: kleuren, letters en hoeken. Een nieuw thema komt in allebei |
| `arrange.ts` | Delen, lagen, energie, overgangen en advies |
| `rhythms.ts`, `style-picker.ts` | Ritmes per stijl, met swing |
| `drums.ts`, `band.ts` | De klank van de drums, en alle partijen samen |
| `score.ts`, `midi-file.ts`, `render.ts`, `offline.ts`, `wav.ts` | Het nummer uitschrijven naar MIDI en audio |
| `export-dialog.ts` | Het venster Bewaren en exporteren |
| `harmony.ts` | Toonsoorten, akkoorden, functies en liggingen |
| `song.ts`, `phrases.ts` | Het nummer, en voorstellen voor bas en melodie |
| `engine.ts` | De klank: stemmen, filter, envelopes, LFO (Tone.js) |
| `patch.ts`, `presets.ts` | Instellingen van een klank en de startklanken |
| `app.ts`, `looper.ts` | Drie partijen met elk een klank, afspelen, bewaren, ongedaan maken |
| `notes.ts`, `midi.ts`, `keyboard.ts` | Noten starten en stoppen vanaf alle bronnen |
| `lessons.ts`, `trouble.ts` | De lessen en de ideeën bij Ik loop vast |
| `coach.ts` | De strook met lessen en ideeën boven je nummer |
| `arrange-view.ts` | Het scherm Opbouw met de tijdlijn |
| `electronics-view.ts`, `topic.ts`, `symbols.ts` | Het scherm Elektronica en de tekens in de schema's |
| `topic-*.ts` | Per onderdeel de stappen, het schema, de uitleg en het geluid |
| `live.ts` | Laat de schema's je toetsen volgen |
| `circuit.ts`, `signals.ts` | De berekeningen achter die schakelingen |
| `free.ts`, `duo.ts`, `free-view.ts` | Het speelveld Vrij spelen |
| `scape-catalog.ts`, `scape-landscapes.ts`, `scape-effects.ts` | De lijsten van Soundscaping: geluiden, landschappen en na-effecten |
| `scape-sounds.ts`, `scape-worker.ts`, `scape-render.ts` | De berekening van de geluiden, naast de pagina |
| `scape.ts` | Landschappen veranderen en bewaren, en het toeval |
| `scape-player.ts`, `scape-nodes.ts` | Het afspelen en de na-effecten |
| `scape-view.ts` | Het scherm Soundscaping |
| `scape-visual.ts`, `scape-shader.ts`, `scape-scenes.ts` | Het beeld in een eigen venster, met een tekening per landschap |
| `harmony-view.ts`, `roll.ts` | Het scherm Harmonie met de pianorol |
| `synth-view.ts`, `controls.ts`, `screens.ts`, `explanations.ts` | Het scherm Synthesizer met de uitleg per knop |
