/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Letter tables for alphabets, rough on purpose, written from memory and checked by no reader: Cyrillic (with
 *          Ukrainian and Belarusian), Greek, Armenian and Georgian beside ICU's own spelling, and Deseret, Shavian and Old
 *          Persian, which ICU does not have. Ported from Swan Singer's LetterTablesMore.swift.
 * SRP/DRY check: Pass - data only; the reader is LetterTables.Replace.
 */
namespace MrGoose.Backend.Services.Swan;

public static partial class LetterTables
{
    /// Laid over the Russian table: its own i, the hard g beside the breathy one, and the letters for "ye" and "yi".
    const string Ukrainian = "i і y и h г g ґ ye є yi ї e е shch щ ee і";

    /// Laid over the Russian table: its own i, the short u for "w", a hard e, and no single letter for "shch".
    const string Belarusian = "i і y ы w ў e э ye е h г shch шч ee і o о yo ё";

    /// Russian letters by sound. "c" is always hard and "y" is always short.
    const string CyrillicRough =
        "a а b б c к d д e е f ф g г h х i и j дж " +
        "k к l л m м n н o о p п q к r р s с t т " +
        "u у v в w в x кс y й z з " +
        "shch щ zh ж kh х ts ц ch ч sh ш ph ф th т ck к " +
        "qu кв yu ю ya я yo ё oo у ee и";

    /// Greek nearly letter for letter, with one kind of s everywhere.
    const string GreekRough =
        "a α b β c κ d δ e ε f φ g γ h χ i ι j τζ " +
        "k κ l λ m μ n ν o ο p π q κ r ρ s σ t τ " +
        "u υ v β w ου x ξ y υ z ζ " +
        "th θ ph φ ch χ ps ψ ks ξ ck κ rh ρ qu κου oo ου ee ι";

    /// Armenian by sound; "u" is always two letters.
    const string ArmenianRough =
        "a ա b բ c կ d դ e ե f ֆ g գ h հ i ի j ջ " +
        "k կ l լ m մ n ն o ո p պ q ք r ր s ս t տ " +
        "u ու v վ w վ x քս y յ z զ " +
        "sh շ ch չ zh ժ kh խ ts ծ dz ձ gh ղ th թ ph փ tch ճ rr ռ " +
        "ck կ qu քվ oo ու ee ի";

    /// Georgian everyday letters by sound. It has no f, so that takes the breathy p, as in its loan words.
    const string GeorgianRough =
        "a ა b ბ c კ d დ e ე f ფ g გ h ჰ i ი j ჯ " +
        "k კ l ლ m მ n ნ o ო p პ q ყ r რ s ს t ტ " +
        "u უ v ვ w ვ x ქს y ი z ზ " +
        "sh შ ch ჩ zh ჟ kh ხ ts ც dz ძ gh ღ " +
        "ph ფ th თ ck კ qu კვ oo უ ee ი";

    /// An alphabet made for English. A single vowel always takes the short sign.
    const string Deseret =
        "a 𐐰 b 𐐺 d 𐐼 e 𐐯 f 𐑁 g 𐑀 h 𐐸 i 𐐮 j 𐐾 k 𐐿 " +
        "l 𐑊 m 𐑋 n 𐑌 o 𐐱 p 𐐹 r 𐑉 s 𐑅 t 𐐻 u 𐐲 v 𐑂 " +
        "w 𐐶 y 𐐷 z 𐑆 c 𐐿 q 𐐿 x 𐐿𐑅 " +
        "sh 𐑇 ch 𐐽 th 𐑃 zh 𐑈 ng 𐑍 " +
        "ee 𐐨 ea 𐐨 oo 𐐭 ay 𐐩 ai 𐐩 oa 𐐬 aw 𐐫 ow 𐐵 ou 𐐵 " +
        "ph 𐑁 ck 𐐿 qu 𐐿𐐶";

    /// An alphabet made for English, spelled here from English spelling and not from sound.
    const string Shavian =
        "a \U00010468 b \U0001045A c \U00010452 d \U0001045B e \U00010467 f \U00010453 g \U0001045C h \U00010463 " +
        "i \U00010466 j \U00010461 k \U00010452 l \U00010464 m \U00010465 n \U0001046F o \U0001046A p \U00010450 " +
        "q \U00010452 r \U0001046E s \U00010455 t \U00010451 u \U00010473 v \U0001045D w \U00010462 " +
        "x \U00010452\U00010455 y \U00010458 z \U0001045F " +
        "sh \U00010456 ch \U00010457 th \U00010454 dh \U0001045E ng \U00010459 zh \U00010460 " +
        "ph \U00010453 ck \U00010452 wh \U00010462 qu \U00010452\U00010462 " +
        "oo \U00010475 ee \U00010470 ea \U00010470 ay \U00010471 ai \U00010471 ow \U0001046C ou \U0001046C " +
        "oy \U00010476 oi \U00010476 aw \U00010477 " +
        "ar \U00010478 or \U00010479 er \U0001047C air \U0001047A ear \U0001047D";

    /// One sign for each letter, each consonant with its built-in "a"; e and o borrow i and u.
    const string OldPersian =
        "a 𐎠 b 𐎲 c 𐎣 d 𐎭 e 𐎡 f 𐎳 g 𐎥 h 𐏃 i 𐎡 j 𐎩 " +
        "k 𐎣 l 𐎾 m 𐎶 n 𐎴 o 𐎢 p 𐎱 q 𐎣 r 𐎼 s 𐎿 t 𐎫 " +
        "u 𐎢 v 𐎺 w 𐎺 x 𐎣𐎿 y 𐎹 z 𐏀 " +
        "sh 𐏁 ch 𐎨 th 𐎰 kh 𐎧 " +
        "ph 𐎳 ck 𐎣 qu 𐎣𐎺 oo 𐎢 ee 𐎡";
}
