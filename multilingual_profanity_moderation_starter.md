# Multilingual Profanity & Abuse Moderation List
**Languages:** English, Hindi, Tamil, Malayalam  
**Purpose:** Starter word/phrase list for content moderation in a user-generated-content platform.

> **Important:** No list can contain *all* abusive words. Usage varies by region, dialect, spelling, transliteration, and context. This is a practical starter list, not a complete or legally authoritative lexicon. Some entries can be harmless in particular contexts, while others are severe insults. Review flagged content in context rather than relying only on exact-word matching.

## 1. English

### Strong profanity / vulgarity
- fuck
- fucking
- fucked
- motherfucker
- shit
- bullshit
- bullshit
- piss off
- asshole
- arsehole
- bastard
- bitch
- son of a bitch
- dick
- dickhead
- prick
- cunt
- twat
- wanker
- shithead
- dumbass
- jackass
- douchebag
- crap

### Sexual or degrading insults
- slut
- whore
- skank
- hoe
- pervert
- horny (context-dependent)
- pimp (context-dependent)

### Common insults (lower severity / context-dependent)
- idiot
- moron
- stupid
- dumb
- loser
- freak
- creep
- scumbag
- trash
- shut up

## 2. Hindi (Devanagari and common Roman spellings)

### Strong profanity
- मदरचोद — madarchod
- बहनचोद — behenchod / bhenchod
- भोसड़ीके — bhosdike
- चूतिया — chutiya
- गांडू — gaandu / gandu
- लंड — lund
- रंडी — randi
- हरामी — harami
- कमीना — kamina
- मादरचोद — maadarchod

### Common insults / milder abuse
- साला — saala
- कुत्ता — kutta
- कुत्ती — kutti
- गधा — gadha
- उल्लू — ullu
- नालायक — nalayak
- बेवकूफ — bewakoof
- पागल — pagal (context-dependent)
- घटिया — ghatiya

## 3. Tamil (Tamil script and common Roman spellings)

### Strong profanity
- தேவிடியா — thevidiya
- புண்டை — pundai / pundai
- புண்டமாவனே — pundamavane
- சுன்னி — sunni
- பூல் — pool
- ஓம்மால — ommaala
- ஓம்பு — oombu
- மயிரு — mayiru (severity depends on use)

### Common insults / milder abuse
- நாயே — naaye
- லூசு — loosu
- முட்டாள் — muttal
- பைத்தியம் — paithiyam
- கேவலம் — kevalam
- பொறுக்கி — porukki
- அறிவில்லாதவன் — arivillathavan

## 4. Malayalam (Malayalam script and common Roman spellings)

### Strong profanity
- മൈര് — myre / maire
- പൂറിമോൻ — poorimone
- തായോളി — thayoli
- തേണ്ടി — thendi
- കുണ്ണ — kunna
- കൂതി — koothi
- പന്നി — panni
- ഊമ്പ് — oombu
- ഊമ്പിക്കോ — oombikko

### Common insults / milder abuse
- പട്ടി — patti
- പോടാ — poda (context-dependent)
- മണ്ടൻ — mandan
- മണ്ടി — mandi
- പൊട്ടൻ — pottan
- ചെറ്റ — chetta / chetta (context-dependent)

## 5. Hate, harassment, and threats

Do not rely on a profanity dictionary alone. Detect and review:
- Slurs or dehumanizing language targeting protected groups.
- Threats of physical or sexual violence.
- Encouragement of self-harm or violence.
- Doxxing, stalking, blackmail, and targeted harassment.
- Repeated unwanted sexual comments or requests.
- Identity-based insults, including coded language and local slang.

Maintain a separately reviewed, region-specific hate-speech list. Avoid publishing or hard-coding an unreviewed list of identity slurs: meanings and severity depend heavily on target and context.

## 6. Evasion and spelling variations to account for

Users may bypass exact matching by:
- Replacing letters with numbers or symbols: `f*ck`, `sh!t`, `b1tch`.
- Adding spaces or punctuation: `f u c k`, `b.e.h.e.n.c.h.o.d`.
- Repeating letters: `fuuuck`, `shiiiit`.
- Mixing scripts or languages in one word.
- Using phonetic spellings, regional spellings, abbreviations, or emojis.
- Inserting zero-width or other invisible Unicode characters.

## 7. Recommended moderation implementation

1. **Normalize text before matching:** Unicode NFKC normalization, lowercase conversion, removal of zero-width characters, and careful whitespace/punctuation normalization.
2. **Keep language-specific dictionaries:** Store script forms, Roman transliterations, common spelling variants, and severity labels separately.
3. **Use phrase and boundary matching:** Avoid blocking innocent words that merely contain a flagged substring.
4. **Use severity levels:**  
   - `low`: mild insult or context-dependent term  
   - `medium`: direct profanity or degrading insult  
   - `high`: severe sexual abuse, targeted harassment, or repeated abuse  
   - `critical`: credible threat, doxxing, or targeted hate/violent incitement
5. **Use context-aware review:** A word may appear in education, reporting, quoting, or anti-abuse discussion. Do not automatically punish every occurrence.
6. **Provide user controls:** Warn, mask, hide, block, or send for human review depending on severity and repetition.
7. **Log moderation decisions safely:** Store the matched term, language, rule/version, action, and timestamp. Restrict access to sensitive moderation logs.
8. **Test continuously:** Ask native speakers to review regional terms and test false positives before deployment.

## 8. Suggested machine-readable record format

Use structured records rather than one undifferentiated blocklist:

```json
{
  "term": "example",
  "language": "en",
  "script": "Latin",
  "severity": "medium",
  "category": "profanity",
  "variants": ["exam-ple"],
  "action": "review"
}
```

**Deployment note:** Treat this file as a seed list. Before production use, have native speakers review the Hindi, Tamil, and Malayalam entries, add local dialect variants, and validate false positives against real platform content.
