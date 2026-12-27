/** Study words grouped by KJV verse id. Verse 0 carries a Psalm title. */
export type InterlinearWord = [text: string, reading: string, gloss: string, strong: string];
export type InterlinearPack = Record<number, InterlinearWord[]>;
