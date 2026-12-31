export interface LocalCraftMetrics {
  wordCount: number;
  sentenceCount: number;
  avgWordsPerSentence: number;
  longestSentenceWords: number;
  complexityLabel: "Crisp" | "Balanced" | "Dense" | "Empty";
  fillerWords: string[];
  repeatedWords: string[];
}

const FILLER_WORDS = new Set([
  "very",
  "really",
  "just",
  "actually",
  "basically",
  "literally",
  "suddenly",
  "simply",
  "quite",
  "somewhat",
]);

const STOP_WORDS = new Set([
  "the", "and", "that", "this", "with", "from", "they", "have", "were", "been",
  "their", "there", "what", "when", "where", "which", "will", "would", "could",
  "should", "about", "into", "your", "than", "then", "them", "some", "only",
]);

export function analyzeLocalCraft(text: string): LocalCraftMetrics {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      wordCount: 0,
      sentenceCount: 0,
      avgWordsPerSentence: 0,
      longestSentenceWords: 0,
      complexityLabel: "Empty",
      fillerWords: [],
      repeatedWords: [],
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const sentences = trimmed
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const sentenceLengths = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const longestSentenceWords = sentenceLengths.length > 0 ? Math.max(...sentenceLengths) : words.length;
  const sentenceCount = Math.max(1, sentences.length);
  const avgWordsPerSentence = Number((words.length / sentenceCount).toFixed(1));

  const complexityLabel: LocalCraftMetrics["complexityLabel"] =
    avgWordsPerSentence <= 12 ? "Crisp" : avgWordsPerSentence <= 22 ? "Balanced" : "Dense";

  const freq = new Map<string, number>();
  const fillersFound = new Set<string>();
  for (const raw of words) {
    const clean = raw.toLowerCase().replace(/[^a-z']/g, "");
    if (!clean) continue;
    if (FILLER_WORDS.has(clean)) {
      fillersFound.add(clean);
    }
    if (clean.length >= 4 && !STOP_WORDS.has(clean)) {
      freq.set(clean, (freq.get(clean) ?? 0) + 1);
    }
  }

  const repeatedWords = Array.from(freq.entries())
    .filter(([, count]) => count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => `${word} (${count}×)`);

  return {
    wordCount: words.length,
    sentenceCount,
    avgWordsPerSentence,
    longestSentenceWords,
    complexityLabel,
    fillerWords: Array.from(fillersFound),
    repeatedWords,
  };
}
