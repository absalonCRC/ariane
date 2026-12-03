import { countCharacters } from './countCharacters';
export interface CountJob {
  id: string;
  version: number;
  text: string;
}
export interface CountResult {
  id: string;
  version: number;
  words: number;
  characters: number;
}
export function countWords(text: string) {
  let words = 0;
  const pattern = /\S+/gu;
  while (pattern.test(text)) words++;
  return words;
}

export function measureText(job: CountJob): CountResult {
  return {
    id: job.id,
    version: job.version,
    words: countWords(job.text),
    characters: countCharacters(job.text),
  };
}
