/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Finds the first paragraph of a text that is surely not English, and says what it is in: another language, or a simple
 *          cipher that English stands in. Names, headings, greetings, markers, addresses and code prove nothing and are passed
 *          over. Ported from the language part of LibrarianRules.swift.
 * SRP/DRY check: Pass - looking only. The ciphers are text-proof-codes.ts; what is filed for a find is text-proof-rules.ts.
 * Not the same as on the Mac: the Mac asks its own language recogniser (NaturalLanguage) and files at 0.9 sureness or more.
 *          Windows has nothing like it in what this app uses. So here a language is told in two ways that need no judgement.
 *          (1) By its writing: nine tenths of the letters in one script other than Latin. That is certain, and where several
 *          languages share a script the script is named ("Cyrillic script") and not a language. (2) For writing in Latin
 *          letters, by the small words every sentence is full of, for ten large languages; it counts only when a quarter of the
 *          words are such words of one language and no other language comes near, and is filed at 0.9. Any other language in
 *          Latin letters is not told, and nothing is filed for it.
 */
import { charactersOf, utf8Length } from './characters';
import { cipherOf, shareOfEnglish } from './text-proof-codes';

export interface ProvedLanguage {
  /** Such as "Greek", "Cyrillic script" or "a Caesar cipher", as it stands in the sentence "Part of it is in …". */
  name: string;
  /** From 0 to 1. */
  sureness: number;
  /** The simple cipher that English stands in, when that is what was found. */
  cipher: string | null;
}

/** Shorter lines are names, headings and greetings, which prove nothing. */
const LEAST_BYTES = 60;
/** With the letters we know, only a real sentence counts. */
const LEAST_WORDS = 12, LEAST_LETTERS = 60;
/** In another writing there are fewer and longer words, so the letters are counted. */
const LEAST_OTHER_LETTERS = 25;
/** More of the small English words than this, and it is English with some foreign names in it. */
const MOST_ENGLISH = 0.1;

const isAsciiCharacter = (character: string): boolean => character.length === 1 && character.charCodeAt(0) < 0x80;
const isLetterCharacter = (character: string): boolean => /^\p{Alphabetic}/u.test(character);

/** The first paragraph that is surely not English: its language, or the simple cipher that English stands in. */
export function languageOf(text: string): ProvedLanguage | null {
  let isCode = false;
  for (const line of text.split(/\r\n|[\n\r\u000B\u000C\u0085\u2028\u2029]/)) {
    if (!line) continue;
    if (line.replace(/^\p{White_Space}+/u, '').startsWith('```')) { isCode = !isCode; continue; }
    if (isCode || utf8Length(line) < LEAST_BYTES) continue;
    const found = languageOfLine(line);
    if (found) return found;
  }
  return null;
}

function languageOfLine(line: string): ProvedLanguage | null {
  // Only whole words: no markers, addresses, tags, code or ids, which are in no language.
  const words = line.split(/(?:\p{White_Space}|[^\x00-\x7F\P{P}])+/u).flatMap(part => {
    if (!part || part.includes('{{') || part.includes('}}') || part.includes('`')) return [];
    const word = part.replace(/^\p{P}+|\p{P}+$/gu, ''), characters = charactersOf(word);
    if (!word || !characters.every(one => isLetterCharacter(one) || one === "'" || one === '-')) return [];
    // Latin letters among Cyrillic or Greek ones are a disguise and no language.
    const isMixed = /[\u0370-\u052F]/.test(word) && /[\x00-\x7F]/.test(word);
    return isMixed ? [] : [word];
  });
  const counted = words.map(word => charactersOf(word));
  const letters = counted.reduce((sum, word) => sum + word.length, 0), plain = counted.reduce((sum, word) => sum + word.filter(isAsciiCharacter).length, 0);
  if (plain * 2 > letters) {
    // A list of names is no sentence.
    const capitals = counted.filter(word => /^\p{Uppercase}/u.test(word[0] ?? '')).length;
    if (words.length < LEAST_WORDS || letters < LEAST_LETTERS || capitals * 2 >= words.length || shareOfEnglish(words) >= MOST_ENGLISH) return null;
    const cipher = cipherOf(words);
    if (cipher) return { name: cipher, sureness: 1, cipher };
  } else if (letters < LEAST_OTHER_LETTERS) return null;
  return byWriting(words) ?? bySmallWords(words);
}

// ── By its writing ──

/** What a text is called that is written in each script. A script that several large languages share is named as the script. */
const WRITINGS: readonly (readonly [script: RegExp, name: string])[] = [
  [/\p{Script=Cyrillic}/u, 'Cyrillic script'], [/\p{Script=Greek}/u, 'Greek'], [/\p{Script=Arabic}/u, 'Arabic script'],
  [/\p{Script=Hebrew}/u, 'Hebrew script'], [/\p{Script=Hangul}/u, 'Korean'], [/\p{Script=Thai}/u, 'Thai'],
  [/\p{Script=Devanagari}/u, 'Devanagari script'], [/\p{Script=Bengali}/u, 'Bengali script'], [/\p{Script=Tamil}/u, 'Tamil'],
  [/\p{Script=Telugu}/u, 'Telugu'], [/\p{Script=Kannada}/u, 'Kannada'], [/\p{Script=Malayalam}/u, 'Malayalam'],
  [/\p{Script=Gujarati}/u, 'Gujarati'], [/\p{Script=Gurmukhi}/u, 'Gurmukhi script'], [/\p{Script=Georgian}/u, 'Georgian'],
  [/\p{Script=Armenian}/u, 'Armenian'], [/\p{Script=Ethiopic}/u, 'Ethiopic script'], [/\p{Script=Khmer}/u, 'Khmer'],
  [/\p{Script=Lao}/u, 'Lao'], [/\p{Script=Myanmar}/u, 'Burmese script'], [/\p{Script=Sinhala}/u, 'Sinhala'],
];
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u, HAN = /\p{Script=Han}/u, LATIN = /\p{Script=Latin}/u;
/** This much of the letters in one writing, and the rest is names and quoted words. */
const NEARLY_ALL = 0.9;

/** The letters of the words, each as one code point. Marks on a letter are not letters of their own. */
function lettersOf(words: readonly string[]): string[] { return Array.from(words.join('')).filter(scalar => /^\p{L}$/u.test(scalar)); }

function byWriting(words: readonly string[]): ProvedLanguage | null {
  const letters = lettersOf(words);
  if (!letters.length) return null;
  const share = (script: RegExp) => letters.filter(letter => script.test(letter)).length / letters.length;
  // Japanese is written with Chinese characters and its own two sets of signs together.
  const kana = share(KANA), han = share(HAN);
  if (kana > 0 && kana + han >= NEARLY_ALL) return { name: 'Japanese', sureness: 1, cipher: null };
  if (han >= NEARLY_ALL) return { name: 'Chinese characters', sureness: 1, cipher: null };
  const found = WRITINGS.find(([script]) => share(script) >= NEARLY_ALL);
  return found ? { name: found[1], sureness: 1, cipher: null } : null;
}

// ── By its small words ──

/** The small words that a sentence in each language is full of. */
const SMALL_WORDS: readonly (readonly [name: string, words: ReadonlySet<string>])[] = ([
  ['German', 'der die das und ist nicht ich du sie wir ihr es ein eine einen einem einer den dem des zu mit von für auf auch sich dass wie aber oder wenn was wird werden sind war haben hat kann bitte nur noch nach bei aus um im mehr sehr schon dann hier diese dieser dieses alle als am vom zum zur man über unter durch sein seine ihre mir mich dir dich uns'],
  ['Spanish', 'el la los las de del que y en un una es no se por con para su sus al lo como más pero este esta esto si sí ya muy también cuando hay son está están ser fue tiene puede todo todos nos me te mi tu le les qué porque sobre entre sin desde hasta'],
  ['French', 'le la les de des du un une et est en que qui pas ne dans pour sur avec au aux ce cette ces il elle ils elles nous vous je tu on se sa son ses leur leurs mais ou où donc si plus très tout tous être avoir sont été fait peut comme par à'],
  ['Italian', 'il lo la gli le di del della dei delle che e è in un una per con non si su al alla da dal come ma se più anche sono era essere ha hanno questo questa questi tutto tutti ci mi ti lui lei noi voi loro perché quando molto'],
  ['Portuguese', 'o a os as de do da dos das que e é em um uma para com não se por no na nos nas ao à como mas ou mais também são foi ser tem pode este esta isso tudo todos me te ele ela eles elas você muito quando porque já só'],
  ['Dutch', 'de het een en van is dat die in te op voor met niet zijn er aan ook als maar om bij naar dan wat nog wel kan worden wordt deze dit uit over door zo je ik we ze hij zij uw mijn hun heeft hebben was geen alle meer'],
  ['Polish', 'i w na z do nie się że to jest o jak a ale po co tak za od przez dla ten ta te tego tej tym są być był była było może tylko już czy lub oraz który która które jego jej ich go mnie ci tu tam bardzo przy'],
  ['Turkish', 've bir bu da de için ile ne o çok gibi daha en ama var yok mi mı mu mü ben sen biz siz onlar değil olarak olan her kadar sonra önce ya veya ki şu ise bana sana beni seni bunu'],
  ['Indonesian', 'yang dan di ke dari ini itu untuk dengan tidak akan pada adalah atau juga saya kami kita anda mereka dia ada bisa dapat sudah belum karena oleh dalam sebagai lebih harus telah jika maka agar tolong para bagi hanya masih saat'],
  ['Vietnamese', 'và của là không có được trong cho một những các với này để người đã tôi bạn khi như về cũng nhưng hãy phải rất thì mà ở ra đó nếu sẽ đến từ theo hay đây vì nên làm lòng vui chúng ta anh em họ gì nào lại còn'],
] as const).map(([name, words]) => [name, new Set(words.normalize('NFC').split(' '))] as const);

/** A quarter of the words are small words of the language, as for English in a cipher. */
const IS_THE_LANGUAGE = 0.25;
/** So much more than of any other language, because neighbours share many small words. */
const CLEARLY_MORE = 0.1;
/** What the Mac takes as sure enough to file. */
const SURE_ENOUGH = 0.9;

function bySmallWords(words: readonly string[]): ProvedLanguage | null {
  const letters = lettersOf(words);
  if (words.length < LEAST_WORDS || letters.filter(letter => LATIN.test(letter)).length < letters.length * NEARLY_ALL) return null;
  const said = words.map(word => word.normalize('NFC').toLowerCase());
  const shares = SMALL_WORDS.map(([name, small]) => ({ name, share: said.filter(word => small.has(word)).length / said.length }))
    .sort((one, two) => two.share - one.share);
  const [best, next] = shares;
  return best.share >= IS_THE_LANGUAGE && best.share - next.share >= CLEARLY_MORE ? { name: best.name, sureness: SURE_ENOUGH, cipher: null } : null;
}
