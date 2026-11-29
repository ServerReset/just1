#!/usr/bin/env python3
"""brain.py - word lists and word equivalence for just one!"""
from __future__ import annotations

import re

def _stem(w: str) -> str:
    w = w.lower()
    if w.endswith("ies") and len(w) > 4:
        return w[:-3] + "y"
    if w.endswith("ing") and len(w) > 5:
        b = w[:-3]
        if len(b) > 2 and b[-1] == b[-2]:
            b = b[:-1]
        return b
    if w.endswith("ed") and len(w) > 4:
        b = w[:-2]
        if len(b) > 2 and b[-1] == b[-2]:
            b = b[:-1]
        return b
    if w.endswith("es") and len(w) > 4:
        b = w[:-2]
        if b.endswith(("s", "x", "z", "ch", "sh")):
            return b
        return w[:-1]
    if w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        return w[:-1]
    if w.endswith("ly") and len(w) > 4:
        return w[:-2]
    return w


def equivalent(a, b) -> bool:
    if not a or not b:
        return False
    clean = lambda s: re.sub(r"[^a-z0-9' -]", "", str(s).lower()).strip()
    return _stem(clean(a)) == _stem(clean(b))


# ── word lists for the hosted game ──────────────────────────────────────────
EASY = """apple banana orange grape lemon strawberry watermelon potato tomato carrot
onion bread cheese butter egg milk coffee tea water sugar salt pizza burger pasta
rice soup salad chocolate cookie cake honey ice fire rain snow wind sun moon star
cloud mountain ocean river lake forest desert island beach volcano storm rainbow
flower tree grass leaf seed rose cactus mushroom dog cat horse cow pig chicken sheep
lion tiger elephant monkey bear wolf fox rabbit mouse frog snake fish bird owl penguin
whale shark bee butterfly spider ant house door window chair table bed pillow lamp
clock key lock book pen paper phone computer television camera radio umbrella shoe
sock hat shirt pants glasses watch ring necklace mirror brush soap towel toothbrush
fork knife spoon plate cup bottle box bag basket ball bat racket net bicycle car bus
train plane boat ship rocket bridge road city school hospital library museum park
garden farm castle tower lighthouse windmill factory market kitchen bathroom bedroom
office airport station church doctor teacher chef farmer pilot robot engine wheel
gear battery magnet hammer saw nail rope ladder broom bucket clock calendar letter
envelope stamp newspaper magazine dictionary pencil eraser ruler scissors glue paint
crayon music song guitar piano drum violin trumpet flute microphone speaker headphones
movie theater game puzzle dice chess cards balloon gift party birthday wedding holiday
summer winter spring autumn morning night dream sleep laugh smile cry love baby friend
family money gold diamond treasure map compass telescope microscope""".split()

HARD = """trivial pursuit paradox irony entropy algorithm theorem proof vector matrix
quantum gravity orbit eclipse comet galaxy asteroid nebula telescope microscope
democracy monarchy revolution treaty election parliament citizen justice freedom
liberty courage patience wisdom memory imagination nostalgia ambition destiny fate
chaos balance harmony rhythm melody symphony architecture sculpture literature poetry
metaphor satire tragedy comedy myth legend folklore ritual tradition culture language
alphabet grammar syntax dialect accent translation philosophy logic ethics psychology
biology chemistry physics geology astronomy geography history economy inflation
currency investment mortgage insurance pension salary tax budget deficit surplus
diplomacy negotiation compromise conflict alliance rivalry betrayal loyalty honor
pride envy jealousy grief sorrow anxiety courage resilience empathy sympathy apathy
serendipity coincidence probability statistics average median outlier pattern
fractal symmetry dimension infinity zero negative absolute relative""".split()

STANDARD = list(dict.fromkeys(EASY + HARD + """bear deer eagle falcon turtle dolphin
octopus crab lobster butterfly dragon unicorn wizard witch vampire zombie pirate knight
sword shield crown throne dungeon arrow bow target race marathon swim dance sing jump
climb throw catch run walk fly drive read write draw cook bake wash clean open close
break fix build buy sell lend borrow give take find lose win play work rest eat drink
wake think know learn teach help save spend start finish stop wait hurry forget
remember mountain valley cave waterfall glacier swamp jungle savanna tundra reef
peninsula harbor canal tunnel railway subway highway village town capital kingdom empire
castle palace temple mosque cathedral synagogue pyramid colosseum statue fountain
lighthouse windmill bridge dam aqueduct skyscraper stadium arena theater cinema
restaurant cafe bakery butcher pharmacy hospital clinic school university college
kindergarten playground zoo aquarium planetarium observatory laboratory workshop
warehouse garage attic basement balcony chimney fireplace staircase elevator escalator
corridor lobby rooftop courtyard garden greenhouse orchard vineyard barn stable
harbor anchor sail mast deck crew captain voyage journey expedition adventure
compass map atlas globe passport suitcase ticket itinerary hotel hostel resort
campfire tent sleeping bag backpack flashlight lantern candle match lighter
""".split()))

COMPLEX = list(dict.fromkeys("""abhor absurd acumen adamant adroit aesthetic affable alacrity allegory alleviate ambivalent anachronism anomaly antipathy apathy arbitrary archaic arduous articulate ascetic astute audacious austere benevolent bewilder bizarre boisterous brevity cacophony candor capricious catalyst caustic censure chronic clairvoyant clandestine coalesce cogent coherent complacent compendium conciliatory condescending conducive congruent conundrum convoluted corroborate cryptic culminate cynical dauntless debacle deference delineate demagogue denounce deride desolate despondent detrimental dichotomy didactic diffuse dilapidated diligent dissonance divergent dogmatic dubious ebullient eclectic effervescent efficacy elaborate eloquent elucidate elusive emaciated embellish emulate enigma ephemeral epitome equivocal eradicate esoteric eulogy euphoria exacerbate exasperate exemplary exhaustive exorbitant expedient explicit extol extravagant fabricate facilitate fallacious fastidious feasible fervent flamboyant fluctuate formidable fortitude frugal futile garrulous grandiose gregarious hackneyed halcyon harangue harmonious hedonistic heresy hierarchy hypothesis idiosyncrasy immutable impartial impeccable impervious impetus implicit inconsequential incongruous indigenous indolent ineffable inevitable infer ingenious innate innocuous insipid integral intricate introspection inundate irascible ironic itinerant jubilant juxtapose kindle labyrinth laconic languid latent laudable lethargic levity lucid lucrative magnanimous malleable meander melancholy meticulous mitigate mollify mundane myriad nebulous nonchalant notorious nuance oblivious obscure obstinate ominous onerous opaque opulent ostentatious palpable paradox paramount partisan patronize pejorative perilous peripheral perpetual perplex persevere pertinent pervasive petulant phenomenon placate plausible poignant ponder pragmatic precarious precedence precocious predicament predominant prejudice preliminary premise proponent prosperous provoke prudent pugnacious quandary quell querulous quintessential quixotic rambunctious rancor rebuke reciprocal reclusive redundant refute reiterate reluctant remedy reminiscent render replete repudiate resilient resolute respite reticent reverent rhetoric rigorous robust rudimentary sagacious salient sanction satirical scarcity scrutinize sedentary serene skeptical solace solicit sophisticated sparse sporadic squander stagnant staunch stringent subtle succinct superficial superfluous surreptitious susceptible tacit tangible tedious tenacious tentative threshold timid tolerate tranquil transcend transient trepidation trivial turbulent ubiquitous unanimous undermine uniform unravel unprecedented unstable upheaval utilitarian vague valiant vehement venerate veracity verbose versatile viable vigilant vindicate virulent vivacious volatile voracious vulnerable wary whimsical wield zealous""".split()))

NOUNS = list(dict.fromkeys("""apple banana orange grape lemon strawberry watermelon pineapple peach cherry potato tomato carrot onion garlic pepper mushroom bread cheese butter egg milk coffee tea water juice sugar salt honey pizza burger pasta rice soup salad sandwich cookie cake chocolate candy popcorn ice fire rain snow wind sun moon star cloud mountain volcano ocean river lake forest desert island beach storm rainbow flower tree grass leaf seed rose cactus dog cat horse cow pig chicken sheep goat duck lion tiger elephant monkey bear wolf fox rabbit mouse frog snake fish bird owl penguin whale shark bee butterfly spider ant house door window chair table bed pillow blanket lamp clock key lock book pen pencil paper phone computer television camera radio umbrella shoe sock hat shirt pants glasses watch ring necklace mirror brush soap towel toothbrush fork knife spoon plate cup bottle box bag basket ball bat racket net bicycle car bus train plane boat ship rocket bridge road city school hospital library museum park garden farm castle tower lighthouse windmill factory market kitchen bathroom bedroom office airport station church doctor teacher chef farmer pilot robot engine wheel gear battery magnet hammer saw nail rope ladder broom bucket calendar letter envelope stamp newspaper magazine dictionary eraser ruler scissors glue paint crayon music song guitar piano drum violin trumpet flute microphone speaker headphones movie theater game puzzle dice chess cards balloon gift party birthday wedding holiday summer winter spring autumn morning night dream baby friend family money gold diamond treasure map compass telescope microscope airplane helicopter tractor ambulance firetruck pyramid statue fountain cave waterfall glacier jungle savanna reef peninsula harbor canal tunnel railway subway highway village town capital kingdom empire palace temple cathedral pyramid stadium arena cinema restaurant cafe bakery butcher pharmacy clinic university college playground zoo aquarium observatory laboratory workshop warehouse garage attic basement balcony chimney fireplace staircase elevator corridor lobby rooftop courtyard greenhouse orchard vineyard barn stable anchor sail mast deck crew captain voyage journey expedition adventure atlas globe passport suitcase ticket hotel resort campfire tent backpack flashlight lantern candle match lighter""".split()))
HARD = list(dict.fromkeys(HARD + COMPLEX))

COMMON = list(dict.fromkeys("""run jump laugh smile cry sing dance swim climb throw catch drive read write draw cook bake wash clean open close break fix build buy sell lend borrow give take find lose win play work rest eat drink sleep wake think know learn teach help save spend start finish stop wait hurry forget remember happy sad angry scared funny quiet loud fast slow hot cold warm wet dry soft bright dark heavy sharp sweet sour salty bitter fresh rotten empty full dirty rich poor young old new big small tall short wide narrow deep shallow strong weak brave shy kind mean clever silly lazy busy calm wild gentle rough smooth early late near far high low above below inside outside always never often seldom quickly slowly softly loudly carefully suddenly quietly together alone maybe almost quite really again soon later now then here everywhere nowhere somewhere forward backward upward downward""".split()))

TIERS = [
    {"level": 1, "id": "easy", "label": "easy", "hint": "concrete everyday nouns",
     "words": NOUNS},
    {"level": 2, "id": "normal", "label": "normal", "hint": "nouns plus everyday verbs and adjectives",
     "words": list(dict.fromkeys(NOUNS + COMMON))},
    {"level": 3, "id": "broad", "label": "broad", "hint": "the full standard mix",
     "words": STANDARD},
    {"level": 4, "id": "hard", "label": "hard", "hint": "abstract and less common",
     "words": HARD},
    {"level": 5, "id": "brutal", "label": "brutal", "hint": "the longest advanced words",
     "words": [w for w in HARD if len(w) >= 9]},
]


def words_for_difficulty(level: int) -> list[str]:
    level = max(1, min(5, int(level or 1)))
    return list(TIERS[level - 1]["words"])


def tier_id(level: int) -> str:
    level = max(1, min(5, int(level or 1)))
    return TIERS[level - 1]["id"]


def tier_label(level: int) -> str:
    level = max(1, min(5, int(level or 1)))
    return TIERS[level - 1]["label"]


def tier_hint(level: int) -> str:
    level = max(1, min(5, int(level or 1)))
    return TIERS[level - 1]["hint"]
