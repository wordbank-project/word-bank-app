import AsyncStorage from "@react-native-async-storage/async-storage";

import { MAX_ANALYSES_ENTRIES } from "@/models/sentence-analysis";
import type { AnalysisHistoryEntry } from "@/models/sentence-analysis";
import { READ_STATUS_ORDER } from "@/models/read-list-book";
import type { ReadListBook } from "@/models/read-list-book";
import type { WordEntry } from "@/models/word-entry";
import type { WordStat } from "@/models/word-stat";
import type { SeedAmount, SeedAnalysis, SeedResult, SeedSize, SeedWord } from "@/models/seed";
import { SuggestedBook } from "@/models/suggestion";

import { clearAllBookData, setReadList } from "@/storage/read-list-storage";
import { setAnalysisHistory } from "@/storage/analysis-storage";
import { setMemoryStats } from "@/storage/memory-stats-storage";
import { pick, randomInt, shuffle } from "@/utils/random";

// Dev and staging only: generates realistic books, words, analyses and practice stats, to test the
// app with a lot of data. Wipes the existing book data first, so every run gives a
// clean set. Only reachable from More → Developer, never in production.

const SEED_SIZES: Record<SeedSize, SeedAmount> = {
    small: { amountOfbooks: 10, minWords: 3, maxWords: 10 },
    medium: { amountOfbooks: 50, minWords: 5, maxWords: 20 },
    large: { amountOfbooks: 200, minWords: 10, maxWords: 30 },
};

// A SuggestedBook plus a real OpenLibrary cover id, so it looks like a book added from
// search, and notes about that book's actual story, so "Analyze notes" has something
// real to work with.
type SeedBookSource = SuggestedBook & { coverId: number; bookNotes: string };

// Public-domain-style title/author pairs — enough variety to not feel
// mechanical; repeats (with a unique key suffix) once a preset needs more
// books than this list has entries. coverId values are real OpenLibrary
// cover ids for each edition, looked up once against openlibrary.org/search.json.
const SEED_BOOKS: SeedBookSource[] = [
    {
        title: "Pride and Prejudice",
        author: "Jane Austen",
        year: "1813",
        coverId: 14348537,
        bookNotes:
            "Elizabeth's first impression of Darcy — proud, aloof, insufferable — takes the whole book to unravel. Turns out half of what she 'knew' about him came from Wickham's lies. The real turning point isn't the first proposal, it's the letter afterward. Loved how Charlotte's practical marriage to Mr. Collins sits right next to Lydia's reckless one, as a quiet argument about what marriage is actually for.",
    },
    {
        title: "Moby-Dick",
        author: "Herman Melville",
        year: "1851",
        coverId: 10544254,
        bookNotes:
            "Ahab isn't hunting a whale, he's hunting the idea that something can wrong him and get away with it. Ishmael survives by accident — floating on Queequeg's coffin — which feels like the whole point: obsession sinks the ship, chance decides who lives. The whaling-industry chapters dragged for me, but they make the Pequod feel like a real, doomed little world.",
    },
    {
        title: "Frankenstein",
        author: "Mary Shelley",
        year: "1818",
        coverId: 12356249,
        bookNotes:
            "The 'monster' reads for a while, learns language, wants companionship — and Victor still won't look at him. That's the real horror, not the stitching-together part. Every death after the creature is abandoned traces straight back to that first refusal. Victor chasing his own creation across the ice at the end felt less like justice and more like neither of them knowing how to stop.",
    },
    {
        title: "Dracula",
        author: "Bram Stoker",
        year: "1897",
        coverId: 12216503,
        bookNotes:
            "Told entirely through letters and journal entries, which makes Lucy's slow decline genuinely unsettling — you're piecing it together at the same pace the characters are. Van Helsing is basically the only one who takes the supernatural seriously early enough to matter. Mina typing up everyone's notes to build the case against the Count is such a satisfyingly modern, procedural way to beat a Gothic villain.",
    },
    {
        title: "The Adventures of Sherlock Holmes",
        author: "Arthur Conan Doyle",
        year: "1892",
        coverId: 6717853,
        bookNotes:
            "Irene Adler is the one who got away — outwitting Holmes in 'A Scandal in Bohemia' and staying 'the woman' to him ever after. The Red-Headed League story is my favorite pure puzzle: an absurd hiring scheme that's actually cover for a bank vault tunnel. What holds the collection together is Watson's admiration doing double duty as the reader's own astonishment.",
    },
    {
        title: "Great Expectations",
        author: "Charles Dickens",
        year: "1861",
        coverId: 13322313,
        bookNotes:
            "Pip spends the whole book assuming Miss Havisham made him a gentleman, when it was actually Magwitch — the convict he helped as a scared kid on the marshes. That reveal recolors everything: his shame about Joe, his chasing Estella, all built on a story he told himself. Miss Havisham frozen at her own wedding-that-never-happened is one of the bleakest images in the book.",
    },
    {
        title: "Jane Eyre",
        author: "Charlotte Brontë",
        year: "1847",
        coverId: 8235363,
        bookNotes:
            "Jane walks out on Rochester at the altar the second she learns about Bertha in the attic — and that's the whole character in one act: she won't trade her self-respect for love, even love she clearly wants. The Gothic stuff (the fire, the mad wife, the mysterious laughter) works because it's really about what Rochester's been hiding, not ghosts. Her returning only once she's his equal, not his dependent, is the real ending.",
    },
    {
        title: "Wuthering Heights",
        author: "Emily Brontë",
        year: "1847",
        coverId: 12818862,
        bookNotes:
            "Heathcliff and Catherine's love isn't tender, it's consuming — she says 'I am Heathcliff,' not 'I love him.' When she marries Edgar Linton for status instead, his revenge doesn't stop with her; it swallows the next generation too. Nelly telling the whole thing secondhand, years later, makes you constantly wonder how much she's shading the story.",
    },
    {
        title: "The Picture of Dorian Gray",
        author: "Oscar Wilde",
        year: "1890",
        coverId: 14314858,
        bookNotes:
            "The portrait ages and rots with every cruelty Dorian commits, while his own face stays perfect — so his sins become literally invisible to everyone but him. Lord Henry's cynical one-liners are what actually corrupt him, more than any single act. Stabbing the painting and dying in his true, ruined form instead of it is the cleanest 'you can't outrun what you are' ending I've read.",
    },
    {
        title: "Crime and Punishment",
        author: "Fyodor Dostoevsky",
        year: "1866",
        coverId: 9411873,
        bookNotes:
            "Raskolnikov murders the pawnbroker to prove his theory that 'extraordinary' men are above ordinary morality — and then can't live with what he's done, which sort of disproves the theory on the spot. Porfiry the investigator never even needs hard evidence; he just lets Raskolnikov's guilt do the work. Sonya's quiet, unglamorous faith is what finally gets him to confess, not fear of getting caught.",
    },
    {
        title: "War and Peace",
        author: "Leo Tolstoy",
        year: "1869",
        coverId: 12621906,
        bookNotes:
            "Pierre's search for meaning — through masonry, through the war, through captivity — is the emotional spine under all the battle chapters. Andrei's arc (glory-seeking, then wounded and staring at the sky, then falling for Natasha) is the most affecting thread for me. Tolstoy keeps interrupting the story to argue that history isn't made by great men at all, which is a strange, bold thing for a novel this size to insist on.",
    },
    {
        title: "Anna Karenina",
        author: "Leo Tolstoy",
        year: "1877",
        coverId: 2560652,
        bookNotes:
            "Anna's affair with Vronsky starts as liberation and ends as total isolation — society punishes her while barely touching him. The Levin-Kitty chapters, especially the mowing-the-field scene, are the quiet counterweight: a slower, less romantic, more durable kind of love. That opening line about happy families is basically the whole book's thesis.",
    },
    {
        title: "The Odyssey",
        author: "Homer",
        year: "-800",
        coverId: 9045853,
        bookNotes:
            "Odysseus is clever to a fault — the Cyclops only becomes a lasting problem because he can't resist bragging his real name on the way out. Penelope holding off the suitors by unweaving her loom each night is the same kind of cunning, just aimed at surviving rather than escaping. Telemachus's own journey, growing into someone his father would recognize, is easy to skim past but it's doing real work.",
    },
    {
        title: "Don Quixote",
        author: "Miguel de Cervantes",
        year: "1605",
        coverId: 14428305,
        bookNotes:
            "The windmills-as-giants scene is famous for a reason, but what stuck with me more is how Sancho Panza slowly stops just humoring the old man and starts half-believing the fantasy too. It reads as a parody of chivalric romances, but Quixote's insistence on seeing the world as more meaningful than it is starts to feel less foolish and more like a choice by the end.",
    },
    {
        title: "Alice's Adventures in Wonderland",
        author: "Lewis Carroll",
        year: "1865",
        coverId: 10527843,
        bookNotes:
            "Almost nothing in Wonderland follows its own rules for more than a page — the Mad Hatter's tea party, the Cheshire Cat fading to just a grin, the trial where the verdict comes before the evidence. Alice staying reasonable and slightly exasperated through all of it is what makes the nonsense funny instead of just chaotic. The 'it was all a dream' ending feels almost beside the point.",
    },
    {
        title: "The Time Machine",
        author: "H. G. Wells",
        year: "1895",
        coverId: 9009316,
        bookNotes:
            "The gentle, childlike Eloi and the predatory underground Morlocks turn out to be one species split by class into prey and predator — a nasty extrapolation of Victorian inequality. The traveler assumes he's found a peaceful utopia for about five minutes before realizing why the Eloi are so afraid of the dark. Going even further forward, to a dying, silent Earth, is the bleakest gut-punch in the book.",
    },
    {
        title: "The War of the Worlds",
        author: "H. G. Wells",
        year: "1898",
        coverId: 36314,
        bookNotes:
            "The tripods and heat-rays are unstoppable by anything humanity throws at them — artillery, ironclads, none of it matters. What finally kills the Martians is bacteria, something so small no one even thought to be afraid of it. The narrator wandering the emptied, ash-covered Surrey countryside is scarier to me than any of the actual invasion scenes.",
    },
    {
        title: "A Tale of Two Cities",
        author: "Charles Dickens",
        year: "1859",
        coverId: 13301713,
        bookNotes:
            "Sydney Carton spends most of the book as a wasted, self-loathing drunk, which makes his ending — quietly taking Darnay's place at the guillotine for Lucie's sake — land so much harder. The 'it is a far, far better thing' line only works because you've watched him believe he was worth nothing right up until he does the one thing that matters. The Revolution's mob violence is portrayed as both a righteous uprising and a monster that eats its own.",
    },
    {
        title: "Oliver Twist",
        author: "Charles Dickens",
        year: "1837",
        coverId: 13300802,
        bookNotes:
            "Oliver asking for 'more' gruel is the image everyone remembers, but the real engine of the book is Fagin's gang teaching a starving orphan to pick pockets as a kind of found family, twisted as it is. Nancy's death for trying to protect Oliver is the moment the book stops being satire and gets genuinely brutal. His 'true,' more comfortable parentage being revealed at the end always felt like a slightly too-neat bow on a messy story.",
    },
    {
        title: "The Count of Monte Cristo",
        author: "Alexandre Dumas",
        year: "1844",
        coverId: 14566393,
        bookNotes:
            "Dantès spends fourteen years in the Château d'If for a crime he didn't commit, and comes out having turned that entire betrayal into a methodical, patient revenge plan against all three men responsible. What makes it more than a straightforward revenge story is watching him start to question, near the end, whether becoming an instrument of 'Providence' has cost him his own humanity.",
    },
    {
        title: "The Three Musketeers",
        author: "Alexandre Dumas",
        year: "1844",
        coverId: 11929973,
        bookNotes:
            "D'Artagnan starts the book dueling all three musketeers separately before they become inseparable — a great little joke about hot-headed young men. The diamond-studs errand for the Queen is the plot engine, but Milady de Winter is the real threat: cunning, ruthless, and always a step ahead until the very end. 'All for one, one for all' earns its cliché status here.",
    },
    {
        title: "Little Women",
        author: "Louisa May Alcott",
        year: "1868",
        coverId: 8775559,
        bookNotes:
            "Jo turning down Laurie's proposal is the moment I actually respected the book — she knows exactly what she wants (to write, to be herself) and refuses to settle just because it's expected. Beth's illness and death hit differently on a reread, once you know it's coming the whole time. Amy growing from the 'spoiled little sister' into someone genuinely thoughtful is more interesting than I remembered.",
    },
    {
        title: "The Scarlet Letter",
        author: "Nathaniel Hawthorne",
        year: "1850",
        coverId: 5654516,
        bookNotes:
            "Hester wears her shame openly — the embroidered A — while Dimmesdale hides his and it slowly destroys him from the inside, which is the book's whole argument about public versus private guilt. Chillingworth's quiet, patient cruelty as he figures out who the father is and torments him for it is genuinely chilling. Pearl always felt less like a child and more like a walking symbol to me, which I think is intentional but still kept her at arm's length.",
    },
    {
        title: "Heart of Darkness",
        author: "Joseph Conrad",
        year: "1899",
        coverId: 12307847,
        bookNotes:
            "The trip up the Congo is framed as a search for the ivory trader Kurtz, but it plays like a slow unmasking of exactly what colonial 'civilization' actually looks like once no one's watching. Kurtz's 'The horror! The horror!' lands as an verdict on himself, not just a dying man's confusion. Marlow telling this story after the fact, aboard a boat on the Thames, quietly implicates London too.",
    },
    {
        title: "Treasure Island",
        author: "Robert Louis Stevenson",
        year: "1883",
        coverId: 13859660,
        bookNotes:
            "Long John Silver is the character that makes this one stick — genuinely charming, genuinely dangerous, and never fully trustworthy even after he's supposedly switched sides. Jim overhearing the mutiny plot from inside the apple barrel is the kind of lucky, tense set piece the whole book runs on. The treasure itself almost feels beside the point next to who survives to spend it.",
    },
    {
        title: "The Strange Case of Dr Jekyll and Mr Hyde",
        author: "Robert Louis Stevenson",
        year: "1886",
        coverId: 295773,
        bookNotes:
            "Knowing the twist going in almost makes it more interesting — you're watching Utterson piece together something the reader already suspects. Jekyll's own account at the end reframes the whole book: he didn't create Hyde to do evil safely, he created him because the potion let him stop pretending he wasn't already capable of it. The fact that Hyde starts taking over without the potion, near the end, is the real horror.",
    },
    {
        title: "Gulliver's Travels",
        author: "Jonathan Swift",
        year: "1726",
        coverId: 12717083,
        bookNotes:
            "Lilliput's tiny, petty court obsessing over which end of an egg to crack is such a sharp jab at real political squabbling scaled down to absurdity. Brobdingnag flips the joke by making Gulliver himself the small, ridiculous one, describing human wars and cruelty to a giant king who's horrified by them. By the Houyhnhnms section Gulliver's basically disgusted with his own species, which felt like the darkest turn in the book.",
    },
    {
        title: "The Wonderful Wizard of Oz",
        author: "L. Frank Baum",
        year: "1900",
        coverId: 552443,
        bookNotes:
            "The Scarecrow, Tin Man, and Lion each already have the thing they think they're missing — brains, heart, courage — and the book knows it long before they do. The Wizard turning out to be a fraud behind a curtain, not a magician, is a nice twist for a story ostensibly about magic. Dorothy having the power to go home the whole time (the silver shoes) makes the whole journey feel a bit like it was never really about Oz at all.",
    },
    {
        title: "Peter Pan",
        author: "J. M. Barrie",
        year: "1911",
        coverId: 8237052,
        bookNotes:
            "Peter's refusal to grow up reads as a lot more melancholy than the Disney version — he forgets people, forgets his own adventures, forgets Wendy entirely by the time he comes back for her. Captain Hook is almost sympathetic, obsessively terrified of the crocodile and its ticking clock, i.e. of time itself. Wendy choosing to grow up and go home is framed as the actual brave choice, not a loss.",
    },
    {
        title: "The Legend of Sleepy Hollow",
        author: "Washington Irving",
        year: "1820",
        coverId: 8243083,
        bookNotes:
            "Ichabod Crane is superstitious, greedy, and mostly interested in Katrina Van Tassel's family farm — not exactly a sympathetic hero, which makes his fate land more like comeuppance than tragedy. The story never confirms whether the Headless Horseman is real or just Brom Bones in disguise scaring off a rival, and I like that it doesn't bother clearing that up. Either way, Ichabod's gone from Sleepy Hollow for good.",
    },
];

// Curated word pool — enough spread across the four main parts of speech
// (see utils/word/part-of-speech.ts's POS_ORDER) that the Words List's POS filter
// has real variety. Phonetic/exampleSentence are only on some entries, same
// as real dictionary data.
const SEED_WORDS: SeedWord[] = [
    {
        word: "serendipity",
        partOfSpeech: "noun",
        definition: "The occurrence of finding something good without looking for it.",
        phonetic: "/ˌserənˈdɪpɪti/",
        exampleSentence: "Finding this old photograph was pure serendipity.",
    },
    {
        word: "ephemeral",
        partOfSpeech: "adjective",
        definition: "Lasting for a very short time.",
        phonetic: "/ɪˈfɛmərəl/",
        exampleSentence: "The beauty of cherry blossoms is ephemeral.",
    },
    {
        word: "melancholy",
        partOfSpeech: "noun",
        definition: "A deep, pensive, long-lasting sadness.",
        exampleSentence: "A quiet melancholy settled over the empty house.",
    },
    { word: "resilience", partOfSpeech: "noun", definition: "The capacity to recover quickly from difficulties." },
    {
        word: "eloquent",
        partOfSpeech: "adjective",
        definition: "Fluent and persuasive in speaking or writing.",
        phonetic: "/ˈɛləkwənt/",
        exampleSentence: "His eloquent speech moved the entire audience.",
    },
    {
        word: "ambiguous",
        partOfSpeech: "adjective",
        definition: "Open to more than one interpretation.",
        phonetic: "/æmˈbɪɡjuəs/",
        exampleSentence: "The instructions were so ambiguous that no one knew what to do.",
    },
    {
        word: "tenacious",
        partOfSpeech: "adjective",
        definition: "Persisting firmly, not readily giving up.",
        phonetic: "/təˈneɪʃəs/",
        exampleSentence: "The tenacious reporter refused to give up on the story.",
    },
    {
        word: "vivid",
        partOfSpeech: "adjective",
        definition: "Producing powerful feelings or clear images in the mind.",
        phonetic: "/ˈvɪvɪd/",
        exampleSentence: "She had a vivid memory of her first day at school.",
    },
    {
        word: "profound",
        partOfSpeech: "adjective",
        definition: "Very great or intense; having deep insight.",
        phonetic: "/prəˈfaʊnd/",
    },
    {
        word: "meticulous",
        partOfSpeech: "adjective",
        definition: "Showing great attention to detail; very careful.",
        phonetic: "/məˈtɪkjələs/",
        exampleSentence: "He kept meticulous records of every transaction.",
    },
    {
        word: "candid",
        partOfSpeech: "adjective",
        definition: "Truthful and straightforward; frank.",
        phonetic: "/ˈkændɪd/",
        exampleSentence: "She gave a candid answer, even though it wasn't flattering.",
    },
    {
        word: "perseverance",
        partOfSpeech: "noun",
        definition: "Persistence in doing something despite difficulty.",
        phonetic: "/ˌpɜrsəˈvɪrəns/",
        exampleSentence: "Only through perseverance did she finally pass the exam.",
    },
    {
        word: "whimsical",
        partOfSpeech: "adjective",
        definition: "Playfully quaint or fanciful.",
        exampleSentence: "The garden was full of whimsical sculptures shaped like animals.",
    },
    { word: "diligent", partOfSpeech: "adjective", definition: "Showing care and conscientiousness in one's work." },
    {
        word: "wander",
        partOfSpeech: "verb",
        definition: "To walk slowly without a fixed direction or purpose.",
        phonetic: "/ˈwɑndər/",
        exampleSentence: "She loved to wander the old city streets.",
    },
    {
        word: "linger",
        partOfSpeech: "verb",
        definition: "To stay in a place longer than necessary.",
        phonetic: "/ˈlɪŋɡər/",
        exampleSentence: "The smell of fresh bread lingered in the kitchen all morning.",
    },
    { word: "ponder", partOfSpeech: "verb", definition: "To think about something carefully." },
    {
        word: "flourish",
        partOfSpeech: "verb",
        definition: "To grow or develop in a healthy or vigorous way.",
        exampleSentence: "The small business began to flourish after the renovation.",
    },
    {
        word: "conceal",
        partOfSpeech: "verb",
        definition: "To keep something from being seen or known.",
        phonetic: "/kənˈsil/",
        exampleSentence: "She tried to conceal her disappointment with a smile.",
    },
    {
        word: "beckon",
        partOfSpeech: "verb",
        definition: "To signal someone to approach or follow.",
        phonetic: "/ˈbɛkən/",
        exampleSentence: "The warm lights of home beckoned him from across the field.",
    },
    { word: "murmur", partOfSpeech: "verb", definition: "To say something in a low, indistinct voice." },
    {
        word: "glisten",
        partOfSpeech: "verb",
        definition: "To shine with a sparkling light.",
        phonetic: "/ˈɡlɪsən/",
        exampleSentence: "Dew glistened on the grass in the early morning sun.",
    },
    {
        word: "unravel",
        partOfSpeech: "verb",
        definition: "To undo twisted threads, or to investigate and solve.",
        phonetic: "/ʌnˈrævəl/",
        exampleSentence: "It took months for detectives to unravel the mystery.",
    },
    { word: "kindle", partOfSpeech: "verb", definition: "To start a fire, or to arouse a feeling." },
    {
        word: "quaint",
        partOfSpeech: "adjective",
        definition: "Attractively unusual or old-fashioned.",
        phonetic: "/kweɪnt/",
        exampleSentence: "They stayed in a quaint little cottage by the sea.",
    },
    {
        word: "solitude",
        partOfSpeech: "noun",
        definition: "The state of being alone.",
        phonetic: "/ˈsɑlɪˌtud/",
        exampleSentence: "He treasured the solitude of his early morning walks.",
    },
    {
        word: "wistful",
        partOfSpeech: "adjective",
        definition: "Having a feeling of vague or regretful longing.",
        exampleSentence: "She gave a wistful smile at the mention of her childhood home.",
    },
    {
        word: "gregarious",
        partOfSpeech: "adjective",
        definition: "Fond of company; sociable.",
        phonetic: "/ɡrɪˈɡɛriəs/",
        exampleSentence: "He was gregarious by nature, always the first to strike up a conversation.",
    },
    {
        word: "obscure",
        partOfSpeech: "adjective",
        definition: "Not clearly expressed or easily understood; little known.",
    },
    {
        word: "luminous",
        partOfSpeech: "adjective",
        definition: "Full of or shedding light; glowing.",
        phonetic: "/ˈlumɪnəs/",
        exampleSentence: "The luminous moon lit up the entire valley.",
    },
    { word: "fervent", partOfSpeech: "adjective", definition: "Having or displaying passionate intensity." },
    {
        word: "austere",
        partOfSpeech: "adjective",
        definition: "Severe or strict in manner or appearance; simple, without luxury.",
        phonetic: "/ɔˈstɪr/",
        exampleSentence: "The monastery's austere rooms had nothing but a bed and a chair.",
    },
    {
        word: "benevolent",
        partOfSpeech: "adjective",
        definition: "Well-meaning and kindly.",
        phonetic: "/bəˈnɛvələnt/",
        exampleSentence: "The benevolent old man donated most of his fortune to charity.",
    },
    {
        word: "candor",
        partOfSpeech: "noun",
        definition: "The quality of being open and honest.",
        phonetic: "/ˈkændər/",
        exampleSentence: "I appreciate your candor, even when the truth is hard to hear.",
    },
    {
        word: "clarity",
        partOfSpeech: "noun",
        definition: "The quality of being clear, coherent, and easy to understand.",
        phonetic: "/ˈklærɪti/",
        exampleSentence: "Her explanation brought sudden clarity to a confusing topic.",
    },
    {
        word: "curiosity",
        partOfSpeech: "noun",
        definition: "A strong desire to know or learn something.",
        phonetic: "/ˌkjʊriˈɑsɪti/",
        exampleSentence: "Curiosity led her to open every drawer in the old desk.",
    },
    {
        word: "despair",
        partOfSpeech: "noun",
        definition: "The complete loss or absence of hope.",
        phonetic: "/dɪˈspɛr/",
        exampleSentence: "He felt a wave of despair as the deadline passed.",
    },
    {
        word: "elation",
        partOfSpeech: "noun",
        definition: "Great happiness and excitement.",
        phonetic: "/ɪˈleɪʃən/",
        exampleSentence: "There was pure elation on her face when she opened the letter.",
    },
    {
        word: "fortitude",
        partOfSpeech: "noun",
        definition: "Courage in pain or adversity.",
        phonetic: "/ˈfɔrtɪˌtud/",
        exampleSentence: "It took great fortitude to keep going after the injury.",
    },
    { word: "harmony", partOfSpeech: "noun", definition: "A pleasing combination or arrangement of elements." },
    {
        word: "integrity",
        partOfSpeech: "noun",
        definition: "The quality of being honest and having strong moral principles.",
        phonetic: "/ɪnˈtɛɡrɪti/",
        exampleSentence: "Everyone respected him for his integrity.",
    },
    {
        word: "jubilant",
        partOfSpeech: "adjective",
        definition: "Feeling or expressing great happiness and triumph.",
        phonetic: "/ˈdʒubɪlənt/",
        exampleSentence: "The team was jubilant after their unexpected victory.",
    },
    { word: "keen", partOfSpeech: "adjective", definition: "Having or showing eagerness or enthusiasm." },
    {
        word: "languid",
        partOfSpeech: "adjective",
        definition: "Displaying or having a disinclination for physical exertion.",
        phonetic: "/ˈlæŋɡwɪd/",
        exampleSentence: "They spent a languid afternoon by the pool, doing nothing at all.",
    },
    {
        word: "meander",
        partOfSpeech: "verb",
        definition: "To follow a winding course, or to wander aimlessly.",
        phonetic: "/miˈændər/",
        exampleSentence: "The trail meanders along the riverbank for several miles.",
    },
    {
        word: "nostalgia",
        partOfSpeech: "noun",
        definition: "A sentimental longing for the past.",
        phonetic: "/nəˈstældʒə/",
        exampleSentence: "The old song filled her with nostalgia for summers long past.",
    },
    {
        word: "opulent",
        partOfSpeech: "adjective",
        definition: "Ostentatiously rich and luxurious.",
        phonetic: "/ˈɑpjələnt/",
        exampleSentence: "The hotel lobby was almost absurdly opulent.",
    },
    {
        word: "placid",
        partOfSpeech: "adjective",
        definition: "Not easily upset or excited; calm and peaceful.",
        phonetic: "/ˈplæsɪd/",
        exampleSentence: "The lake was placid at dawn, without a single ripple.",
    },
    {
        word: "quiver",
        partOfSpeech: "verb",
        definition: "To shake with a slight rapid motion.",
        phonetic: "/ˈkwɪvər/",
        exampleSentence: "Her voice began to quiver as she read the letter aloud.",
    },
    {
        word: "resolute",
        partOfSpeech: "adjective",
        definition: "Admirably purposeful and determined.",
        phonetic: "/ˈrɛzəˌlut/",
        exampleSentence: "He remained resolute despite everyone telling him to quit.",
    },
    {
        word: "solace",
        partOfSpeech: "noun",
        definition: "Comfort in a time of distress or sadness.",
        phonetic: "/ˈsɑlɪs/",
        exampleSentence: "She found solace in long walks through the woods.",
    },
    {
        word: "tranquil",
        partOfSpeech: "adjective",
        definition: "Free from disturbance; calm.",
        phonetic: "/ˈtræŋkwɪl/",
        exampleSentence: "The garden was a tranquil escape from the noisy city.",
    },
    {
        word: "undulate",
        partOfSpeech: "verb",
        definition: "To move with a smooth wave-like motion.",
        phonetic: "/ˈʌndʒəˌleɪt/",
        exampleSentence: "The wheat fields undulated gently in the breeze.",
    },
    {
        word: "vex",
        partOfSpeech: "verb",
        definition: "To make someone feel annoyed or worried.",
        phonetic: "/vɛks/",
        exampleSentence: "The constant delays began to vex even the most patient passengers.",
    },
    { word: "wane", partOfSpeech: "verb", definition: "To decrease in size, extent, or degree." },
    {
        word: "yearn",
        partOfSpeech: "verb",
        definition: "To have an intense feeling of longing for something.",
        phonetic: "/jɜrn/",
        exampleSentence: "He yearned to return to the mountains where he grew up.",
    },
    {
        word: "zealous",
        partOfSpeech: "adjective",
        definition: "Having or showing great energy or enthusiasm for a cause.",
        phonetic: "/ˈzɛləs/",
        exampleSentence: "The new volunteer was almost too zealous, showing up before anyone else.",
    },
    {
        word: "boldly",
        partOfSpeech: "adverb",
        definition: "In a confident and courageous way.",
        phonetic: "/ˈboʊldli/",
        exampleSentence: "She boldly stepped onto the stage without a script.",
    },
    {
        word: "gracefully",
        partOfSpeech: "adverb",
        definition: "In a way that shows elegance and smoothness of movement.",
    },
    {
        word: "reluctantly",
        partOfSpeech: "adverb",
        definition: "In an unwilling or hesitant manner.",
        phonetic: "/rɪˈlʌktəntli/",
        exampleSentence: "He reluctantly agreed to give the speech.",
    },
    {
        word: "utterly",
        partOfSpeech: "adverb",
        definition: "Completely and absolutely.",
        phonetic: "/ˈʌtərli/",
        exampleSentence: "The plan was utterly ruined by the sudden storm.",
    },
    {
        word: "swiftly",
        partOfSpeech: "adverb",
        definition: "Quickly, rapidly.",
        phonetic: "/ˈswɪftli/",
        exampleSentence: "The news spread swiftly through the small town.",
    },
    {
        word: "cautiously",
        partOfSpeech: "adverb",
        definition: "In a careful, prudent manner.",
        exampleSentence: "She cautiously opened the old, creaking door.",
    },
    {
        word: "earnestly",
        partOfSpeech: "adverb",
        definition: "In a sincere and heartfelt way.",
        phonetic: "/ˈɜrnəstli/",
        exampleSentence: "He earnestly apologized for the misunderstanding.",
    },
    {
        word: "wearily",
        partOfSpeech: "adverb",
        definition: "In a tired manner.",
        phonetic: "/ˈwɪrəli/",
        exampleSentence: "She wearily climbed the last flight of stairs.",
    },
];

const SEED_LANGUAGES: string[] = ["en", "en", "en", "en", "nl", "es", "fr"]; // mostly English, a few others in the mix

// Curated sentence + plain-language meaning pairs for the Analyze history.
const SEED_ANALYSES: SeedAnalysis[] = [
    {
        text: "It was the best of times, it was the worst of times.",
        meaning: "Life held both great joy and great hardship at once.",
    },
    {
        text: "He was drowning in time, and the shore kept moving.",
        meaning: "He felt overwhelmed and unable to catch up, no matter how hard he tried.",
    },
    {
        text: "She had a habit of speaking in half-finished thoughts.",
        meaning: "She often trailed off before completing what she meant to say.",
    },
    {
        text: "The city wore its history like a threadbare coat.",
        meaning: "The city's age and past were visible everywhere, worn and faded.",
    },
    {
        text: "Hope is the thing with feathers.",
        meaning: "Hope is delicate and light, like a bird, but it keeps us going.",
    },
    {
        text: "The silence between them said more than words could.",
        meaning: "What went unspoken carried more meaning than anything said aloud.",
    },
    {
        text: "He wore his failures like medals.",
        meaning: "He was strangely proud of his past mistakes instead of ashamed of them.",
    },
    {
        text: "Time is a thief that steals without hurry.",
        meaning: "Time takes things from us slowly and quietly, but inevitably.",
    },
    {
        text: "Her laughter was a room filling with light.",
        meaning: "Her laughter made everything around her feel brighter and warmer.",
    },
    {
        text: "The old house exhaled dust with every opened door.",
        meaning: "The house was long unused, and opening it revealed clear signs of neglect.",
    },
    {
        text: "He spoke softly, but his words carried like thunder.",
        meaning: "Even though he wasn't loud, what he said had a powerful impact.",
    },
    {
        text: "Grief is love with nowhere left to go.",
        meaning: "Grief comes from love that can no longer be given to the person who died.",
    },
    { text: "The road ahead blurred into promise and doubt.", meaning: "The future felt both hopeful and uncertain." },
    {
        text: "She carried her homeland in the folds of her accent.",
        meaning: "Her way of speaking still revealed where she originally came from.",
    },
    {
        text: "Every ending is a door standing slightly ajar.",
        meaning: "Endings often leave room for something new to begin.",
    },
    {
        text: "The garden remembered every hand that had tended it.",
        meaning: "The garden's condition reflected the care it had received over time.",
    },
    {
        text: "His silence was louder than any argument.",
        meaning: "The fact that he said nothing spoke volumes on its own.",
    },
    {
        text: "She measured her days in cups of coffee and unread mail.",
        meaning: "Her daily routine was quiet and repetitive, marked by small habits.",
    },
    {
        text: "The mountains kept their secrets in the mist.",
        meaning: "Some things about the mountains remained mysterious and hidden.",
    },
    {
        text: "He learned to read the weather in his mother's eyes.",
        meaning: "He became skilled at sensing his mother's mood before she said anything.",
    },
];

/**
 * Builds one fake ReadListBook for the given seed index. Cycles through
 * SEED_BOOKS for title/author/year, and READ_STATUS_ORDER for status, so a
 * large seed still gets an even, predictable spread of both.
 *
 * @param index - The book's position in the seeded set (0-based).
 * @returns The generated book.
 */
function buildSeedBook(index: number): ReadListBook {
    const source = SEED_BOOKS[index % SEED_BOOKS.length];
    const status = READ_STATUS_ORDER[index % READ_STATUS_ORDER.length];
    // Spread addedAt across the past ~6 months so "Recently added" sorting has
    // something real to show, instead of every book sharing one timestamp.
    const addedAt = Date.now() - randomInt(0, 180) * 24 * 60 * 60 * 1000;

    const book: ReadListBook = {
        key: `seed-${index}`,
        title: source.title,
        author: source.author,
        year: source.year,
        // A bare numeric id (not a URI) — coverUri() turns this into a real
        // covers.openlibrary.org URL, same as a book added via search.
        cover_i: String(source.coverId),
        status,
        addedAt,
    };

    if (status === "read") {
        book.rating = randomInt(0, 20) / 4; // 0–5 in quarter steps
        // Only some read books get a review/notes — most real books don't.
        if (Math.random() < 0.5) {
            book.review = "A memorable read — worth revisiting.";
        }
        if (Math.random() < 0.3) {
            book.bookNotes = source.bookNotes;
        }
    }
    return book;
}

/**
 * Builds up to `count` fake words from SEED_WORDS without repeats, since book.tsx uses
 * the word as its list key.
 *
 * @param count - How many words to generate (capped at SEED_WORDS.length).
 * @returns The generated words, each word appearing at most once.
 */
function buildSeedWords(count: number): WordEntry[] {
    const sources = shuffle(SEED_WORDS).slice(0, Math.min(count, SEED_WORDS.length));
    const words: WordEntry[] = [];
    for (const source of sources) {
        const entry: WordEntry = {
            word: source.word,
            phonetic: source.phonetic,
            partOfSpeech: source.partOfSpeech,
            definition: source.definition,
            exampleSentence: source.exampleSentence,
            addedAt: Date.now() - randomInt(0, 180) * 24 * 60 * 60 * 1000,
            sourceLanguage: pick(SEED_LANGUAGES),
        };
        // Only some words get a saved sentence/notes — most real words don't.
        if (Math.random() < 0.4) {
            entry.sentence = source.exampleSentence ?? `I came across "${source.word}" while reading.`;
        }
        if (Math.random() < 0.15) {
            entry.notes = "Looked this up more than once — still learning it.";
        }
        words.push(entry);
    }
    return words;
}

/**
 * Builds practice stats for a random part of the words, so the Stats screen shows a mix
 * of practiced and never-practiced words.
 *
 * @param words - Every seeded word's lowercased, trimmed text, across all books.
 * @returns Stats for roughly half of `words`.
 */
function buildSeedMemoryStats(words: Set<string>): WordStat[] {
    const stats: WordStat[] = [];
    for (const word of words) {
        // Only some words have been practiced at all — most real words haven't yet.
        if (Math.random() >= 0.5) {
            continue;
        }
        const total = randomInt(1, 8);
        const knewIt = randomInt(0, total);
        stats.push({
            word,
            knewIt,
            stillLearning: total - knewIt,
            // More recent than addedAt's 180-day spread — practice happens after adding.
            lastReviewedAt: Date.now() - randomInt(0, 14) * 24 * 60 * 60 * 1000,
        });
    }
    return stats;
}

/**
 * Builds the seeded sentence-analysis history, capped at MAX_ANALYSES_ENTRIES
 * (matching the real app's own cap — see analysis-storage.ts).
 *
 * @returns The generated analysis history, newest first.
 */
function buildSeedAnalyses(): AnalysisHistoryEntry[] {
    return SEED_ANALYSES.slice(0, MAX_ANALYSES_ENTRIES).map((entry, i) => ({
        text: entry.text,
        lang: "en",
        analysis: { meaning: entry.meaning },
        createdAt: Date.now() - i * 60 * 60 * 1000, // spaced an hour apart, newest first
    }));
}

/**
 * Replaces all book data with generated test data of the given size.
 *
 * @param size - Which preset to generate ("small" | "medium" | "large").
 * @returns How many books/words/analyses/stat-carrying words were written.
 */
export async function seedTestData(size: SeedSize): Promise<SeedResult> {
    await clearAllBookData();

    const config = SEED_SIZES[size];
    const books: ReadListBook[] = [];
    const wordEntries: [string, string][] = [];
    const allWordTexts = new Set<string>();
    let totalWords = 0;

    for (let i = 0; i < config.amountOfbooks; i++) {
        const book = buildSeedBook(i);
        books.push(book);

        const words = buildSeedWords(randomInt(config.minWords, config.maxWords));
        totalWords += words.length;
        words.forEach((word) => allWordTexts.add(word.word.trim().toLowerCase()));
        wordEntries.push([`words_${book.key}`, JSON.stringify(words)]);
    }

    await setReadList(books);
    // One bulk write for every book's words, not setWords() in a loop — the
    // "large" preset would otherwise be 200 sequential AsyncStorage round-trips.
    // Mirrors words-storage.ts's own multiGet/multiRemove bulk-write precedent.
    await AsyncStorage.multiSet(wordEntries);

    const analyses = buildSeedAnalyses();
    await setAnalysisHistory(analyses);

    const memoryStats = buildSeedMemoryStats(allWordTexts);
    await setMemoryStats(memoryStats);

    return {
        books: books.length,
        words: totalWords,
        analyses: analyses.length,
        wordsWithStats: memoryStats.length,
    };
}
