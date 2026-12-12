import { moreJokes } from "./courage-extra-jokes.js"

const marks = [
  "🌟", "🚀", "💛", "🎯", "🌱", "✨", "🎈", "☀️", "💪", "🙌",
  "🍀", "😄", "🌈", "🏫", "👣", "🔔", "🧡", "🎉", "💡", "📚",
  "🚪", "😊", "🍵", "🌼", "⭐", "💚", "🎵", "🌻", "👏", "💫",
]

const german = [
  "Du schaffst das.",
  "Ein Lächeln reicht weit.",
  "Gut, dass du weitermachst.",
  "Du bist genau richtig hier.",
  "Atme kurz durch. Dann weiter.",
  "Heute wird freundlich.",
  "Dein Einsatz zählt.",
  "Ein Dank ist schon unterwegs.",
  "Gut gemacht, wirklich.",
  "Du hältst das zusammen.",
  "Weiter so, in deinem Tempo.",
  "Du bist eine gute Nachricht.",
  "Dein Platz ist sicher.",
  "Bleib neugierig.",
  "Deine Hilfe trägt weit.",
  "Ein Anfang ist schon ein Sieg.",
  "Heute ist auf deiner Seite.",
  "Ein guter Gedanke genügt.",
  "Du bist Gold wert.",
  "Ein Schritt, dann der nächste.",
  "Ein Dankeschön an dich.",
  "Deine Stimme zählt.",
  "Heute ist ein guter Tag für Ja.",
  "Du bist nicht allein dabei.",
  "Der Tag sagt danke.",
  "Du darfst laut lachen.",
  "Ein freundlicher Blick genügt.",
  "Du kommst genau richtig.",
  "Lass es heute rund sein.",
]

const english = [
  "You've got this.",
  "Keep going. The good bits add up.",
  "One yes can open a door for a child.",
  "You make this place brighter.",
  "Brave looks a lot like staying kind.",
  "Your steady hands keep this going.",
  "A quiet thank-you is already on its way.",
  "You are allowed to be proud of this.",
  "Good boards are built from good moods.",
  "Someone will learn because you cared.",
  "Keep the door open. A child is coming through.",
  "Smile. The hard part already likes you.",
  "Your place at the table is safe.",
  "Stay curious. It suits you.",
  "Your help will land somewhere kind.",
  "Starting is already a victory.",
  "You are pure gold today.",
  "Friendliness is enough for now.",
  "You have a generous heart.",
  "Slow is still forward.",
  "Your voice belongs in the room.",
  "A quiet celebration is allowed.",
  "You choose well.",
  "The day says thank you.",
  "You arrived at the right minute.",
  "Let the day be round and kind.",
  "You are planting friendliness.",
  "The sun kept you a chair.",
  "You already make a difference.",
]

const french = [
  "Tu peux le faire.",
  "Un sourire va loin.",
  "Continue, tout simplement.",
  "Tu es à ta place.",
  "Respire. Puis avance.",
  "Aujourd'hui sera doux.",
  "Merci d'être là.",
  "Un merci est déjà en chemin.",
  "Bravo, vraiment.",
  "Tu tiens tout cela ensemble.",
  "Continue à ton rythme.",
  "Tu es une bonne nouvelle.",
  "Ta place est sûre.",
  "Reste curieux.",
  "Ton aide voyage loin.",
  "Commencer est déjà gagner.",
  "Aujourd'hui est de ton côté.",
  "Une pensée douce suffit.",
  "Tu vaux de l'or.",
  "Un pas, puis le suivant.",
  "Ce merci est pour toi.",
  "Ta voix compte ici.",
  "Aujourd'hui est un bon jour pour oui.",
  "Tu n'es pas seul pour cela.",
  "Le jour te dit merci.",
  "Tu peux rire fort.",
  "Un regard ami suffit.",
  "Tu arrives à la bonne minute.",
  "Laisse la journée être ronde.",
]

const italian = [
  "Ce la puoi fare.",
  "Un sorriso arriva lontano.",
  "Vai avanti, con calma.",
  "Sei nel posto giusto.",
  "Respira. Poi continua.",
  "Oggi sarà leggero.",
  "Grazie di esserci.",
  "Un grazie è già in viaggio.",
  "Bravo, davvero.",
  "Tieni insieme le cose buone.",
  "Continua al tuo ritmo.",
  "Sei una buona notizia.",
  "Il tuo posto è sicuro.",
  "Resta curioso.",
  "Il tuo aiuto viaggia lontano.",
  "Iniziare è già una vittoria.",
  "Oggi è dalla tua parte.",
  "Basta un pensiero dolce.",
  "Oggi vali oro.",
  "Un passo, poi il prossimo.",
  "Questo grazie è per te.",
  "La tua voce conta.",
  "Oggi è un buon giorno per dire sì.",
  "Non lo fai da solo.",
  "Il giorno ti dice grazie.",
  "Puoi ridere forte.",
  "Basta uno sguardo gentile.",
  "Arrivi al minuto giusto.",
  "Lascia che la giornata sia tonda.",
]

const spanish = [
  "Tú puedes con esto.",
  "Una sonrisa llega lejos.",
  "Sigue, con calma.",
  "Estás en tu sitio.",
  "Respira. Luego sigue.",
  "Hoy será suave.",
  "Gracias por estar.",
  "Un gracias ya va en camino.",
  "Bravo, de verdad.",
  "Mantienes unido lo bueno.",
  "Sigue a tu ritmo.",
  "Eres una buena noticia.",
  "Tu sitio está seguro.",
  "Sigue con curiosidad.",
  "Tu ayuda viaja lejos.",
  "Empezar ya es una victoria.",
  "Hoy está de tu lado.",
  "Basta un pensamiento dulce.",
  "Hoy vales oro.",
  "Un paso, y luego el siguiente.",
  "Este gracias es para ti.",
  "Tu voz cuenta aquí.",
  "Hoy es un buen día para decir sí.",
  "No lo haces solo.",
  "El día te dice gracias.",
  "Puedes reír fuerte.",
  "Basta una mirada amable.",
  "Llegas en el minuto justo.",
  "Deja que la jornada sea redonda.",
]

const schulverein = [
  ["Der Schulverein sagt danke. Und meint es.", "The Schulverein says thank you. And means it.", "Le Schulverein dit merci. Et il le pense.", "Il Schulverein dice grazie. E lo pensa davvero.", "El Schulverein dice gracias. Y lo dice en serio."],
  ["Ohne dich wäre der Schulverein nur ein Ordner.", "Without you the Schulverein would just be a folder.", "Sans toi, le Schulverein ne serait qu'un classeur.", "Senza di te il Schulverein sarebbe solo un raccoglitore.", "Sin ti el Schulverein sería solo una carpeta."],
  ["Dein Einsatz hält den Schulverein wach.", "Your effort keeps the Schulverein awake.", "Ton engagement tient le Schulverein éveillé.", "Il tuo impegno tiene sveglio il Schulverein.", "Tu esfuerzo mantiene despierto al Schulverein."],
  ["Der Schulverein schuldet dir ein Eis.", "The Schulverein owes you an ice cream.", "Le Schulverein te doit une glace.", "Il Schulverein ti deve un gelato.", "El Schulverein te debe un helado."],
  ["Danke, dass du den Schulverein am Laufen hältst.", "Thank you for keeping the Schulverein running.", "Merci de faire tourner le Schulverein.", "Grazie per tenere in moto il Schulverein.", "Gracias por mantener en marcha al Schulverein."],
  ["Der Schulverein hat heute gute Laune. Deinetwegen.", "The Schulverein is in a good mood. Because of you.", "Le Schulverein est de bonne humeur. Grâce à toi.", "Il Schulverein è di buon umore. Per merito tuo.", "El Schulverein está de buen humor. Por ti."],
  ["Du hältst den Schulverein zusammen. Mit Humor.", "You hold the Schulverein together. With humor.", "Tu tiens le Schulverein ensemble. Avec humour.", "Tieni insieme il Schulverein. Con umorismo.", "Mantienes unido al Schulverein. Con humor."],
  ["Der Schulverein hebt beide Daumen. Zur Sicherheit.", "The Schulverein gives two thumbs up. To be safe.", "Le Schulverein lève les deux pouces. Pour être sûr.", "Il Schulverein alza entrambi i pollici. Per sicurezza.", "El Schulverein levanta los dos pulgares. Por si acaso."],
  ["Der Schulverein hat dir einen Keks versprochen.", "The Schulverein promised you a biscuit.", "Le Schulverein t'a promis un biscuit.", "Il Schulverein ti ha promesso un biscotto.", "El Schulverein te prometió una galleta."],
  ["Du machst den Schulverein lebendig. Die Liste auch.", "You make the Schulverein lively. The list too.", "Tu rends le Schulverein vivant. La liste aussi.", "Rendi vivo il Schulverein. Anche l'elenco.", "Haces vivo al Schulverein. La lista también."],
  ["Der Schulverein sagt: bleib genau so aktiv.", "The Schulverein says: stay exactly this active.", "Le Schulverein dit : reste exactement aussi actif.", "Il Schulverein dice: resta attivo proprio così.", "El Schulverein dice: sigue igual de activo."],
  ["Ohne dich würde der Schulverein nur Protokolle stapeln.", "Without you the Schulverein would only stack minutes.", "Sans toi, le Schulverein n'empilerait que des procès-verbaux.", "Senza di te il Schulverein impilerebbe solo verbali.", "Sin ti el Schulverein solo apilaría actas."],
  ["Der Schulverein schickt dir unsichtbares Konfetti.", "The Schulverein sends you invisible confetti.", "Le Schulverein t'envoie des confettis invisibles.", "Il Schulverein ti manda coriandoli invisibili.", "El Schulverein te manda confeti invisible."],
  ["Der Schulverein sagt danke, bevor du fragst.", "The Schulverein says thank you before you ask.", "Le Schulverein dit merci avant que tu demandes.", "Il Schulverein dice grazie prima che tu chieda.", "El Schulverein dice gracias antes de que preguntes."],
  ["Der Schulverein dankt dir. Heute und beim nächsten Kaffee.", "The Schulverein thanks you. Today and at the next coffee.", "Le Schulverein te remercie. Aujourd'hui et au prochain café.", "Il Schulverein ti ringrazia. Oggi e al prossimo caffè.", "El Schulverein te da las gracias. Hoy y en el próximo café."],
]

const jokes = [
  ["Ich fragte mich, warum der Baseball immer größer wurde. Dann traf er mich.", "I wondered why the baseball kept getting bigger. Then it hit me.", "Je me demandais pourquoi la balle grossissait. Puis elle m'a touché.", "Mi chiedevo perché la palla da baseball crescesse. Poi mi ha preso.", "Me preguntaba por qué la pelota crecía. Entonces me dio."],
  ["Der frühe Vogel fängt den Wurm. Die zweite Maus kriegt den Käse.", "The early bird gets the worm. The second mouse gets the cheese.", "Le premier oiseau a le ver. La deuxième souris a le fromage.", "Il primo uccello prende il verme. Il secondo topo prende il formaggio.", "El pájaro madrugador coge el gusano. El segundo ratón se queda el queso."],
  ["Parallelen haben so viel gemeinsam. Schade, dass sie sich nie treffen.", "Parallel lines have so much in common. Shame they'll never meet.", "Les parallèles ont tant en commun. Dommage qu'elles ne se croisent jamais.", "Le rette parallele hanno tanto in comune. Peccato che non si incontrino.", "Las paralelas tienen mucho en común. Lástima que no se encuentren."],
  ["Der klaustrophobische Astronaut brauchte einfach etwas Raum.", "The claustrophobic astronaut just needed a little space.", "L'astronaute claustrophobe avait juste besoin d'espace.", "L'astronauta claustrofobico aveva solo bisogno di spazio.", "Al astronauta claustrofóbico solo le faltaba espacio."],
  ["Ich war mal unentschlossen. Inzwischen bin ich mir nicht mehr sicher.", "I used to be indecisive. Now I'm not so sure.", "J'étais indécis. Maintenant je n'en suis plus si sûr.", "Ero indeciso. Adesso non ne sono più così sicuro.", "Antes era indeciso. Ahora ya no estoy tan seguro."],
  ["Einen Bauwitz hätte ich. Ich bin aber noch dabei.", "I have a construction joke. I'm still working on it.", "J'ai une blague de chantier. Elle est encore en travaux.", "Ho una battuta sull'edilizia. È ancora in cantiere.", "Tengo un chiste de obras. Sigue en construcción."],
  ["Licht ist schneller als Schall. Manche wirken hell, bis sie reden.", "Light is faster than sound. Some people seem bright until they speak.", "La lumière va plus vite que le son. Certains ont l'air brillants jusqu'à ce qu'ils parlent.", "La luce è più veloce del suono. Alcuni sembrano brillanti finché non parlano.", "La luz es más rápida que el sonido. Algunos parecen brillantes hasta que hablan."],
  ["Wer im Rahmen seiner Mittel lebt, hat zu wenig Fantasie.", "Anyone who lives within their means lacks imagination.", "Vivre selon ses moyens, c'est manquer d'imagination.", "Chi vive nei propri mezzi ha poca fantasia.", "Quien vive según sus medios tiene poca imaginación."],
  ["Ich bin nicht faul. Ich bin im Energiesparmodus.", "I'm not lazy. I'm on energy-saving mode.", "Je ne suis pas paresseux. Je suis en mode économie d'énergie.", "Non sono pigro. Sono in risparmio energetico.", "No soy vago. Estoy en modo ahorro."],
]

function mixIn(base, extra) {
  const mixed = []
  let placed = 0
  for (let i = 0; i < base.length; i += 1) {
    mixed.push(base[i])
    const due = Math.floor(((i + 1) * extra.length) / base.length)
    while (placed < due) {
      mixed.push(extra[placed])
      placed += 1
    }
  }
  while (placed < extra.length) {
    mixed.push(extra[placed])
    placed += 1
  }
  return mixed
}

function column(rows, index) {
  return rows.map((row) => row[index])
}

const tongues = [
  { id: "de", lines: mixIn(german, column(schulverein, 0).concat(column(jokes, 0), column(moreJokes, 0))) },
  { id: "en", lines: mixIn(english, column(schulverein, 1).concat(column(jokes, 1), column(moreJokes, 1))) },
  { id: "fr", lines: mixIn(french, column(schulverein, 2).concat(column(jokes, 2), column(moreJokes, 2))) },
  { id: "it", lines: mixIn(italian, column(schulverein, 3).concat(column(jokes, 3), column(moreJokes, 3))) },
  { id: "es", lines: mixIn(spanish, column(schulverein, 4).concat(column(jokes, 4), column(moreJokes, 4))) },
]

function weave(columns) {
  const count = columns[0].lines.length
  const lines = []
  for (let i = 0; i < count; i += 1) {
    for (let language = 0; language < columns.length; language += 1) {
      const column = columns[language]
      const source = (i + language * 17) % column.lines.length
      lines.push({
        text: column.lines[source],
        german: columns[0].lines[source],
        language: column.id,
      })
    }
  }
  return lines
}

export const courageLines = weave(tongues).map((line, index) => ({
  mark: marks[index % marks.length],
  ...line,
}))
