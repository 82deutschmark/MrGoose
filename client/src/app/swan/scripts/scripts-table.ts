/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The world's scripts as the Scripts screen lists them: name, sample letters, the direction they are read in, which
 *          alphabets of the engine's language list belong to them, and whether the app can respell into them. Ported word for
 *          word from the table in Scripts.swift; only "the Mac's spelling" became "Windows' own spelling".
 * SRP/DRY check: Pass - data only. Respelling is the backend's (Services/Swan/Respeller.cs), and engine/own-names.ts lists the
 *          same ids for chains; scripts.spec.ts checks that the two agree.
 */

export type Reading = 'rightToLeft' | 'topToBottom' | 'leftToRight';
export const READINGS: readonly { id: Reading; title: string }[] = [
  { id: 'rightToLeft', title: 'Right to left' }, { id: 'topToBottom', title: 'Top to bottom' }, { id: 'leftToRight', title: 'Left to right' },
];

export interface Script {
  /** The standard four-letter code, such as "Arab". */
  id: string;
  name: string;
  /** A few of its own letters, shown on its tile. */
  sample: string;
  reading: Reading;
  /** The alphabets in the language list that belong to it. Empty when nothing translates into it. */
  alphabets: readonly string[];
  respells: boolean;
  /** Anything worth knowing, such as columns that run left to right. Often empty. */
  note: string;
  /** Ancient, invented or used by very few people. The screen folds these away until asked. */
  rare: boolean;
}

const ROUGH = "Our own letter table, cruder than Windows' own spelling of the same script.";
const OWN = 'Our own rough letter table. No reader of the script has checked it.';
const MARKS = "English that still reads as English, with this language's marks on it. It is not the language.";
const COLUMNS = 'Traditional columns run from right to left. Often set in rows today.';
const SYLLABLES = 'Each sign is a whole syllable.';
const INVENTED = 'An alphabet invented for English.';

interface More { alphabet?: string; respells?: boolean; rare?: boolean; note?: string; }
const script = (id: string, name: string, sample: string, reading: Reading, { alphabet, respells = true, rare = false, note = '' }: More = {}): Script =>
  ({ id, name, sample, reading, alphabets: alphabet ? [alphabet] : [], respells, rare, note });

export const SCRIPTS: readonly Script[] = [
  script('Arab', 'Arabic', 'ابجد', 'rightToLeft', { alphabet: 'Arabic' }),
  script('Hebr', 'Hebrew', 'אבגד', 'rightToLeft', { alphabet: 'Hebrew' }),
  script('Arab2', 'Arabic, rough', 'ابجد', 'rightToLeft', { note: ROUGH }),
  script('Hebr2', 'Hebrew, rough', 'אבגד', 'rightToLeft', { note: ROUGH }),
  script('Syrc', 'Syriac', 'ܐܒܓܕ', 'rightToLeft', { rare: true }),
  script('Thaa', 'Thaana', 'ހށނރ', 'rightToLeft', { alphabet: 'Thaana', note: 'Used for Dhivehi, in the Maldives.' }),
  script('Nkoo', "N'Ko", 'ߊߓߕߖ', 'rightToLeft', { rare: true, note: 'Made in 1949 for the Manding languages of West Africa.' }),
  script('Adlm', 'Adlam', '𞤀𞤁𞤂𞤃', 'rightToLeft', { rare: true, note: 'Made in the 1980s for Fulani, by two brothers.' }),

  script('Mong', 'Mongolian', 'ᠠᠪᠭᠮ', 'topToBottom', { note: 'Columns run from left to right.' }),
  script('Hani', 'Chinese', '天地人', 'topToBottom', { alphabet: 'Chinese', respells: false, note: COLUMNS }),
  script('Jpan', 'Japanese', '日本語', 'topToBottom', { alphabet: 'Japanese', respells: false, note: COLUMNS }),
  script('Hira', 'Hiragana', 'あいうえ', 'topToBottom'),
  script('Kana', 'Katakana', 'アイウエ', 'topToBottom', { note: 'The letters Japanese uses for foreign words.' }),
  script('Bopo', 'Bopomofo', 'ㄅㄆㄇㄈ', 'topToBottom', { rare: true, note: 'Spells out how Chinese is said, mostly in Taiwan.' }),

  script('Latn', 'Latin', 'ABCD', 'leftToRight', { alphabet: 'Latin', respells: false }),
  script('Viet', 'Vietnamese marks', 'ầệợđ', 'leftToRight', { note: 'English that still reads as English, with Vietnamese marks on it. It is not Vietnamese.' }),
  script('LatnPl', 'Polish marks', 'ąęłż', 'leftToRight', { note: MARKS }),
  script('LatnTr', 'Turkish marks', 'çğış', 'leftToRight', { note: MARKS }),
  script('LatnCs', 'Czech marks', 'čěřů', 'leftToRight', { note: MARKS }),
  script('LatnMix', 'Mixed marks', 'åçéñ', 'leftToRight', { note: 'English that still reads as English, every letter marked from a different language.' }),
  script('Cyrl', 'Cyrillic', 'БГДЖ', 'leftToRight', { alphabet: 'Cyrillic' }),
  script('CyrlUk', 'Ukrainian', 'ЇЄҐІ', 'leftToRight', { note: ROUGH }),
  script('CyrlBe', 'Belarusian', 'ЎІЭЫ', 'leftToRight', { note: ROUGH }),
  script('Cyrl2', 'Cyrillic, rough', 'БГДЖ', 'leftToRight', { note: ROUGH }),
  script('Grek', 'Greek', 'ΓΔΘΛ', 'leftToRight', { alphabet: 'Greek' }),
  script('Grek2', 'Greek, rough', 'ΓΔΘΛ', 'leftToRight', { note: ROUGH }),
  script('Armn', 'Armenian', 'ԱԲԳԴ', 'leftToRight', { alphabet: 'Armenian' }),
  script('Armn2', 'Armenian, rough', 'ԱԲԳԴ', 'leftToRight', { note: ROUGH }),
  script('Geor', 'Georgian', 'აბგდ', 'leftToRight', { alphabet: 'Georgian' }),
  script('Geor2', 'Georgian, rough', 'აბგდ', 'leftToRight', { note: ROUGH }),
  script('Ethi', 'Ethiopic', 'ሀለሐመ', 'leftToRight', { alphabet: 'Ethiopic' }),
  script('Ethi2', 'Ethiopic, rough', 'ሀለሐመ', 'leftToRight', { note: ROUGH }),
  script('Tfng', 'Tifinagh', 'ⴰⴱⴳⴷ', 'leftToRight', { rare: true, note: 'Used for the Berber languages of North Africa.' }),
  script('Deva', 'Devanagari', 'अकखग', 'leftToRight', { alphabet: 'Devanagari' }),
  script('Deva2', 'Devanagari, rough', 'अकखग', 'leftToRight', { note: ROUGH }),
  script('Beng', 'Bengali', 'অকখগ', 'leftToRight', { alphabet: 'Bengali' }),
  script('Beng2', 'Bengali, rough', 'অকখগ', 'leftToRight', { note: ROUGH }),
  script('Guru', 'Gurmukhi', 'ਅਕਖਗ', 'leftToRight', { alphabet: 'Gurmukhi' }),
  script('Gujr', 'Gujarati', 'અકખગ', 'leftToRight', { alphabet: 'Gujarati' }),
  script('Orya', 'Odia', 'ଅକଖଗ', 'leftToRight', { alphabet: 'Odia' }),
  script('Taml', 'Tamil', 'அகஙச', 'leftToRight', { alphabet: 'Tamil' }),
  script('Telu', 'Telugu', 'అకఖగ', 'leftToRight', { alphabet: 'Telugu' }),
  script('Knda', 'Kannada', 'ಅಕಖಗ', 'leftToRight', { alphabet: 'Kannada' }),
  script('Mlym', 'Malayalam', 'അകഖഗ', 'leftToRight', { alphabet: 'Malayalam' }),
  script('Sinh', 'Sinhala', 'අකඛග', 'leftToRight', { alphabet: 'Sinhala', note: OWN }),
  script('Tibt', 'Tibetan', 'ཀཁགང', 'leftToRight', { alphabet: 'Tibetan' }),
  script('Mymr', 'Burmese', 'ကခဂဃ', 'leftToRight', { alphabet: 'Burmese', note: OWN }),
  script('Thai', 'Thai', 'กขคง', 'leftToRight', { alphabet: 'Thai' }),
  script('Laoo', 'Lao', 'ກຂຄງ', 'leftToRight', { alphabet: 'Lao', note: OWN }),
  script('Khmr', 'Khmer', 'កខគឃ', 'leftToRight', { alphabet: 'Khmer', note: OWN }),
  script('Hang', 'Korean', '가나다라', 'leftToRight', { alphabet: 'Korean' }),
  script('Hang2', 'Korean, rough', '가나다라', 'leftToRight', { note: ROUGH }),
  script('Cher', 'Cherokee', 'ᏣᎳᎩᎮᎶ', 'leftToRight', { rare: true, note: SYLLABLES }),
  script('Cans', 'Canadian syllabics', 'ᑲᓇᑕᔑᒧ', 'leftToRight', { rare: true, note: SYLLABLES }),
  script('Dsrt', 'Deseret', '𐐔𐐯𐑅𐐨𐑉', 'leftToRight', { rare: true, note: INVENTED }),
  script('Shaw', 'Shavian', '𐑖𐑱𐑝𐑾𐑯', 'leftToRight', { rare: true, note: INVENTED }),
  script('Linb', 'Linear B', '𐀀𐀐𐀨𐀫𐀺', 'leftToRight', { rare: true, note: SYLLABLES }),
  script('Xpeo', 'Old Persian', '𐎠𐎡𐎢𐎣𐏁', 'leftToRight', { rare: true }),
];

const BY_ID = new Map(SCRIPTS.map(one => [one.id, one]));
export const scriptById = (id: string): Script | undefined => BY_ID.get(id);
