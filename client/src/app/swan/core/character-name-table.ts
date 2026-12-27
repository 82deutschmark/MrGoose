/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Unicode names, in small letters, of characters that cannot be seen or can pass for a Latin letter. JavaScript does not
 *          have them. A name that follows from another one, such as a capital from its small letter, is not listed:
 *          character-names.ts works those out.
 * SRP/DRY check: Pass - data only. Each line is a code point and then the names from there on, one for each next character. A prefix
 *          with a colon stands for the start of a name, see NAME_STARTS. Checked against Unicode 15.
 */

export const NAME_STARTS: Readonly<Record<string, string>> = {
  l: 'latin small letter ', L: 'latin capital letter ', s: 'latin letter small capital ', y: 'latin letter ', x: 'combining latin small letter ',
  c: 'cyrillic small letter ', C: 'cyrillic capital letter ', g: 'greek small letter ', G: 'greek capital letter ',
  n: 'modifier letter small ', N: 'modifier letter capital ', m: 'modifier letter ', '+': 'combining ',
  a: 'armenian small letter ', e: 'cherokee letter ', t: 'georgian mtavruli capital letter ', u: 'sundanese ', v: 'vedic ',
  k: 'halfwidth katakana letter ', h: 'halfwidth hangul letter ', f: 'vulgar fraction ', r: 'small roman numeral ', R: 'roman numeral ',
  d: 'double-struck ', b: 'script small ', B: 'script capital ', K: 'black-letter capital ',
  M: 'mongolian free variation selector ', H: 'egyptian hieroglyph ', S: 'shorthand format ', U: 'musical symbol ', A: 'arabic ',
};

export const NAME_TABLE = `20 space;exclamation mark;quotation mark;number sign;dollar sign;percent sign;ampersand;apostrophe;left parenthesis;right parenthesis;asterisk;plus sign;comma;hyphen-minus;full stop;solidus;digit zero;digit one;digit two;digit three;digit four;digit five;digit six;digit seven;digit eight;digit nine;colon;semicolon;less-than sign;equals sign;greater-than sign;question mark;commercial at
5b left square bracket;reverse solidus;right square bracket;circumflex accent;low line;grave accent
61 l:a;l:b;l:c;l:d;l:e;l:f;l:g;l:h;l:i;l:j;l:k;l:l;l:m;l:n;l:o;l:p;l:q;l:r;l:s;l:t;l:u;l:v;l:w;l:x;l:y;l:z;left curly bracket;vertical line;right curly bracket;tilde
a0 no-break space;inverted exclamation mark;cent sign;pound sign;currency sign;yen sign;broken bar;section sign;diaeresis;copyright sign;feminine ordinal indicator;left-pointing double angle quotation mark;not sign;soft hyphen;registered sign;macron;degree sign;plus-minus sign;superscript two;superscript three;acute accent;micro sign;pilcrow sign;middle dot;cedilla;superscript one;masculine ordinal indicator;right-pointing double angle quotation mark;f:one quarter;f:one half;f:three quarters;inverted question mark
d7 multiplication sign
df l:sharp s
e6 l:ae
f0 l:eth
f7 division sign;l:o with stroke
fe l:thorn
111 l:d with stroke
127 l:h with stroke
131 l:dotless i
133 latin small ligature ij
138 l:kra
140 l:l with middle dot
142 l:l with stroke
149 l:n preceded by apostrophe
14b l:eng
153 latin small ligature oe
167 l:t with stroke
17f l:long s;l:b with stroke
183 l:b with topbar
185 l:tone six
188 l:c with hook;L:african d
18c l:d with topbar;l:turned delta;L:reversed e
192 l:f with hook
195 l:hv
199 l:k with hook;l:l with bar;l:lambda with stroke
19e l:n with long right leg;L:o with middle tilde
1a3 l:oi
1a5 l:p with hook;y:yr
1a8 l:tone two
1aa y:reversed esh loop;l:t with palatal hook
1ad l:t with hook
1b4 l:y with hook
1b6 l:z with stroke
1b9 l:ezh reversed;l:ezh with tail;y:two with stroke
1bd l:tone five;y:inverted glottal stop with stroke;y:wynn;y:dental click;y:lateral click;y:alveolar click;y:retroflex click
1c5 L:d with small letter z with caron;l:dz with caron
1c8 L:l with small letter j;l:lj
1cb L:n with small letter j;l:nj
1dd l:turned e
1e5 l:g with stroke
1f2 L:d with small letter z;l:dz
1f6 L:hwair;L:wynn
1ff l:o with stroke and acute
21d l:yogh
221 l:d with curl
223 l:ou
225 l:z with hook
234 l:l with curl;l:n with curl;l:t with curl;l:dotless j;l:db digraph;l:qp digraph;L:a with stroke
23c l:c with stroke
23e L:t with diagonal stroke;l:s with swash tail;l:z with swash tail
242 l:glottal stop
247 l:e with stroke
249 l:j with stroke;L:small q with hook tail;l:q with hook tail
24d l:r with stroke
24f l:y with stroke;l:turned a;l:alpha;l:turned alpha;l:b with hook;l:open o;l:c with curl;l:d with tail;l:d with hook;l:reversed e;l:schwa;l:schwa with hook;l:open e;l:reversed open e;l:reversed open e with hook;l:closed reversed open e;l:dotless j with stroke;l:g with hook;l:script g;s:g;l:gamma;l:rams horn;l:turned h;l:h with hook;l:heng with hook;l:i with stroke;l:iota;s:i;l:l with middle tilde;l:l with belt;l:l with retroflex hook;l:lezh;l:turned m;l:turned m with long leg;l:m with hook;l:n with left hook;l:n with retroflex hook;s:n;l:barred o;s:oe;l:closed omega;l:phi;l:turned r;l:turned r with long leg;l:turned r with hook;l:r with long leg;l:r with tail;l:r with fishhook;l:reversed r with fishhook;s:r;s:inverted r;l:s with hook;l:esh;l:dotless j with stroke and hook;l:squat reversed esh;l:esh with curl;l:turned t;l:t with retroflex hook;l:u bar;l:upsilon;l:v with hook;l:turned v;l:turned w;l:turned y;s:y;l:z with retroflex hook;l:z with curl;l:ezh;l:ezh with curl;y:glottal stop;y:pharyngeal voiced fricative;y:inverted glottal stop;y:stretched c;y:bilabial click;s:b;l:closed open e;s:g with hook;s:h;l:j with crossed-tail;l:turned k;s:l;l:q with hook;y:glottal stop with stroke;y:reversed glottal stop with stroke;l:dz digraph;l:dezh digraph;l:dz digraph with curl;l:ts digraph;l:tesh digraph;l:tc digraph with curl;l:feng digraph;l:ls digraph;l:lz digraph;y:bilabial percussive;y:bidental percussive;l:turned h with fishhook;l:turned h with fishhook and tail;n:h;n:h with hook;n:j;n:r;n:turned r;n:turned r with hook;n:capital inverted r;n:w;n:y;m:prime;m:double prime;m:turned comma;m:apostrophe;m:reversed comma;m:right half ring;m:left half ring;m:glottal stop;m:reversed glottal stop;m:left arrowhead;m:right arrowhead;m:up arrowhead;m:down arrowhead;m:circumflex accent;caron;m:vertical line;m:macron;m:acute accent;m:grave accent;m:low vertical line;m:low macron;m:low grave accent;m:low acute accent;m:triangular colon;m:half triangular colon;m:centred right half ring;m:centred left half ring;m:up tack;m:down tack;m:plus sign;m:minus sign;breve;dot above;ring above;ogonek;small tilde;double acute accent;m:rhotic hook;m:cross accent;n:gamma;n:l;n:s;n:x;n:reversed glottal stop;m:extra-high tone bar;m:high tone bar;m:mid tone bar;m:low tone bar;m:extra-low tone bar;m:yin departing tone mark;m:yang departing tone mark;m:voicing;m:unaspirated;m:double apostrophe;m:low down arrowhead;m:low up arrowhead;m:low left arrowhead;m:low right arrowhead;m:low ring;m:middle grave accent;m:middle double grave accent;m:middle double acute accent;m:low tilde;m:raised colon;m:begin high tone;m:end high tone;m:begin low tone;m:end low tone;m:shelf;m:open shelf;m:low left arrow;+:grave accent;+:acute accent;+:circumflex accent;+:tilde;+:macron;+:overline;+:breve;+:dot above;+:diaeresis;+:hook above;+:ring above;+:double acute accent;+:caron;+:vertical line above;+:double vertical line above;+:double grave accent;+:candrabindu;+:inverted breve;+:turned comma above;+:comma above;+:reversed comma above;+:comma above right;+:grave accent below;+:acute accent below;+:left tack below;+:right tack below;+:left angle above;+:horn;+:left half ring below;+:up tack below;+:down tack below;+:plus sign below;+:minus sign below;+:palatalized hook below;+:retroflex hook below;+:dot below;+:diaeresis below;+:ring below;+:comma below;+:cedilla;+:ogonek;+:vertical line below;+:bridge below;+:inverted double arch below;+:caron below;+:circumflex accent below;+:breve below;+:inverted breve below;+:tilde below;+:macron below;+:low line;+:double low line;+:tilde overlay;+:short stroke overlay;+:long stroke overlay;+:short solidus overlay;+:long solidus overlay;+:right half ring below;+:inverted bridge below;+:square below;+:seagull below;+:x above;+:vertical tilde;+:double overline;+:grave tone mark;+:acute tone mark;+:greek perispomeni;+:greek koronis;+:greek dialytika tonos;+:greek ypogegrammeni;+:bridge above;+:equals sign below;+:double vertical line below;+:left angle below;+:not tilde above;+:homothetic above;+:almost equal to above;+:left right arrow below;+:upwards arrow below;+:grapheme joiner;+:right arrowhead above;+:left half ring above;+:fermata;+:x below;+:left arrowhead below;+:right arrowhead below;+:right arrowhead and up arrowhead below;+:right half ring above;+:dot above right;+:asterisk below;+:double ring below;+:zigzag above;+:double breve below;+:double breve;+:double macron;+:double macron below;+:double tilde;+:double inverted breve;+:double rightwards arrow below;x:a;x:e;x:i;x:o;x:u;x:c;x:d;x:h;x:m;x:r;x:t;x:v;x:x
371 g:heta
373 g:archaic sampi;greek numeral sign;greek lower numeral sign
377 g:pamphylian digamma
37a greek ypogegrammeni;greek small reversed lunate sigma symbol;greek small dotted lunate sigma symbol;greek small reversed dotted lunate sigma symbol;greek question mark;G:yot
384 greek tonos;greek dialytika tonos
387 greek ano teleia
3b1 g:alpha;g:beta;g:gamma;g:delta;g:epsilon;g:zeta;g:eta;g:theta;g:iota;g:kappa;g:lamda;g:mu;g:nu;g:xi;g:omicron;g:pi;g:rho;g:final sigma;g:sigma;g:tau;g:upsilon;g:phi;g:chi;g:psi;g:omega
3cf greek capital kai symbol;greek beta symbol;greek theta symbol;greek upsilon with hook symbol;greek upsilon with acute and hook symbol;greek upsilon with diaeresis and hook symbol;greek phi symbol;greek pi symbol;greek kai symbol
3d8 greek letter archaic koppa;g:archaic koppa;greek letter stigma;g:stigma;greek letter digamma;g:digamma;greek letter koppa;g:koppa;greek letter sampi;g:sampi
3e3 coptic small letter shei
3e5 coptic small letter fei
3e7 coptic small letter khei
3e9 coptic small letter hori
3eb coptic small letter gangia
3ed coptic small letter shima
3ef coptic small letter dei;greek kappa symbol;greek rho symbol;greek lunate sigma symbol;greek letter yot;greek capital theta symbol;greek lunate epsilon symbol;greek reversed lunate epsilon symbol
3f8 g:sho;greek capital lunate sigma symbol
3fb g:san;greek rho with stroke symbol
430 c:a;c:be;c:ve;c:ghe;c:de;c:ie;c:zhe;c:ze;c:i;c:short i;c:ka;c:el;c:em;c:en;c:o;c:pe;c:er;c:es;c:te;c:u;c:ef;c:ha;c:tse;c:che;c:sha;c:shcha;c:hard sign;c:yeru;c:soft sign;c:e;c:yu;c:ya
451 c:io;c:dje;c:gje;c:ukrainian ie;c:dze;c:byelorussian-ukrainian i;c:yi;c:je;c:lje;c:nje;c:tshe;c:kje
45e c:short u;c:dzhe
461 c:omega
463 c:yat
465 c:iotified e
467 c:little yus
469 c:iotified little yus
46b c:big yus
46d c:iotified big yus
46f c:ksi
471 c:psi
473 c:fita
475 c:izhitsa
477 c:izhitsa with double grave accent
479 c:uk
47b c:round omega
47d c:omega with titlo
47f c:ot
481 c:koppa;cyrillic thousands sign;+:cyrillic titlo;+:cyrillic palatalization;+:cyrillic dasia pneumata;+:cyrillic psili pneumata;+:cyrillic pokrytie;+:cyrillic hundred thousands sign;+:cyrillic millions sign
48b c:short i with tail
48d c:semisoft sign
48f c:er with tick
491 c:ghe with upturn
493 c:ghe with stroke
495 c:ghe with middle hook
497 c:zhe with descender
499 c:ze with descender
49b c:ka with descender
49d c:ka with vertical stroke
49f c:ka with stroke
4a1 c:bashkir ka
4a3 c:en with descender
4a5 cyrillic small ligature en ghe
4a7 c:pe with middle hook
4a9 c:abkhasian ha
4ab c:es with descender
4ad c:te with descender
4af c:straight u
4b1 c:straight u with stroke
4b3 c:ha with descender
4b5 cyrillic small ligature te tse
4b7 c:che with descender
4b9 c:che with vertical stroke
4bb c:shha
4bd c:abkhasian che
4bf c:abkhasian che with descender
4c0 cyrillic letter palochka
4c4 c:ka with hook
4c6 c:el with tail
4c8 c:en with hook
4ca c:en with tail
4cc c:khakassian che
4ce c:em with tail;c:palochka
4d5 cyrillic small ligature a ie
4d9 c:schwa
4e1 c:abkhasian dze
4e9 c:barred o
4f7 c:ghe with descender
4fb c:ghe with stroke and hook
4fd c:ha with hook
4ff c:ha with stroke
501 c:komi de
503 c:komi dje
505 c:komi zje
507 c:komi dzje
509 c:komi lje
50b c:komi nje
50d c:komi sje
50f c:komi tje
511 c:reversed ze
513 c:el with hook
515 c:lha
517 c:rha
519 c:yae
51b c:qa
51d c:we
51f c:aleut ka
521 c:el with middle hook
523 c:en with middle hook
525 c:pe with descender
527 c:shha with descender
529 c:en with left hook
52b c:dzzhe
52d c:dche
52f c:el with descender
559 armenian modifier letter left half ring;armenian apostrophe;armenian emphasis mark;armenian exclamation mark;armenian comma;armenian question mark;armenian abbreviation mark;a:turned ayb;a:ayb;a:ben;a:gim;a:da;a:ech;a:za;a:eh;a:et;a:to;a:zhe;a:ini;a:liwn;a:xeh;a:ca;a:ken;a:ho;a:ja;a:ghad;a:cheh;a:men;a:yi;a:now;a:sha;a:vo;a:cha;a:peh;a:jheh;a:ra;a:seh;a:vew;a:tiwn;a:reh;a:co;a:yiwn;a:piwr;a:keh;a:oh;a:feh;armenian small ligature ech yiwn;a:yi with stroke;armenian full stop;armenian hyphen
58d right-facing armenian eternity sign;left-facing armenian eternity sign;armenian dram sign
600 A:number sign;A:sign sanah;A:footnote marker;A:sign safha;A:sign samvat;A:number mark above
61c A:letter mark
6dd A:end of ayah
70f syriac abbreviation mark
890 A:pound mark above;A:piastre mark above
8e2 A:disputed end of ayah
115f hangul choseong filler;hangul jungseong filler
13a0 e:a;e:e;e:i;e:o;e:u;e:v;e:ga;e:ka;e:ge;e:gi;e:go;e:gu;e:gv;e:ha;e:he;e:hi;e:ho;e:hu;e:hv;e:la;e:le;e:li;e:lo;e:lu;e:lv;e:ma;e:me;e:mi;e:mo;e:mu;e:na;e:hna;e:nah;e:ne;e:ni;e:no;e:nu;e:nv;e:qua;e:que;e:qui;e:quo;e:quu;e:quv;e:sa;e:s;e:se;e:si;e:so;e:su;e:sv;e:da;e:ta;e:de;e:te;e:di;e:ti;e:do;e:du;e:dv;e:dla;e:tla;e:tle;e:tli;e:tlo;e:tlu;e:tlv;e:tsa;e:tse;e:tsi;e:tso;e:tsu;e:tsv;e:wa;e:we;e:wi;e:wo;e:wu;e:wv;e:ya;e:ye;e:yi;e:yo;e:yu;e:yv;e:mv
13f8 cherokee small letter ye;cherokee small letter yi;cherokee small letter yo;cherokee small letter yu;cherokee small letter yv;cherokee small letter mv
1680 ogham space mark
17b4 khmer vowel inherent aq;khmer vowel inherent aa
180b M:one;M:two;M:three;mongolian vowel separator;M:four
1c80 c:rounded ve;c:long-legged de;c:narrow o;c:wide es;c:tall te;c:three-legged te;c:tall hard sign;c:tall yat;c:unblended uk
1c90 t:an;t:ban;t:gan;t:don;t:en;t:vin;t:zen;t:tan;t:in;t:kan;t:las;t:man;t:nar;t:on;t:par;t:zhar;t:rae;t:san;t:tar;t:un;t:phar;t:khar;t:ghan;t:qar;t:shin;t:chin;t:can;t:jil;t:cil;t:char;t:xan;t:jhan;t:hae;t:he;t:hie;t:we;t:har;t:hoe;t:fi;t:yn;t:elifi;t:turned gan;t:ain
1cbd t:aen;t:hard sign;t:labial sign;u:punctuation bindu surya;u:punctuation bindu panglong;u:punctuation bindu purnama;u:punctuation bindu cakra;u:punctuation bindu leu satanga;u:punctuation bindu ka satanga;u:punctuation bindu da satanga;u:punctuation bindu ba satanga
1cd0 v:tone karshana;v:tone shara;v:tone prenkha;v:sign nihshvasa;v:sign yajurvedic midline svarita;v:tone yajurvedic aggravated independent svarita;v:tone yajurvedic independent svarita;v:tone yajurvedic kathaka independent svarita;v:tone candra below;v:tone yajurvedic kathaka independent svarita schroeder;v:tone double svarita;v:tone triple svarita;v:tone kathaka anudatta;v:tone dot below;v:tone two dots below;v:tone three dots below;v:tone rigvedic kashmiri independent svarita;v:tone atharvavedic independent svarita;v:sign visarga svarita;v:sign visarga udatta;v:sign reversed visarga udatta;v:sign visarga anudatta;v:sign reversed visarga anudatta;v:sign visarga udatta with tail;v:sign visarga anudatta with tail;v:sign anusvara antargomukha;v:sign anusvara bahirgomukha;v:sign anusvara vamagomukha;v:sign anusvara vamagomukha with tail;v:sign tiryak;v:sign hexiform long anusvara;v:sign long anusvara;v:sign rthang long anusvara;v:sign anusvara ubhayato mukha;v:sign ardhavisarga;v:sign rotated ardhavisarga;v:tone candra above;v:sign jihvamuliya;v:sign upadhmaniya;v:sign atikrama;v:tone ring above;v:tone double ring above;v:sign double anusvara antargomukha
1d00 s:a;s:ae;l:turned ae;s:barred b;s:c;s:d;s:eth;s:e;l:turned open e;l:turned i;s:j;s:k;s:l with stroke;s:m;s:reversed n;s:o;s:open o;l:sideways o;l:sideways open o;l:sideways o with stroke;l:turned oe;s:ou;l:top half o;l:bottom half o;s:p;s:reversed r;s:turned r;s:t;s:u;l:sideways u;l:sideways diaeresized u;l:sideways turned m;s:v;s:w;s:z;s:ezh;y:voiced laryngeal spirant;y:ain;greek letter small capital gamma;greek letter small capital lamda;greek letter small capital pi;greek letter small capital rho;greek letter small capital psi;cyrillic letter small capital el;N:a;N:ae;N:b;N:barred b;N:d;N:e;N:reversed e;N:g;N:h;N:i;N:j;N:k;N:l;N:m;N:n;N:reversed n;N:o;N:ou;N:p;N:r;N:t;N:u;N:w;n:a;n:turned a;n:alpha;n:turned ae;n:b;n:d;n:e;n:schwa;n:open e;n:turned open e;n:g;n:turned i;n:k;n:m;n:eng;n:o;n:open o;n:top half o;n:bottom half o;n:p;n:t;n:u;n:sideways u;n:turned m;n:v;n:ain;n:beta;n:greek gamma;n:delta;n:greek phi;n:chi;latin subscript small letter i;latin subscript small letter r;latin subscript small letter u;latin subscript small letter v;greek subscript small letter beta;greek subscript small letter gamma;greek subscript small letter rho;greek subscript small letter phi;greek subscript small letter chi;l:ue;l:b with middle tilde;l:d with middle tilde;l:f with middle tilde;l:m with middle tilde;l:n with middle tilde;l:p with middle tilde;l:r with middle tilde;l:r with fishhook and middle tilde;l:s with middle tilde;l:t with middle tilde;l:z with middle tilde;l:turned g;m:cyrillic en;l:insular g;l:th with strikethrough;latin small capital letter i with stroke;l:iota with stroke;l:p with stroke;latin small capital letter u with stroke;l:upsilon with stroke;l:b with palatal hook;l:d with palatal hook;l:f with palatal hook;l:g with palatal hook;l:k with palatal hook;l:l with palatal hook;l:m with palatal hook;l:n with palatal hook;l:p with palatal hook;l:r with palatal hook;l:s with palatal hook;l:esh with palatal hook;l:v with palatal hook;l:x with palatal hook;l:z with palatal hook;l:a with retroflex hook;l:alpha with retroflex hook;l:d with hook and tail;l:e with retroflex hook;l:open e with retroflex hook;l:reversed open e with retroflex hook;l:schwa with retroflex hook;l:i with retroflex hook;l:open o with retroflex hook;l:esh with retroflex hook;l:u with retroflex hook;l:ezh with retroflex hook;n:turned alpha;n:c;n:c with curl;n:eth;n:reversed open e;n:f;n:dotless j with stroke;n:script g;n:turned h;n:i with stroke;n:iota;n:capital i;n:capital i with stroke;n:j with crossed-tail;n:l with retroflex hook;n:l with palatal hook;n:capital l;n:m with hook;n:turned m with long leg;n:n with left hook;n:n with retroflex hook;n:capital n;n:barred o;n:phi;n:s with hook;n:esh;n:t with palatal hook;n:u bar;n:upsilon;n:capital u;n:v with hook;n:turned v;n:z;n:z with retroflex hook;n:z with curl;n:ezh;n:theta;+:dotted grave accent;+:dotted acute accent;+:snake below;+:suspension mark;+:macron-acute;+:grave-macron;+:macron-grave;+:acute-macron;+:grave-acute-grave;+:acute-grave-acute;x:r below;+:breve-macron;+:macron-breve;+:double circumflex above;+:ogonek above;+:zigzag below;+:is below;+:ur above;+:us above;x:flattened open a above;x:ae;x:ao;x:av;x:c cedilla;x:insular d;x:eth;x:g;+:latin letter small capital g;x:k;x:l;+:latin letter small capital l;+:latin letter small capital m;x:n;+:latin letter small capital n;+:latin letter small capital r;x:r rotunda;x:s;x:long s;x:z;x:alpha;x:b;x:beta;x:schwa;x:f;x:l with double middle tilde;x:o with light centralization stroke;x:p;x:esh;x:u with light centralization stroke;x:w;x:a with diaeresis;x:o with diaeresis;x:u with diaeresis;+:up tack above;+:kavyka above right;+:kavyka above left;+:dot above left;+:wide inverted bridge below;+:dot below left;+:deletion mark;+:double inverted breve below;+:almost equal to below;+:left arrowhead above;+:right arrowhead and down arrowhead below
1e9a l:a with right half ring
1e9c l:long s with diagonal stroke;l:long s with high stroke
1e9f l:delta
1ead l:a with circumflex and dot below
1eb7 l:a with breve and dot below
1ec7 l:e with circumflex and dot below
1ed9 l:o with circumflex and dot below
1efb l:middle-welsh ll
1efd l:middle-welsh v
1eff l:y with loop
1fbd greek koronis;greek prosgegrammeni;greek psili;greek perispomeni;greek dialytika and perispomeni
1fcd greek psili and varia;greek psili and oxia;greek psili and perispomeni
1fdd greek dasia and varia;greek dasia and oxia;greek dasia and perispomeni
1fed greek dialytika and varia;greek dialytika and oxia;greek varia
1ffd greek oxia;greek dasia
2000 en quad;em quad;en space;em space;three-per-em space;four-per-em space;six-per-em space;figure space;punctuation space;thin space;hair space;zero width space;zero width non-joiner;zero width joiner;left-to-right mark;right-to-left mark;hyphen;non-breaking hyphen;figure dash;en dash;em dash;horizontal bar;double vertical line;double low line;left single quotation mark;right single quotation mark;single low-9 quotation mark;single high-reversed-9 quotation mark;left double quotation mark;right double quotation mark;double low-9 quotation mark;double high-reversed-9 quotation mark;dagger;double dagger;bullet;triangular bullet;one dot leader;two dot leader;horizontal ellipsis;hyphenation point;line separator;paragraph separator;left-to-right embedding;right-to-left embedding;pop directional formatting;left-to-right override;right-to-left override;narrow no-break space;per mille sign;per ten thousand sign;prime;double prime;triple prime;reversed prime;reversed double prime;reversed triple prime;caret;single left-pointing angle quotation mark;single right-pointing angle quotation mark;reference mark;double exclamation mark;interrobang;overline;undertie;character tie;caret insertion point;asterism;hyphen bullet;fraction slash;left square bracket with quill;right square bracket with quill;double question mark;question exclamation mark;exclamation question mark;tironian sign et;reversed pilcrow sign;black leftwards bullet;black rightwards bullet;low asterisk;reversed semicolon;close up;two asterisks aligned vertically;commercial minus sign;swung dash;inverted undertie;flower punctuation mark;three dot punctuation;quadruple prime;four dot punctuation;five dot punctuation;two dot punctuation;four dot mark;dotted cross;tricolon;vertical four dots;medium mathematical space;word joiner;function application;invisible times;invisible separator;invisible plus
2066 left-to-right isolate;right-to-left isolate;first strong isolate;pop directional isolate;inhibit symmetric swapping;activate symmetric swapping;inhibit arabic form shaping;activate arabic form shaping;national digit shapes;nominal digit shapes
2100 account of;addressed to the subject;d:capital c;degree celsius;centre line symbol;care of;cada una;euler constant;scruple;degree fahrenheit;b:g;B:h;K:h;d:capital h;planck constant;planck constant over two pi;B:i;K:i;B:l;b:l;l b bar symbol;d:capital n;numero sign;sound recording copyright;B:p;d:capital p;d:capital q;B:r;K:r;d:capital r;prescription take;response;service mark;telephone sign;trade mark sign;versicle;d:capital z;ounce sign;ohm sign;inverted ohm sign;K:z;turned greek small letter iota;kelvin sign;angstrom sign;B:b;K:c;estimated symbol;b:e;B:e;B:f
2133 B:m;b:o;alef symbol;bet symbol;gimel symbol;dalet symbol;information source;rotated capital q;facsimile sign;d:small pi;d:small gamma;d:capital gamma;d:capital pi;d:n-ary summation;turned sans-serif capital g;turned sans-serif capital l;reversed sans-serif capital l;turned sans-serif capital y;d:italic capital d;d:italic small d;d:italic small e;d:italic small i;d:italic small j;property line;turned ampersand;per sign;aktieselskab;turned small f;symbol for samaritan source;f:one seventh;f:one ninth;f:one tenth;f:one third;f:two thirds;f:one fifth;f:two fifths;f:three fifths;f:four fifths;f:one sixth;f:five sixths;f:one eighth;f:three eighths;f:five eighths;f:seven eighths;fraction numerator one
2170 r:one;r:two;r:three;r:four;r:five;r:six;r:seven;r:eight;r:nine;r:ten;r:eleven;r:twelve;r:fifty;r:one hundred;r:five hundred;r:one thousand;R:one thousand c d;R:five thousand;R:ten thousand;R:reversed one hundred;l:reversed c;R:six late form;R:fifty early form;R:fifty thousand;R:one hundred thousand;f:zero thirds;turned digit two;turned digit three
2800 braille pattern blank
3000 ideographic space
3164 hangul filler
feff zero width no-break space
ff5f fullwidth left white parenthesis;fullwidth right white parenthesis;halfwidth ideographic full stop;halfwidth left corner bracket;halfwidth right corner bracket;halfwidth ideographic comma;halfwidth katakana middle dot;k:wo;k:small a;k:small i;k:small u;k:small e;k:small o;k:small ya;k:small yu;k:small yo;k:small tu;halfwidth katakana-hiragana prolonged sound mark;k:a;k:i;k:u;k:e;k:o;k:ka;k:ki;k:ku;k:ke;k:ko;k:sa;k:si;k:su;k:se;k:so;k:ta;k:ti;k:tu;k:te;k:to;k:na;k:ni;k:nu;k:ne;k:no;k:ha;k:hi;k:hu;k:he;k:ho;k:ma;k:mi;k:mu;k:me;k:mo;k:ya;k:yu;k:yo;k:ra;k:ri;k:ru;k:re;k:ro;k:wa;k:n;halfwidth katakana voiced sound mark;halfwidth katakana semi-voiced sound mark;halfwidth hangul filler;h:kiyeok;h:ssangkiyeok;h:kiyeok-sios;h:nieun;h:nieun-cieuc;h:nieun-hieuh;h:tikeut;h:ssangtikeut;h:rieul;h:rieul-kiyeok;h:rieul-mieum;h:rieul-pieup;h:rieul-sios;h:rieul-thieuth;h:rieul-phieuph;h:rieul-hieuh;h:mieum;h:pieup;h:ssangpieup;h:pieup-sios;h:sios;h:ssangsios;h:ieung;h:cieuc;h:ssangcieuc;h:chieuch;h:khieukh;h:thieuth;h:phieuph;h:hieuh
ffc2 h:a;h:ae;h:ya;h:yae;h:eo;h:e
ffca h:yeo;h:ye;h:o;h:wa;h:wae;h:oe
ffd2 h:yo;h:u;h:weo;h:we;h:wi;h:yu
ffda h:eu;h:yi;h:i
ffe0 fullwidth cent sign;fullwidth pound sign;fullwidth not sign;fullwidth macron;fullwidth broken bar;fullwidth yen sign;fullwidth won sign
ffe8 halfwidth forms light vertical;halfwidth leftwards arrow;halfwidth upwards arrow;halfwidth rightwards arrow;halfwidth downwards arrow;halfwidth black square;halfwidth white circle
fff9 interlinear annotation anchor;interlinear annotation separator;interlinear annotation terminator
110bd kaithi number sign
110cd kaithi number sign above
13430 H:vertical joiner;H:horizontal joiner;H:insert at top start;H:insert at bottom start;H:insert at top end;H:insert at bottom end;H:overlay middle;H:begin segment;H:end segment;H:insert at middle;H:insert at top;H:insert at bottom;H:begin enclosure;H:end enclosure;H:begin walled enclosure;H:end walled enclosure
1bca0 S:letter overlap;S:continuing overlap;S:down step;S:up step
1d173 U:begin beam;U:end beam;U:begin tie;U:end tie;U:begin slur;U:end slur;U:begin phrase;U:end phrase
1d6a4 mathematical italic small dotless i;mathematical italic small dotless j
1d7ca mathematical bold capital digamma;mathematical bold small digamma
e0001 language tag
e007f cancel tag`;
