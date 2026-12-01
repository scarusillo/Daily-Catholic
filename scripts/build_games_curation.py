"""Curation for the daily games: who and what counts as "famous", so weekdays are fair to newcomers.

  python3 scripts/build_games_curation.py

Writes public/data/games.json (familiarity tiers for people, places and Five Loaves answers; map labels),
adds the themes that are not lists of people (Sacraments, Plagues, Parts of the Mass...) to
public/data/themes.json, and adds the Spanish boards for Threads to public/data/themes_es.json
(`span` = the golden thread, `words` = English word -> Spanish word). Safe to run again: it only adds.
Every id and word listed here is checked against the data; anything unknown is reported and left out.
"""
import json
import re
import unicodedata
from pathlib import Path

D = Path(__file__).resolve().parent.parent / "public/data"
load = lambda f: json.loads((D / f).read_text(encoding="utf-8"))
dump = lambda f, o: (D / f).write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

# ---- people: A = known to almost anyone, B = known to most churchgoers ----
PEOPLE_A = """jesus mary-mother-of-jesus joseph-husband-of-mary peter paul john-apostle john-the-baptist moses abraham noah adam
eve david solomon goliath samson jonah daniel elijah isaac jacob joseph-son-of-jacob judas-iscariot pontius-pilate
mary-magdalene lazarus martha thomas matthew mark luke andrew james-son-of-zebedee gabriel-archangel michael-archangel
cain abel sarah rebekah rachel ruth esther job isaiah jeremiah samuel saul aaron joshua herod-the-great elizabeth
zechariah-father-of-john stephen zacchaeus nicodemus delilah pharaoh-of-the-exodus miriam esau lot barabbas
philip-apostle""".split()
PEOPLE_B = """elisha ezekiel gideon deborah hannah eli naomi boaz bathsheba absalom jonathan-son-of-saul nathan-prophet uriah
jezebel ahab hezekiah josiah nebuchadnezzar cyrus ezra nehemiah tobit tobias raphael-archangel judith judas-maccabeus leah
laban benjamin judah reuben levi hagar ishmael melchizedek caleb rahab balaam jethro zipporah seth enoch methuselah shem ham
japheth timothy titus barnabas silas priscilla aquila lydia cornelius apollos philemon simon-of-cyrene joseph-of-arimathea
caiaphas annas herod-antipas herodias salome anna-prophetess simeon-of-jerusalem mary-of-bethany cleopas matthias
jude-thaddeus james-son-of-alphaeus simon-the-zealot bartholomew bartimaeus jairus mordecai haman shadrach meshach abednego
belshazzar hosea amos micah joel malachi haggai habakkuk baruch naaman jesse obed michal abigail jephthah potiphar dinah
rehoboam jeroboam-i queen-of-sheba korah zebedee ananias-of-damascus sapphira gamaliel felix festus onesimus phoebe tabitha
eutychus rhoda mattathias holofernes susanna nimrod terah anne-mother-of-mary joachim james-brother-of-the-lord
mary-of-clopas joanna malchus zechariah-prophet obadiah-prophet nahum zephaniah eleazar-son-of-aaron simeon-son-of-jacob dan
gad asher naphtali issachar zebulun ephraim manasseh-son-of-joseph bilhah zilpah lamech-sethite sisera barak jael
eglon-king-of-moab ehud hiram-king-of-tyre ahasuerus vashti darius-the-mede sennacherib philip-the-evangelist agabus
elymas""".split()
# the name the Pilgrimage boxes spell, where the listed name is long: id -> [English, Spanish]
SHORT = {
    "jesus": ["Jesus", "Jesús"], "mary-mother-of-jesus": ["Mary", "María"], "joseph-husband-of-mary": ["Joseph", "José"],
    "john-apostle": ["John", "Juan"], "john-the-baptist": ["John the Baptist", "Juan el Bautista"],
    "pontius-pilate": ["Pilate", "Pilato"], "mary-magdalene": ["Mary Magdalene", "María Magdalena"],
    "judas-iscariot": ["Judas", "Judas"], "herod-the-great": ["Herod", "Herodes"], "pharaoh-of-the-exodus": ["Pharaoh", "Faraón"],
    "philip-apostle": ["Philip", "Felipe"], "james-son-of-zebedee": ["James", "Santiago"], "lazarus": ["Lazarus", "Lázaro"],
    "zechariah-father-of-john": ["Zechariah", "Zacarías"], "gabriel-archangel": ["Gabriel", "Gabriel"],
    "michael-archangel": ["Michael", "Miguel"], "raphael-archangel": ["Raphael", "Rafael"], "joseph-son-of-jacob": ["Joseph", "José"],
    "thomas": ["Thomas", "Tomás"], "judas-maccabeus": ["Judas Maccabeus", "Judas Macabeo"], "herod-antipas": ["Herod", "Herodes"],
    "simon-of-cyrene": ["Simon", "Simón"], "joseph-of-arimathea": ["Joseph", "José"], "queen-of-sheba": ["Queen of Sheba", "Reina de Saba"],
    "bartholomew": ["Bartholomew", "Bartolomé"], "jude-thaddeus": ["Jude", "Judas Tadeo"], "simon-the-zealot": ["Simon", "Simón"],
}

# ---- places ----
PLACES_A = """jerusalem bethlehem nazareth jericho sea-of-galilee capernaum cana jordan-baptism-site golgotha gethsemane
mount-of-olives bethany emmaus mount-tabor mount-carmel mount-nebo mount-moriah jacobs-well mount-of-beatitudes valley-of-elah
joppa caesarea-philippi damascus road-to-damascus hebron bethel sodom nain bethsaida samaria
mount-sinai red-sea-crossing rome babylon nineveh ararat ur ephesus corinth athens antioch-syria tarsus patmos malta goshen
haran philippi alexandria""".split()
PLACES_B = """beersheba shechem shiloh gaza tyre sidon pool-of-siloam pool-of-bethesda mount-gilboa endor en-gedi zarephath
gibeon dothan megiddo caesarea-maritima lydda mamre peniel jezreel dan ai mizpah ramah anathoth kursi shunem
susa thessalonica troas lystra miletus cyrene kadesh-barnea midian raamses on ezion-geber paphos salamis iconium
antioch-pisidia berea smyrna puteoli ecbatana""".split()
# always-visible map labels: [kind, English, Spanish, lon, lat]; kind c = town (dot), r = region, w = water
LABELS = {
    "near": [
        ["c", "Jerusalem", "Jerusalén", 35.23, 31.78], ["c", "Nazareth", "Nazaret", 35.30, 32.70], ["c", "Jericho", "Jericó", 35.46, 31.87],
        ["c", "Joppa", "Jope", 34.75, 32.05], ["c", "Beersheba", "Berseba", 34.79, 31.25], ["c", "Damascus", "Damasco", 36.30, 33.51],
        ["r", "GALILEE", "GALILEA", 35.33, 32.93], ["r", "SAMARIA", "SAMARIA", 35.22, 32.28], ["r", "JUDEA", "JUDEA", 35.02, 31.52],
        ["r", "SINAI", "SINAÍ", 34.2, 29.9], ["r", "MOAB", "MOAB", 35.95, 31.35],
        ["w", "Mediterranean Sea", "Mar Mediterráneo", 34.15, 32.75], ["w", "Sea of Galilee", "Mar de Galilea", 35.59, 32.82],
        ["w", "Dead Sea", "Mar Muerto", 35.48, 31.45], ["w", "Jordan", "Jordán", 35.56, 32.25],
    ],
    "wide": [
        ["c", "Jerusalem", "Jerusalén", 35.23, 31.78], ["c", "Rome", "Roma", 12.48, 41.89], ["c", "Athens", "Atenas", 23.73, 37.98],
        ["c", "Babylon", "Babilonia", 44.42, 32.54], ["c", "Nineveh", "Nínive", 43.15, 36.36], ["c", "Ephesus", "Éfeso", 27.34, 37.94],
        ["c", "Antioch", "Antioquía", 36.16, 36.2], ["c", "Mt Sinai", "Monte Sinaí", 33.97, 28.54],
        ["r", "EGYPT", "EGIPTO", 30.3, 27.2], ["r", "ARABIA", "ARABIA", 42.5, 26.5], ["r", "PERSIA", "PERSIA", 51.5, 33.0],
        ["r", "ASIA MINOR", "ASIA MENOR", 32.0, 39.2], ["r", "GREECE", "GRECIA", 21.9, 39.6], ["r", "ITALY", "ITALIA", 14.3, 42.6],
        ["w", "Mediterranean Sea", "Mar Mediterráneo", 21.5, 34.3], ["w", "Black Sea", "Mar Negro", 34.5, 43.2],
        ["w", "Red Sea", "Mar Rojo", 37.6, 22.6], ["w", "Persian Gulf", "Golfo Pérsico", 51.3, 27.6],
    ],
}

# ---- Five Loaves: which answers may be the word of the day, by difficulty. Anything not listed stays a valid guess only. ----
LOAVES = {
    "en": {
        "easy": """WHITE PETER UNITY SATAN BREAD PSALM RISEN SINAI TRIBE ALTAR MANNA EXILE ROYAL PEACE ANGEL MOUNT ALIVE DEVIL DAVID
BABEL SHEEP REIGN EGYPT LIGHT WOMAN SEVEN FAITH FEAST BLESS MYRRH AARON WHEAT STOLE WATER JACOB CEDAR ADORE ARMOR SERVE THORN
YEAST RAVEN TITHE SWORD RELIC CLEAN MOSES CROWN PEARL TRUTH SAINT CREED CROSS FLOOD JUDGE MERCY STONE CHOIR GLORY BIBLE CHANT
DEMON VIGIL GRACE ISAAC HEART JUDAH SARAH JONAH ELDER NAOMI ABBEY JESSE TABLE DOUBT EIGHT THIEF FLAME HOUSE VISIT KNEEL GHOST
GROOM SHARE GRAPE PRIDE THREE DRINK DEATH STAFF EAGLE EARTH SIMON FORTY DANCE NIGHT RIVER HORSE JUDAS VOICE STORM FLOCK CAMEL
SOWER CLOAK HEROD TRUST HONEY JESUS FRUIT BLOOD MONEY POWER TEACH LEARN CLOUD OLIVE KNOCK SPEAK SNAKE BRIDE BRAVE HONOR FIELD
TOWER QUEEN GUEST JAMES ENEMY SMOKE YOUTH WHALE WIDOW BIRTH CHILD LEPER GRAVE RABBI BLIND FLESH APPLE ROMAN CURSE STRAW SIGHT
SHADE TRIAL QUIET SORRY TASTE IMAGE LINEN SPICE WRATH MOURN ATONE ABIDE AWAKE BREAK YOUNG TORAH VERSE TORCH DREAM FIRST GIANT
RIGHT WHOLE GREEN RULER ALONE CAROL MERRY REALM GRAIN GREET MOUTH STORY MUSIC WORLD LOYAL WRITE BRING SWEET HAPPY SHOUT SLEEP
THANK NOBLE IVORY JEWEL ANGER PROUD CLOTH CHIEF NORTH PLANT SHAME OMEGA ALPHA SHINE CROWD REBEL CLEAR PLAIN HUMAN HEAVY ORGAN
DAILY SOUTH GUIDE GRIEF RENEW COUNT GREAT LAUGH GODLY WEARY WORTH SOUND TODAY SMILE LABOR VALOR FIGHT COURT ADORN PADRE TOUCH
RAISE OFFER ENTER BLAZE PIOUS LATIN PAPAL EXALT AISLE CLIMB STAND ARISE TRULY EARLY UNITE FAVOR ENJOY""".split(),
        "medium": """TOBIT MITRE LAUDS ENOCH TAMAR HADES LABAN CALEB HAMAN CYRUS CANON SYNOD SEDER FRIAR SLING SOBER SHEBA BASIN
AGAPE SODOM CRETE SHEAF TABOR VICAR SKULL SPEAR ABRAM PURIM VIPER SWINE JOPPA MICAH ANNAS SIDON MALTA NAHUM ASHER LAITY FELIX
JUDEA HAVEN SYRIA SLOTH KYRIE TUNIC HOSEA ABBOT CRUET SALEM DINAH LOWLY PIETA TAPER PATEN BOOTH HOREB CREDO DOGMA GREED RHODA
OASIS FLUTE BEAST LYDIA FLOUR QUAIL TOWEL RAHAB URIAH HAGAR TITUS SILAS PIETY CRYPT BARAK ABNER SPAIN ITALY LIBYA GREEK EXTOL
WAFER EMBER ABYSS PATER TENTH EXULT SIXTY TOPAZ DEITY LOFTY EPHOD FIFTY SELAH NEEDY HASTE YIELD CENSE CUMIN GLOOM SCENT YEARN
PAGAN CURIA PRIOR HABIT ELECT QUAKE NISAN DIRGE CHAFF COVET BRIER LODGE TRUCE TIARA TENET PURGE PENNY MORAL GLEAN FERIA MIRTH
MERIT TREAD SAVOR CUBIT SALVE LAVER SHEOL TERCE AGNUS LUMEN ARIEL BLEST SNARE TOKEN MIDST GROAN DEPTH SARAI FOLLY INNER REPAY
HIRAM NABAL JASON ENDOR MEDIA INDIA GAIUS LINUS DEMAS AGNES CLARE CYRIL LOGOS""".split(),
        "hard": """PEREZ HEMAN AMICE NADAB NEBAT ZADOK ABIHU AMNON ASAPH SIHON HAMOR KORAH BALAK HARAN TERAH NAHOR KENAZ ARNON
AHIRA AMASA DEBIR GIHON IZHAR AMRAM LOTAN KENAN JARED EKRON LYDDA ACHAN MAHLI EGLON MERAB UZZAH HAZOR GOLAN GERAR SERUG TROAS
APHEK GOMER ACHOR ZEBAH PEKAH TIMNA RAMAH MOREH NECOH JORAM REZIN PARAN PERGA JOSES MARAH ITTAI ENOSH HANUN TEKOA PELEG ZERAH
ZEBUL JABIN GEZER ZIMRI JEBUS ELIHU DERBE TEMAN MODIN ELIAB BURSE MOTET KNELL""".split(),
    },
    "es": {
        "easy": """FUEGO BELEN POLVO MONTE ORDEN GALLO OLIVO TOMAS PERLA CIEGO CANTO CESTA SEÑOR NOVIA TORRE LECHE AYUNO LUCAS
PEDRO DEUDA FRUTO SIETE SABIO CARNE VIUDA BEATO LIBRO CIELO DAVID MIRRA LLAVE MARIA LANZA SANAR CREDO BODAS SEÑAL MONJE CINCO
MANTO TRIBU ESTER JOSUE CREER DOLOR OVEJA SALVE HIMNO MISAL SIMON TRONO PLAGA MARTA ZARZA CABRA PANES VALLE TARDE RAMOS POBRE
CULPA SELLO ISAAC BARCA PACTO GRANO DONES SINAI ALTAR BABEL ELIAS BURRO LIRIO SATAN REINA SALUD MADRE JONAS LEPRA REYES JOVEN
PALMA SUEÑO CLAVO JACOB NACER CIRIO CETRO CESAR CEDRO PABLO TRIGO PADRE REINO MAGOS ARBOL CALIZ ANGEL ARENA BARRO LLAMA PECES
SIGNO SALMO MATEO JUSTO JUDAS NOCHE TEMOR TUMBA REZAR VERBO EMAUS SANTO JESUS MORIR SUDOR DANZA RUBEN DULCE HORNO HONOR CLARO
ALDEA LUGAR VARON MUJER NUEVO FAVOR FIRME MEJOR CALMA PLAYA AMADA SENDA PESCA PERRO CULTO TECHO RAZON MUNDO HIELO VIAJE ABEJA
PECHO BRAZO VIEJO HUESO BUENO VALOR FRUTA DESEO SABER CAMPO LAVAR LIBRE SANTA FALSO JUSTA SUELO GRITO GENTE COSTA MIEDO MAYOR
CUEVA LUCHA HONRA SALIR CARTA NOBLE HOGAR AYUDA AMIGO NORTE LLENO PLAZA VIVIR VENIR UNION HEROE CALOR VOLAR SOPLO DICHA ADIOS
ICONO PEDIR GOZAR COMER MIRAR ANDAR UNICO BELLO DECIR CREAR GUIAR PONER TOMAR PODER SILLA FINAL DIGNO SUAVE FELIZ NIEVE PLATA
MENTE TAREA""".split(),
        "medium": """DOGMA NATAN TARSO SORDO VELAR SIDON MANSO ANIMA ARADO ABRAM JAIRO AMADO LAICO JAFET HIRAM OSEAS LIDIA TABOR
JARRA JUANA AARON CEFAS MONJA FELIX URIAS COPON AZOTE LLAGA CALEB ATRIO MORIA AGAPE HOREB SILAS EFESO MALCO YELMO SILOE TADEO
CARGA RAHAB APOLO TAMAR MITRA SIRIA ZORRA JUDEA MALTA HONDA SALEM CRETA NOEMI OLEOS SEXTA JETRO NABOT OASIS JUDIT LABAN CANON
CLERO SIEGA SAULO SICAR BARUC NAHUM SADOC DARIO AVARO GEMIR YERMO SOLAZ ASCUA CHOZA COFRE EXODO NECIO ANCLA AMBON CELDA PRESO
ENOJO YERNO GRUTA VICIO PANAL MOSTO PRADO NARDO ROCIO TIARA VEJEZ TENAZ SAUCE PALIO REDIL IMPIO OCASO ASPID LAGAR FERIA NUERA
SACRO MECHA BRASA IDOLO TRINO PILAR ODRES AUDAZ CAUCE RIGOR VIGOR CASTO TOBIT HENOC JEFTE JASON ABNER NABAL UNGIR CEÑIR ROGAR
SURCO""".split(),
        "hard": """FESTO ARRAS FARES AQUIS RECAB ABIHU MAACA BARAC SIPOR AMRAM TIMNA SEBNA JEFER ELIAB HEMAN AJIOR JANUN RASIN
YERED PECAJ LIBNI SERUG HATAC JAMOR JOTAN BILHA SISAC RAJAB PELEG TEMAN NAJAS JOFNI MAJLI SAFAN BALAC NADAB ZIMRI MICAL ASAEL
VASTI NABAT JOSET AJIRA DATAN ZILPA YETER ABIAS UZIEL SIJON TERAJ ZEBAJ AMNON AMASA ZEBUL""".split(),
    },
}

# ---- themes that are not lists of people: (id, difficulty, title, golden thread, clue, words, explanation, ref), English then Spanish ----
THINGS = [
    ("sacraments", 1, "Sacraments", "SACRAMENTS", "Seven signs Christ gave his Church", "BAPTISM CONFIRMATION EUCHARIST CONFESSION MATRIMONY",
     "The seven sacraments are signs of grace, instituted by Christ and entrusted to the Church: Baptism, Confirmation, the Eucharist, Penance (Confession), Anointing of the Sick, Holy Orders and Matrimony (CCC 1210).", "jhn 3:5",
     "Sacramentos", "SACRAMENTOS", "Siete signos que Cristo dio a su Iglesia", "BAUTISMO CONFIRMACION EUCARISTIA CONFESION MATRIMONIO",
     "Los siete sacramentos son signos de la gracia, instituidos por Cristo y confiados a la Iglesia: Bautismo, Confirmación, Eucaristía, Penitencia (Confesión), Unción de los enfermos, Orden sacerdotal y Matrimonio (CEC 1210)."),
    ("at-the-manger", 1, "At the Manger", "HOLYNIGHT", "What the shepherds and the Magi found and brought", "STAR MANGER GOLD MYRRH INCENSE STABLE",
     "A star led the Magi to the child, and they offered him gold, frankincense and myrrh; the shepherds found him wrapped in swaddling clothes and lying in a manger.", "mat 2:9-11",
     "En el pesebre", "NOCHEBUENA", "Lo que hallaron y trajeron los pastores y los Magos", "ESTRELLA PESEBRE ORO MIRRA INCIENSO ESTABLO",
     "Una estrella guió a los Magos hasta el niño, y le ofrecieron oro, incienso y mirra; los pastores lo encontraron envuelto en pañales y acostado en un pesebre."),
    ("creation", 2, "Made in Six Days", "CREATION", "“And God saw that it was good”", "LIGHT SKY SEAS SUN MOON BIRDS FISH",
     "Genesis tells of God creating light, the sky, the seas and dry land, the sun and moon, the fish and birds, the animals and, last of all, man and woman in his own image.", "gen 1:1-31",
     "Hecho en seis días", "CREACION", "«Y vio Dios que era bueno»", "LUZ CIELO MARES SOL LUNA AVES PECES",
     "El Génesis narra cómo Dios creó la luz, el cielo, los mares y la tierra firme, el sol y la luna, los peces y las aves, los animales y, por último, al hombre y a la mujer a su imagen."),
    ("fruits-of-the-spirit", 2, "Fruits of the Spirit", "GOODFRUIT", "What the Holy Spirit grows in a soul", "LOVE JOY PEACE PATIENCE KINDNESS GOODNESS GENTLENESS",
     "Saint Paul lists the fruit of the Spirit: love, joy, peace, patience, kindness, goodness, faithfulness, gentleness and self-control. The Church's tradition counts twelve (CCC 1832).", "gal 5:22-23",
     "Frutos del Espíritu", "BUENFRUTO", "Lo que el Espíritu Santo hace crecer en el alma", "AMOR ALEGRIA PAZ PACIENCIA BENIGNIDAD BONDAD MANSEDUMBRE",
     "San Pablo enumera el fruto del Espíritu: amor, alegría, paz, paciencia, benignidad, bondad, fidelidad, mansedumbre y dominio de sí. La tradición de la Iglesia cuenta doce (CEC 1832)."),
    ("virtues", 2, "Virtues", "VIRTUES", "Three theological and four cardinal", "FAITH HOPE CHARITY PRUDENCE JUSTICE TEMPERANCE",
     "Faith, hope and charity are the theological virtues, given by God; prudence, justice, fortitude and temperance are the cardinal virtues on which the moral life hinges (CCC 1805, 1813).", "1co 13:13",
     "Virtudes", "VIRTUDES", "Tres teologales y cuatro cardinales", "FE ESPERANZA CARIDAD PRUDENCIA JUSTICIA TEMPLANZA",
     "La fe, la esperanza y la caridad son las virtudes teologales, don de Dios; la prudencia, la justicia, la fortaleza y la templanza son las virtudes cardinales, en torno a las cuales gira la vida moral (CEC 1805, 1813)."),
    ("parts-of-the-mass", 2, "Parts of the Mass", "HOLYMASS", "Sung or said every Sunday", "KYRIE GLORIA CREED SANCTUS HOMILY GOSPEL OFFERTORY",
     "The Mass moves from the Kyrie and Gloria through the Gospel, the homily and the Creed to the offertory and the Sanctus, the hymn of the angels that opens the Eucharistic Prayer.", "isa 6:3",
     "Partes de la Misa", "SANTAMISA", "Se cantan o se dicen cada domingo", "KYRIE GLORIA CREDO SANTO HOMILIA EVANGELIO OFERTORIO",
     "La Misa avanza del Kyrie y el Gloria al Evangelio, la homilía y el Credo, y de ahí al ofertorio y al Santo, el himno de los ángeles que abre la Plegaria eucarística."),
    ("church-year", 1, "The Church Year", "CHURCHYEAR", "Seasons the Church keeps", "ADVENT CHRISTMAS LENT EASTER TRIDUUM",
     "The Church's year begins with Advent and Christmas, passes through Lent to the Easter Triduum and the fifty days of Easter, and fills the rest with Ordinary Time.", "ecc 3:1",
     "El año litúrgico", "CALENDARIO", "Tiempos que guarda la Iglesia", "ADVIENTO NAVIDAD CUARESMA PASCUA TRIDUO",
     "El año de la Iglesia comienza con el Adviento y la Navidad, pasa por la Cuaresma hasta el Triduo pascual y los cincuenta días de Pascua, y llena el resto con el Tiempo ordinario."),
    ("deadly-sins", 2, "The Seven Deadly Sins", "DEADLYSINS", "Capital sins, from which others grow", "PRIDE GREED LUST ENVY GLUTTONY ANGER SLOTH",
     "Pride, avarice, envy, wrath, lust, gluttony and sloth are called capital sins because they give rise to other sins (CCC 1866).", "pro 6:16-19",
     "Los siete pecados capitales", "CAPITALES", "Pecados de los que nacen otros", "SOBERBIA AVARICIA LUJURIA ENVIDIA GULA IRA PEREZA",
     "Soberbia, avaricia, envidia, ira, lujuria, gula y pereza se llaman pecados capitales porque generan otros pecados (CEC 1866)."),
    ("in-the-church", 1, "Inside a Church", "INSIDECHURCH", "Look around at Mass", "ALTAR PEW FONT TABERNACLE PULPIT CANDLE ORGAN",
     "The altar is the centre of every church; near it stand the tabernacle, where the Blessed Sacrament is kept, the pulpit or ambo for the word of God, and the font where Christians are born.", "psa 84:1-4",
     "Dentro de la iglesia", "ENLAIGLESIA", "Mira a tu alrededor en Misa", "ALTAR BANCO PILA SAGRARIO PULPITO VELA ORGANO",
     "El altar es el centro de toda iglesia; cerca están el sagrario, donde se reserva el Santísimo, el ambón para la palabra de Dios y la pila donde nacen los cristianos."),
    ("books-of-moses", 2, "Books of Moses", "PENTATEUCH", "The first five books of the Bible", "GENESIS EXODUS LEVITICUS NUMBERS DEUTERONOMY",
     "Genesis, Exodus, Leviticus, Numbers and Deuteronomy make up the Pentateuch, the Law of Moses, which Jesus said he came not to abolish but to fulfil.", "mat 5:17",
     "Libros de Moisés", "PENTATEUCO", "Los cinco primeros libros de la Biblia", "GENESIS EXODO LEVITICO NUMEROS DEUTERONOMIO",
     "Génesis, Éxodo, Levítico, Números y Deuteronomio forman el Pentateuco, la Ley de Moisés, que Jesús dijo no haber venido a abolir sino a dar plenitud."),
    ("creatures", 1, "Creatures in Famous Stories", "CREATURES", "Each has a part in a Bible story", "DOVE SERPENT LION DONKEY LAMB RAM CAMEL",
     "A serpent tempted Eve, a dove returned to Noah, a ram took Isaac's place, a donkey spoke to Balaam and carried the Lord into Jerusalem, lions spared Daniel, and Christ is the Lamb of God.", "jhn 1:29",
     "Animales de historias famosas", "CRIATURAS", "Cada uno tiene su papel en una historia bíblica", "PALOMA SERPIENTE LEON BURRO CORDERO CARNERO CAMELLO",
     "Una serpiente tentó a Eva, una paloma volvió a Noé, un carnero ocupó el lugar de Isaac, un burro habló a Balaán y llevó al Señor a Jerusalén, los leones respetaron a Daniel, y Cristo es el Cordero de Dios."),
    ("parables", 2, "Parables of Jesus", "PARABLES", "Stories the Lord told", "SOWER SAMARITAN PRODIGAL TALENTS VINEYARD PEARL LEAVEN",
     "Jesus taught the crowds in parables: the sower, the good Samaritan, the prodigal son, the talents, the workers in the vineyard, the pearl of great price and the leaven.", "mat 13:34-35",
     "Parábolas de Jesús", "PARABOLAS", "Historias que contó el Señor", "SEMBRADOR SAMARITANO PRODIGO TALENTOS VIÑADORES PERLA LEVADURA",
     "Jesús enseñaba a la gente en parábolas: el sembrador, el buen samaritano, el hijo pródigo, los talentos, los viñadores, la perla preciosa y la levadura."),
    ("sacred-vessels", 3, "At the Altar", "SACREDVESSELS", "Vessels and cloths of the Mass", "CHALICE PATEN CIBORIUM CORPORAL CRUET THURIBLE",
     "The chalice holds the Precious Blood and the paten the host; the ciborium holds hosts for Communion, the corporal is the cloth beneath them, cruets hold the water and wine, and the thurible burns incense.", "exo 25:29",
     "En el altar", "VASOSSAGRADOS", "Vasos y lienzos de la Misa", "CALIZ PATENA COPON CORPORAL VINAJERA INCENSARIO",
     "El cáliz contiene la Preciosa Sangre y la patena la hostia; el copón guarda las hostias para la Comunión, el corporal es el lienzo sobre el que se colocan, las vinajeras llevan el agua y el vino, y en el incensario arde el incienso."),
    ("rivers", 2, "Great Rivers", "GREATRIVERS", "Waters that run through Scripture", "JORDAN NILE EUPHRATES TIGRIS KISHON",
     "The Tigris and Euphrates flowed out of Eden; Moses was drawn from the Nile; Deborah's enemies were swept away by the Kishon; and Jesus was baptised in the Jordan.", "gen 2:10-14",
     "Grandes ríos", "GRANDESRIOS", "Aguas que recorren la Escritura", "JORDAN NILO EUFRATES TIGRIS QUISON",
     "El Tigris y el Éufrates salían del Edén; Moisés fue sacado del Nilo; los enemigos de Débora fueron arrastrados por el Quisón; y Jesús fue bautizado en el Jordán."),
    ("pauls-letters", 2, "Paul Wrote to Them", "PAULSLETTERS", "Churches that received a letter", "ROME CORINTH PHILIPPI COLOSSAE THESSALONICA GALATIA",
     "Saint Paul wrote to the churches of Rome, Corinth, Galatia, Ephesus, Philippi, Colossae and Thessalonica; his letters are read at Mass almost every Sunday.", "rom 1:7",
     "Pablo les escribió", "CARTASDEPABLO", "Iglesias que recibieron una carta", "ROMA CORINTO FILIPOS COLOSAS TESALONICA GALACIA",
     "San Pablo escribió a las Iglesias de Roma, Corinto, Galacia, Éfeso, Filipos, Colosas y Tesalónica; sus cartas se leen en Misa casi todos los domingos."),
]

# ---- Spanish boards for Threads: golden thread per theme, and the words that are not simply the person's Spanish name ----
ES_SPAN = {
    "sons-of-jacob": "DOCETRIBUS", "jacobs-wives": "MADRESDEISRAEL", "noahs-family": "ENELARCA", "first-family": "PRIMERAFAMILIA",
    "abrahams-household": "CASADEABRAHAM", "sons-of-aaron": "SACERDOTES", "moses-family": "FAMILIADEMOISES", "davids-wives": "ESPOSASDEDAVID",
    "sons-of-david": "HIJOSDEDAVID", "hasmonean-brothers": "MACABEOS", "holy-family": "SAGRADAFAMILIA", "bethany-household": "BETANIA",
    "judges": "JUECES", "victory-over-sisera": "LAESTACA", "major-prophets": "PROFETAS", "minor-prophets": "LOSDOCE", "prophetesses": "PROFETISAS",
    "apostles": "APOSTOLES", "fishermen": "PESCADORES", "evangelists": "EVANGELISTAS", "high-priests": "SUMOSACERDOTES",
    "kings-of-judah": "REYESDEJUDA", "kings-of-israel": "REINODELNORTE", "anointed-kings": "UNGIDOS", "psalmists": "SALMISTAS",
    "book-of-tobit": "LIBRODETOBIAS", "esther-cast": "FIESTADEPURIM", "taken-up": "ELEVADOS", "renamed": "NOMBRENUEVO",
    "raised-to-life": "RESUCITADOS", "here-i-am": "AQUIESTOY", "reluctant-callees": "RETICENTES", "barren-women": "HIJOSDELMILAGRO",
    "matriarchs": "MATRIARCAS", "women-of-faith": "MUJERESDEFE", "widows": "VIUDAS", "women-who-followed-jesus": "DISCIPULAS",
    "pauls-companions": "COLABORADORES", "letter-writers": "EPISTOLAS", "passion-figures": "VIERNESSANTO", "at-the-cross": "CALVARIO",
    "infancy-narratives": "NATIVIDAD", "transfiguration": "TRANSFIGURADO", "shepherds": "PASTORES", "met-angels": "VISITADEANGEL",
    "angels": "ANGELES", "mountains": "MONTES", "builders": "CONSTRUCTORES", "rebuilders": "ELREGRESO", "exiles-in-babylon": "BABILONIA",
    "dreamers": "SOÑADORES", "conquest": "JERICO", "ruth-story": "LIBRODERUT", "shiloh": "SANTUARIODESILO", "elijah-elisha": "CARMELO",
    "jobs-friends": "AMIGOSDEJOB", "altar-builders": "ALTARES", "plagues": "DIEZPLAGAS", "gifts-of-the-spirit": "DONESDELESPIRITU",
    "forty-days": "CUARENTADIAS", "types-of-christ": "FIGURASDECRISTO", "women-in-genealogy": "GENEALOGIA", "betrayers": "TRAIDORES",
    "martyrs": "TESTIGOS", "pharisees": "FARISEOS", "deacons": "DIACONOS", "herods": "HERODES", "roman-governors": "GOBERNADORES",
    "firstborn-passed-over": "PRIMOGENITOS", "at-the-well": "JUNTOALPOZO", "canticles": "CANTICOS", "lepers": "LEPRA", "blinded": "CEGADOS",
    "seven-churches": "CANDELABROS", "davids-court": "CORTEDEDAVID", "prophets-without-books": "PALABRAVIVA", "moabites": "MOABITAS",
    "philistines": "FILISTEOS", "foreign-kings": "REYESPAGANOS", "rebellion": "REBELION", "converts-in-acts": "CONVERSOS",
    "women-in-pauls-mission": "HERMANAS", "marian-types": "FIGURASDEMARIA", "wicked-royals": "REINASMALVADAS",
}
ES_WORD = {  # English board word -> Spanish board word, wherever the person's listed Spanish name would not do
    "AHINOAM": "AJINOAN", "JOHN": "JUAN", "SIMON": "SIMON", "JUDAS": "JUDAS", "ELEAZAR": "ELEAZAR", "JONATHAN": "JONATAN", "JESUS": "JESUS",
    "MARY": "MARIA", "LAZARUS": "LAZARO", "MICAIAH": "MIQUEAS", "AHIJAH": "AJIAS", "PHILIP": "FELIPE", "ANTIPAS": "ANTIPAS", "AGRIPPA": "AGRIPA",
    "PILATE": "PILATO", "FESTUS": "FESTO", "SERGIUS": "SERGIO", "DARIUS": "DARIO", "HUSHAI": "JUSAY", "ISRAEL": "ISRAEL", "MAGDALENE": "MAGDALENA",
    "JUDE": "JUDAS", "JOSEPH": "JOSE", "ZECHARIAH": "ZACARIAS", "CHERUBIM": "QUERUBINES", "SERAPHIM": "SERAFINES", "SINAI": "SINAI",
    "HOREB": "HOREB", "CARMEL": "CARMELO", "ZION": "SION", "MORIAH": "MORIA", "TABOR": "TABOR", "HIRAM": "HIRAM", "JESHUA": "JOSUE",
    "ABEDNEGO": "ABEDNEGO", "PHARAOH": "FARAON", "ELIPHAZ": "ELIFAZ", "BILDAD": "BILDAD", "ZOPHAR": "SOFAR", "ELIHU": "ELIHU", "BLOOD": "SANGRE",
    "FROGS": "RANAS", "LICE": "PIOJOS", "FLIES": "MOSCAS", "HAIL": "GRANIZO", "LOCUSTS": "LANGOSTAS", "BOILS": "ULCERAS", "EPHESUS": "EFESO",
    "SMYRNA": "ESMIRNA", "PERGAMUM": "PERGAMO", "THYATIRA": "TIATIRA", "LAODICEA": "LAODICEA", "WISDOM": "SABIDURIA", "COUNSEL": "CONSEJO",
    "PIETY": "PIEDAD", "FORTITUDE": "FORTALEZA", "KNOWLEDGE": "CIENCIA", "INNOCENTS": "INOCENTES", "DIONYSIUS": "DIONISIO",
    "ABINADAB": "ABINADAB", "SHAMMAH": "SAMA", "NETHANEL": "NATANAEL", "JOHANAN": "YOJANAN", "JEHOAHAZ": "JOACAZ", "IDDO": "IDO", "HANANI": "JANANI",
    "ONIAS": "ONIAS", "JASON": "JASON", "AGUR": "AGUR", "LEMUEL": "LEMUEL", "SIRACH": "SIRAC", "JOAKIM": "JOAQUIN", "ANTIOCHUS": "ANTIOCO",
    "MOTHER": "MADRE", "BROTHERS": "HERMANOS", "SANBALLAT": "SANBALAT", "TOBIAH": "TOBIAS", "GESHEM": "GUESEM", "REHUM": "REJUN",
    "ELIAKIM": "ELIAQUIN", "RABSHAKEH": "COPERO", "GEMARIAH": "GUEMARIAS",
}


def plain(s):
    s = s.replace("ñ", "\0").replace("Ñ", "\0")
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").replace("\0", "Ñ").upper()


def short(n):
    return re.sub(r"\s*\(.*\)\s*$", "", n).split(",")[0].strip()


def main():
    people = {p["id"]: p for p in load("people.json")["people"]}
    people_es = load("people_es.json")
    places = {p["id"] for p in load("places.json")}
    themes, themes_es = load("themes.json"), load("themes_es.json")
    bad = []
    keep = lambda ids, known, what: [i for i in dict.fromkeys(ids) if i in known or bad.append(f"{what}: {i}")]
    a = keep(PEOPLE_A, people, "person")
    b = [i for i in keep(PEOPLE_B, people, "person") if i not in a]
    pa = keep(PLACES_A, places, "place")
    pb = [i for i in keep(PLACES_B, places, "place") if i not in pa]
    loaves = {}
    for lang, f in (("en", "wordle.json"), ("es", "wordle_es.json")):
        answers = {x["w"] for x in load(f)["answers"]}
        seen, loaves[lang] = set(), {}
        for tier in ("easy", "medium", "hard"):
            loaves[lang][tier] = [w for w in LOAVES[lang][tier] if (w in answers or bad.append(f"loaves {lang}: {w}")) and w not in seen and not seen.add(w)]
    dump("games.json", {"people": {"a": a, "b": b}, "short": {k: v for k, v in SHORT.items() if k in people or bad.append(f"short: {k}")},
                        "places": {"a": pa, "b": pb}, "labels": LABELS, "loaves": loaves})

    have = {t["id"] for t in themes}
    for (tid, diff, title, span, clue, words, explain, ref, title_es, span_es, clue_es, words_es, explain_es) in THINGS:
        en, es = words.split(), words_es.split()
        assert len(en) == len(es), tid
        if tid not in have:
            themes.append({"id": tid, "title": title, "spangram": span, "clue": clue, "difficulty": diff, "words": [{"w": w} for w in en],
                           "explain": explain, "ref": ref, "conn": True, "kind": "things"})
        themes_es[tid] = {"title": title_es, "clue": clue_es, "explain": explain_es, "span": span_es, "words": dict(zip(en, es))}
    # the older themes that are things, not people
    for t in themes:
        if not any(w.get("person") for w in t["words"]):
            t["kind"] = "things"
    for t in themes:
        if t.get("kind") == "things" and t["id"] in {x[0] for x in THINGS}:
            continue
        o = themes_es.setdefault(t["id"], {})
        words = {}
        for w in t["words"]:
            pid, es = w.get("person"), None
            if w["w"] in ES_WORD:
                es = ES_WORD[w["w"]]
            elif pid in people and pid in people_es and plain(short(people[pid]["name"])) == w["w"]:
                es = plain(short(people_es[pid].get("name") or ""))
            if es and re.fullmatch(r"[A-ZÑ]+", es):
                words[w["w"]] = es
            else:
                bad.append(f"no Spanish word: {t['id']} {w['w']}")
        o["words"] = words
        if t["id"] in ES_SPAN:
            o["span"] = ES_SPAN[t["id"]]
    for tid in ES_SPAN:
        if tid not in have:
            bad.append(f"theme: {tid}")
    dump("themes.json", themes)
    dump("themes_es.json", themes_es)
    print(f"people {len(a)}+{len(b)}, places {len(pa)}+{len(pb)}, loaves " + ", ".join(f"{k} {'/'.join(str(len(v[t])) for t in v)}" for k, v in loaves.items()) + f", themes {len(themes)}")
    for x in bad:
        print("  check:", x)


if __name__ == "__main__":
    main()
