"""The great feasts in the daily games: writes public/data/feasts.json.

  python3 scripts/build_feast_games.py

On a great feast (the calendar's ids: public/data/calendar.json decides the dates, every year) the games turn to it:
Scripture Squares shows the feast's own grid (scripts/crossword/feasts_<lang>.txt), Five Loaves draws its word from
the short lists below; both games wear a small badge with the label below. (The other games stay as they are: they
keep clear of each other's answers within a week, so changing one feast day there would move the days after it.)
Everything here is chosen by hand and checked: every word a valid five-letter guess in its language and one a player
would accept as an answer (no plurals, no verb forms), every reference a real verse. Exits 1 on any problem.

The Five Loaves lists are walked one word a year, so a feast does not repeat its word in the years nearby; a word
another of the day's games hides is passed over (games.js).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
sys.path.insert(0, str(ROOT / "scripts" / "crossword"))
import build as B  # noqa: E402  (the Bible text, for the references)

# word, shown (Spanish accents), explanation, reference. A Kids entry adds the clue shown while playing.
L = lambda w, explain, ref="", shown=None: {"w": w, **({"shown": shown} if shown else {}), "explain": explain, "ref": ref}
K = lambda w, hint, explain, ref="", shown=None: {"w": w, **({"shown": shown} if shown else {}), "hint": hint, "explain": explain, "ref": ref}

FEASTS = {
    "nativity": {
        "label": {"en": "Christmas puzzle", "es": "Juego de Navidad"},
        "loaves": {
            "en": [L("CHILD", "Isaiah foretold it: a child is born to us, a son is given, and he is called Prince of Peace.", "isa 9:6"),
                   L("ANGEL", "An angel of the Lord brought the shepherds good news of great joy for all the people.", "luk 2:10"),
                   L("GLORY", "The angels sang glory to God in the highest, and peace on earth.", "luk 2:14"),
                   L("BIRTH", "Matthew tells how the birth of Jesus Christ came about, through Mary and the Holy Spirit.", "mat 1:18")],
            "es": [L("BELEN", "Jesús nació en Belén de Judea, la ciudad de David, como lo habían anunciado los profetas.", "mat 2:1", "BELÉN"),
                   L("ANGEL", "Un ángel del Señor les anunció a los pastores una gran alegría para todo el pueblo.", "luk 2:10", "ÁNGEL"),
                   L("OVEJA", "Los pastores cuidaban de noche sus ovejas cuando la gloria del Señor los envolvió de luz.", "luk 2:8")],
        },
        "kloaves": {
            "en": [K("ANGEL", "God's messenger who told the shepherds the good news.", "The angel said: do not be afraid, I bring you good news of great joy!", "luk 2:10"),
                   K("SHEEP", "The shepherds were taking care of these at night.", "Shepherds were watching their sheep in the fields when the angels came.", "luk 2:8")],
            "es": [K("BELEN", "El pueblo donde nació Jesús.", "Jesús nació en Belén, la ciudad del rey David.", "luk 2:4", "BELÉN"),
                   K("BURRO", "Un animal de granja de orejas largas que se ve en el nacimiento.", "En muchos nacimientos ponemos un burro y un buey junto al pesebre, calentando al Niño Jesús."),
                   K("OVEJA", "Los pastores las cuidaban de noche.", "Los pastores cuidaban sus ovejas cuando los ángeles les dieron la buena noticia.", "luk 2:8")],
        },
    },
    "holy_family": {
        "label": {"en": "Holy Family puzzle", "es": "Juego de la Sagrada Familia"},
        "loaves": {
            "en": [L("HONOR", "Honor your father and your mother: the first commandment that comes with a promise.", "eph 6:2"),
                   L("HOUSE", "Found in the Temple at twelve, Jesus asked: did you not know I must be in my Father's house?", "luk 2:49"),
                   L("EGYPT", "Warned in a dream, Joseph took the child and his mother by night and fled to Egypt.", "mat 2:14")],
            "es": [L("HOGAR", "Jesús volvió con María y José a su hogar en Nazaret, y les obedecía.", "luk 2:51"),
                   L("PADRE", "María le dijo a Jesús en el Templo: tu padre y yo te buscábamos angustiados.", "luk 2:48"),
                   L("MADRE", "Su madre guardaba todas estas cosas en su corazón.", "luk 2:51")],
        },
        "kloaves": {
            "en": [K("HOUSE", "The place where a family lives.", "Jesus grew up in a little house in Nazareth with Mary and Joseph.", "luk 2:51"),
                   K("HONOR", "God asks us to ___ our father and mother.", "Honoring our parents is one of the Ten Commandments.", "exo 20:12")],
            "es": [K("HOGAR", "La casa donde vive una familia.", "Jesús creció en su hogar de Nazaret, con María y José.", "luk 2:51"),
                   K("PADRE", "Papá.", "San José cuidó a Jesús como un padre bueno y trabajador.", "mat 13:55")],
        },
    },
    "mother_of_god": {
        "label": {"en": "Mother of God puzzle", "es": "Juego de María, Madre de Dios"},
        "loaves": {
            "en": [L("HEART", "Mary kept all these things, pondering them in her heart.", "luk 2:19"),
                   L("PEACE", "The year begins with the old blessing: the Lord turn his face toward you and give you peace.", "num 6:26"),
                   L("BLESS", "The Lord bless you and keep you: the blessing heard at Mass on January 1.", "num 6:24"),
                   L("GRACE", "The angel greeted Mary as full of grace, for the Lord was with her.", "luk 1:28")],
            "es": [L("MARIA", "María guardaba todas estas cosas y las meditaba en su corazón.", "luk 2:19", "MARÍA"),
                   L("SANTA", "Santa María, Madre de Dios: así la llama la Iglesia el primer día del año.")],
        },
        "kloaves": {
            "en": [K("HEART", "Mary kept everything about Jesus in her ___.", "Mary remembered everything about baby Jesus and thought about it in her heart.", "luk 2:19"),
                   K("PEACE", "On New Year's Day we pray for it for the whole world.", "January 1 is the World Day of Peace: we ask God for peace everywhere.")],
            "es": [K("MARIA", "La mamá de Jesús.", "María es la Madre de Jesús, y Jesús es Dios: por eso la llamamos Madre de Dios.", "luk 2:19", "MARÍA"),
                   K("MADRE", "Mamá.", "Jesús nos dio a su Madre para que fuera también nuestra madre.", "jhn 19:27")],
        },
    },
    "epiphany": {
        "label": {"en": "Epiphany puzzle", "es": "Juego de Reyes"},
        "loaves": {
            "en": [L("MYRRH", "The Magi opened their treasures and offered gold, frankincense and myrrh.", "mat 2:11"),
                   L("CAMEL", "Isaiah saw caravans of camels coming from afar, bringing gold and frankincense.", "isa 60:6"),
                   L("LIGHT", "Arise, shine, for your light has come: nations come to the brightness of the Lord.", "isa 60:3")],
            "es": [L("MIRRA", "Los Magos abrieron sus cofres y le ofrecieron oro, incienso y mirra.", "mat 2:11"),
                   L("ROSCA", "La rosca de Reyes se comparte el 6 de enero, con un Niño Jesús escondido en la masa."),
                   L("ASTRO", "Los Magos siguieron un astro desde Oriente hasta el lugar donde estaba el niño.", "mat 2:9")],
        },
        "kloaves": {
            "en": [K("CAMEL", "A desert animal with a hump.", "The Wise Men came from far away, and the prophet Isaiah saw camels coming to the Lord.", "isa 60:6"),
                   K("LIGHT", "A star gives it in the dark.", "The star's light led the Wise Men all the way to Jesus.", "mat 2:9")],
            "es": [K("ROSCA", "Pan dulce en forma de anillo que se come el 6 de enero.", "En la rosca de Reyes se esconde un Niño Jesús: ¡a quien le toque, le toca invitar!"),
                   K("MIRRA", "Uno de los tres regalos de los Magos.", "Los Magos le regalaron a Jesús oro, incienso y mirra.", "mat 2:11")],
        },
    },
    "baptism_of_lord": {
        "label": {"en": "Baptism of the Lord puzzle", "es": "Juego del Bautismo del Señor"},
        "loaves": {
            "en": [L("WATER", "As Jesus came up out of the water, the heavens opened and the Spirit came down like a dove.", "mat 3:16"),
                   L("RIVER", "John baptized the crowds in the Jordan River, and there Jesus came to be baptized too.", "mrk 1:5"),
                   L("VOICE", "A voice from heaven said: this is my beloved Son, with whom I am well pleased.", "mat 3:17")],
            "es": [L("CIELO", "Al salir Jesús del agua se abrió el cielo y el Espíritu bajó como una paloma.", "mat 3:16"),
                   L("AMADO", "Una voz del cielo dijo: este es mi Hijo amado, en quien me complazco.", "mat 3:17")],
        },
        "kloaves": {
            "en": [K("WATER", "John poured it in baptism.", "Jesus was baptized in water, and the Holy Spirit came down like a dove.", "mat 3:16"),
                   K("RIVER", "The Jordan is one.", "John baptized people in the Jordan River, and Jesus came to him there.", "mrk 1:9")],
            "es": [K("CIELO", "Está arriba, donde vuelan las aves.", "Cuando Jesús fue bautizado, se abrió el cielo y se oyó la voz del Padre.", "mat 3:16"),
                   K("AMADO", "Muy querido.", "Dios Padre dijo: este es mi Hijo amado.", "mat 3:17")],
        },
    },
    "bvm_guadalupe": {
        "label": {"en": "Guadalupe puzzle", "es": "Juego de la Virgen de Guadalupe"},
        "loaves": {
            "en": [L("CLOAK", "In December 1531 Juan Diego carried roses to the bishop in his cloak, the tilma, and her image was found on it."),
                   L("IMAGE", "Her image on the tilma shows a young woman clothed with the sun, standing on the moon.", "rev 12:1"),
                   L("BLOOM", "In mid-December, on a cold rocky hill, Castilian roses were in bloom for Juan Diego to gather.")],
            "es": [L("TILMA", "Juan Diego llevó las rosas al obispo en su tilma, y en ella quedó la imagen de la Virgen."),
                   L("MANTO", "En la imagen, la Virgen lleva un manto verde azulado cubierto de estrellas."),
                   L("CERRO", "En el cerro del Tepeyac, en diciembre de 1531, la Virgen se le apareció a Juan Diego.")],
        },
        "kloaves": {
            "en": [K("CLOAK", "A coat with no sleeves; Juan Diego carried roses in his.", "Juan Diego filled his cloak with roses, and Mary's picture appeared on it."),
                   K("QUEEN", "Mary is called the ___ of Heaven.", "We honor Mary as our Queen and our Mother.")],
            "es": [K("MANTO", "Una capa larga, como la de la Virgen.", "El manto de la Virgen de Guadalupe está lleno de estrellas."),
                   K("CERRO", "Un monte pequeño, como el Tepeyac.", "La Virgen se le apareció a Juan Diego en el cerro del Tepeyac.")],
        },
    },
    "bvm_immaculate": {
        "label": {"en": "Immaculate Conception puzzle", "es": "Juego de la Inmaculada"},
        "loaves": {
            "en": [L("WOMAN", "God promised in Eden that the woman's offspring would crush the serpent's head.", "gen 3:15"),
                   L("GRACE", "Hail, full of grace: from the first moment of her life Mary was kept free of every stain of sin.", "luk 1:28")],
            "es": [L("MUJER", "Dios prometió en el Edén que el linaje de la mujer aplastaría la cabeza de la serpiente.", "gen 3:15"),
                   L("LLENA", "El ángel la saludó: alégrate, llena de gracia, el Señor está contigo.", "luk 1:28")],
        },
        "kloaves": {
            "en": [K("GRACE", "God's life in us; Mary was full of it.", "The angel called Mary full of grace: God kept her free from all sin.", "luk 1:28"),
                   K("ANGEL", "Gabriel was one.", "The angel Gabriel greeted Mary with the words of the Hail Mary.", "luk 1:28")],
            "es": [K("LLENA", "Dios te salve, María, ___ eres de gracia.", "El ángel Gabriel saludó a María como la llena de gracia.", "luk 1:28"),
                   K("REINA", "La esposa del rey; María es la del cielo.", "María es Reina del cielo y Madre nuestra.")],
        },
    },
    "easter_sunday": {
        "label": {"en": "Easter puzzle", "es": "Juego de Pascua"},
        "loaves": {
            "en": [L("RISEN", "The angel said to the women: he is not here, for he has risen, as he said.", "mat 28:6"),
                   L("STONE", "Very early on Sunday the women found the great stone already rolled back.", "mrk 16:4"),
                   L("ALIVE", "The women told the disciples they had seen angels who said that Jesus was alive.", "luk 24:23"),
                   L("LINEN", "Peter went into the tomb and saw the linen cloths lying there.", "jhn 20:6")],
            "es": [L("TUMBA", "Las mujeres entraron en la tumba y no encontraron el cuerpo del Señor Jesús.", "luk 24:3"),
                   L("VACIO", "Pedro y el otro discípulo corrieron al sepulcro y lo encontraron vacío, con los lienzos en el suelo.", "jhn 20:6", "VACÍO"),
                   L("LIRIO", "El lirio blanco adorna los templos en Pascua, signo de la vida nueva del Resucitado.")],
        },
        "kloaves": {
            "en": [K("ALIVE", "Jesus is not dead: he is ___!", "On Easter morning Jesus rose from the dead. He is alive!", "luk 24:23"),
                   K("RISEN", "He is not here: he has ___!", "The angel told the women that Jesus had risen.", "mat 28:6")],
            "es": [K("TUMBA", "Donde pusieron a Jesús; el domingo estaba vacía.", "El domingo de Pascua, la tumba de Jesús estaba vacía: ¡resucitó!", "luk 24:3"),
                   K("LIRIO", "Flor blanca de Pascua.", "En Pascua adornamos la iglesia con lirios blancos.")],
        },
    },
    "pentecost": {
        "label": {"en": "Pentecost puzzle", "es": "Juego de Pentecostés"},
        "loaves": {
            "en": [L("FLAME", "Tongues like flames of fire appeared and rested on each of them.", "act 2:3"),
                   L("SPEAK", "Filled with the Holy Spirit, they began to speak in other languages.", "act 2:4"),
                   L("CROWD", "A crowd gathered, and each one heard them speaking in his own language.", "act 2:6")],
            "es": [L("FUEGO", "Aparecieron unas lenguas como de fuego, que se posaron sobre cada uno de ellos.", "act 2:3"),
                   L("LLAMA", "Sobre cada apóstol se posó una llama: el Espíritu Santo llenó a todos.", "act 2:3"),
                   L("SOPLO", "Jesús resucitado sopló sobre sus discípulos y les dijo: reciban el Espíritu Santo.", "jhn 20:22")],
        },
        "kloaves": {
            "en": [K("FLAME", "The bright, hot part of a fire.", "At Pentecost the Holy Spirit came down like flames of fire.", "act 2:3"),
                   K("BRAVE", "Not afraid.", "The Holy Spirit made the apostles brave, and they told everyone about Jesus.", "act 2:14")],
            "es": [K("FUEGO", "Quema y da calor.", "En Pentecostés el Espíritu Santo bajó como lenguas de fuego.", "act 2:3"),
                   K("LLAMA", "La parte que brilla en una vela.", "Sobre cada apóstol se posó una llama de fuego.", "act 2:3")],
        },
    },
    "assumption": {
        "label": {"en": "Assumption puzzle", "es": "Juego de la Asunción"},
        "loaves": {
            "en": [L("QUEEN", "The psalm sees the queen standing at the king's right hand, in gold: the Church sings it of Mary.", "psa 45:9"),
                   L("CROWN", "A woman clothed with the sun, the moon under her feet, and on her head a crown of twelve stars.", "rev 12:1"),
                   L("GLORY", "Mary was taken body and soul into the glory of heaven, the first to share fully in her Son's rising.")],
            "es": [L("REINA", "El salmo canta a la reina de pie a la derecha del rey, vestida de oro: la Iglesia lo canta de María.", "psa 45:10"),
                   L("SEÑAL", "Una gran señal apareció en el cielo: una mujer vestida de sol, con la luna bajo sus pies.", "rev 12:1")],
        },
        "kloaves": {
            "en": [K("QUEEN", "Mary is ___ of Heaven.", "Jesus took his mother Mary, body and soul, to heaven, where she is our Queen."),
                   K("CROWN", "A queen wears it on her head.", "The Bible tells of a woman with a crown of twelve stars.", "rev 12:1")],
            "es": [K("REINA", "Lleva corona; María es la del cielo.", "Jesús llevó a su Madre al cielo en cuerpo y alma, y allí es nuestra Reina."),
                   K("CIELO", "Donde está Dios con los santos.", "María fue llevada al cielo en cuerpo y alma.")],
        },
    },
    "all_saints": {
        "label": {"en": "All Saints puzzle", "es": "Juego de Todos los Santos"},
        "loaves": {
            "en": [L("SAINT", "John saw a great multitude no one could count, from every nation, standing before the throne.", "rev 7:9"),
                   L("WHITE", "The saints stand before the Lamb dressed in white robes, with palm branches in their hands.", "rev 7:9"),
                   L("CROWD", "A great crowd no one could count, from every nation, tribe, people and language.", "rev 7:9")],
            "es": [L("SANTO", "Juan vio una muchedumbre inmensa, de toda nación, de pie delante del trono y del Cordero.", "rev 7:9"),
                   L("PALMA", "Los santos están ante el Cordero vestidos de blanco, con palmas en las manos.", "rev 7:9"),
                   L("CIELO", "Los santos ya ven a Dios cara a cara en el cielo; nosotros esperamos verlo como él es.", "1jn 3:2")],
        },
        "kloaves": {
            "en": [K("SAINT", "A holy person who is with God in heaven.", "On All Saints' Day we remember every saint, known and unknown."),
                   K("WHITE", "The color of the saints' robes.", "In heaven the saints wear white robes and praise God.", "rev 7:9")],
            "es": [K("SANTO", "Una persona buena y amiga de Dios que está en el cielo.", "El día de Todos los Santos recordamos a todos los santos, conocidos y desconocidos."),
                   K("PALMA", "Una hoja grande de palmera; los santos la llevan.", "En el cielo los santos llevan palmas en las manos.", "rev 7:9")],
        },
    },
}


def main():
    valid = {l: set(json.loads((DATA / f).read_text(encoding="utf-8"))["valid"]) for l, f in (("en", "wordle.json"), ("es", "wordle_es.json"))}
    problems = []
    for feast, d in FEASTS.items():
        if feast not in B.FEASTS:
            problems.append(f"{feast}: not one of the feasts the crossword has")
        for lang in ("en", "es"):
            if not d["label"].get(lang):
                problems.append(f"{feast}: no {lang} label")
            for kind in ("loaves", "kloaves"):
                seen = set()
                for x in d[kind][lang]:
                    w = x["w"]
                    where = f"{feast} {kind} {lang} {w}"
                    if len(w) != 5 or w not in valid[lang]:
                        problems.append(f"{where}: not a valid five-letter guess")
                    if w in seen:
                        problems.append(f"{where}: twice")
                    seen.add(w)
                    if B.board(x.get("shown", w)) != w:
                        problems.append(f"{where}: shown form {x['shown']} does not match")
                    if x["ref"] and B.verses(x["ref"]) is None:
                        problems.append(f"{where}: bad reference {x['ref']}")
                    if not x["explain"].strip() or (kind == "kloaves" and not x["hint"].strip()):
                        problems.append(f"{where}: empty text")
                    if kind == "kloaves" and B.mentions(x["hint"], w):
                        problems.append(f"{where}: the clue gives the word away")
    for p in problems:
        print("  ", p)
    if problems:
        sys.exit(1)
    out = DATA / "feasts.json"
    out.write_text(json.dumps(FEASTS, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out.relative_to(ROOT)}: {len(FEASTS)} feasts")


if __name__ == "__main__":
    main()
