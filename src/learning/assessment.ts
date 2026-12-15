export interface AssessmentResult {
  similarity: number;
  completeness: number;
  matched: number;
  expected: number;
}
export interface PronunciationAssessmentProvider {
  readonly name: string;
  readonly kind: "transcript-match" | "professional";
  assess(
    reference: string,
    transcript: string,
    recording?: Blob,
  ): Promise<AssessmentResult>;
}
export function tokens(text: string) {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[’]/g, "'")
      .match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []
  );
}
export function compareTranscript(
  reference: string,
  transcript: string,
): AssessmentResult {
  const a = tokens(reference),
    b = tokens(transcript);
  if (!a.length || !b.length)
    return { similarity: 0, completeness: 0, matched: 0, expected: a.length };
  const distance = Array.from({ length: a.length + 1 }, () =>
    Array<number>(b.length + 1).fill(0),
  );
  const matches = Array.from({ length: a.length + 1 }, () =>
    Array<number>(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i++) distance[i][0] = i;
  for (let j = 0; j <= b.length; j++) distance[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      distance[i][j] = Math.min(
        distance[i - 1][j] + 1,
        distance[i][j - 1] + 1,
        distance[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      matches[i][j] =
        a[i - 1] === b[j - 1]
          ? matches[i - 1][j - 1] + 1
          : Math.max(matches[i - 1][j], matches[i][j - 1]);
    }
  const matched = matches[a.length][b.length];
  return {
    similarity: Math.max(
      0,
      1 - distance[a.length][b.length] / Math.max(a.length, b.length, 1),
    ),
    completeness: a.length ? matched / a.length : 0,
    matched,
    expected: a.length,
  };
}
export class TranscriptAssessmentProvider implements PronunciationAssessmentProvider {
  readonly name = "浏览器转写近似匹配";
  readonly kind = "transcript-match" as const;
  async assess(reference: string, transcript: string) {
    return compareTranscript(reference, transcript);
  }
}
