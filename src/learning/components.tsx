import { useEffect, useState } from "react";
import { asset, type Word } from "../types";
import { useLearningProgress } from "./progress";
import type { LearningMode } from "./types";
import { wordForms } from "./data";

export function LearnImage({ src, alt }: { src?: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (!src || failed)
    return (
      <div className="learning-image-fallback">
        {src ? "图片暂时无法加载" : "配图待生成"}
      </div>
    );
  return (
    <img
      className="learning-image"
      src={asset(src)}
      loading="lazy"
      alt={alt}
      onError={() => setFailed(true)}
    />
  );
}

export function Highlight({
  text,
  words,
  ids,
}: {
  text: string;
  words: Word[];
  ids?: string[];
}) {
  const targets = words.filter((w) => !ids || ids.includes(w.id));
  const terms = [...new Set(targets.map((w) => w.word))].sort(
    (a, b) => b.length - a.length,
  );
  if (!terms.length) return <>{text}</>;
  const pattern = terms
    .flatMap(wordForms)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const parts = text.split(new RegExp(`(\\b(?:${pattern})\\b)`, "gi"));
  return (
    <>
      {parts.map((part, index) =>
        index % 2 ? (
          <mark
            key={index}
            title={targets
              .filter((w) =>
                wordForms(w.word).some(
                  (form) => form.toLowerCase() === part.toLowerCase(),
                ),
              )
              .map((w) => w.word + " " + w.meaning)
              .join(" / ")}
          >
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function WordHeading({
  word,
  activeType,
  idPrefix = word.id,
}: {
  word: Word;
  activeType?: string;
  idPrefix?: string;
}) {
  const active = (type: string) => (activeType === type ? "reading" : "");
  return (
    <header className="learn-word-heading">
      <h2 id={`learning-${idPrefix}-word`} className={active("word")}>
        {word.word}
      </h2>
      <p>
        <span id={`learning-${idPrefix}-ipaUK`} className={active("ipaUK")}>
          UK {word.ipa.uk}
        </span>{" "}
        ·{" "}
        <span id={`learning-${idPrefix}-ipaUS`} className={active("ipaUS")}>
          US {word.ipa.us}
        </span>
      </p>
      <p>
        <span id={`learning-${idPrefix}-meaning`} className={active("meaning")}>
          {word.meaning}
        </span>{" "}
        <span
          id={`learning-${idPrefix}-partOfSpeech`}
          className={active("partOfSpeech")}
        >
          {word.partOfSpeech}
        </span>
      </p>
    </header>
  );
}

export function WordActions({
  word,
  mode,
}: {
  word: Word;
  mode: LearningMode;
}) {
  const { data, grade, favorite } = useLearningProgress();
  const record = data.words[word.id];
  return (
    <div className="learn-actions">
      <button
        aria-pressed={record?.favorite ?? false}
        onClick={() => favorite(word.id)}
      >
        {record?.favorite ? "★ 已收藏" : "☆ 收藏"}
      </button>
      <button onClick={() => grade(word.id, mode, 1)}>我已掌握</button>
      <button onClick={() => grade(word.id, mode, 0.4)}>还需复习</button>
      {record?.mastery[mode] !== undefined && (
        <small>
          本模式记录 {Math.round((record.mastery[mode] ?? 0) * 100)}% · 下次复习{" "}
          {new Date(record.due).toLocaleDateString()}
        </small>
      )}
    </div>
  );
}
