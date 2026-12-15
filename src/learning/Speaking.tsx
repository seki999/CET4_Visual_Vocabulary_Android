import { useEffect, useMemo, useState } from "react";
import type { List } from "../types";
import { useLearningProgress } from "./progress";
import { audioItem } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { LearnImage, WordHeading, WordActions } from "./components";
import { Practice } from "./Practice";

export function Speaking({ list, lists = [] }: { list: List; lists?: List[] }) {
  const { settings, data, position } = useLearningProgress();
  const [index, setIndex] = useState(() =>
    Math.min(
      data.positions[list.id + ":speaking-word"] ?? 0,
      Math.max(0, list.items.length - 1),
    ),
  );
  const [level, setLevel] = useState<"word" | "collocation" | "example">(
    "word",
  );
  const word = list.items[index] ?? list.items[0];
  const reference =
    level === "word"
      ? word.word
      : level === "collocation"
        ? word.collocation.en
        : word.example.en;

  // Full list queue so continuous playback advances across all words in Speaking mode.
  const queue = useMemo(
    () =>
      list.items.map((w, i) => {
        const text =
          level === "word"
            ? w.word
            : level === "collocation"
              ? w.collocation.en
              : w.example.en;
        return {
          ...audioItem(
            `${w.id}-model`,
            text,
            settings.accent,
            level,
            settings,
            w.id,
          ),
          listId: list.id,
          wordIndex: i,
          title: w.word,
          subtitle: `朗读记忆 · ${list.title}`,
          pauseAfterMs: settings.wordGap,
        };
      }),
    [list, level, settings],
  );

  const control = useLearningPlayer(
    queue,
    list.id + ":speaking",
    `朗读记忆 · ${list.title}`,
  );

  // Sync displayed word when continuous native playback moves to the next word.
  useEffect(() => {
    if (!control.active?.wordId) return;
    const found = list.items.findIndex((w) => w.id === control.active?.wordId);
    if (found >= 0 && found !== index) {
      setIndex(found);
      position(list.id + ":speaking-word", found);
    }
  }, [control.active?.wordId, list.items, list.id, index, position]);

  const select = (n: number) => {
    control.stop();
    const next = Math.max(0, Math.min(list.items.length - 1, n));
    setIndex(next);
    position(list.id + ":speaking-word", next);
  };

  return (
    <>
      <div className="learn-grid two">
        <label>
          练习词条
          <select value={index} onChange={(e) => select(+e.target.value)}>
            {list.items.map((w, n) => (
              <option key={w.id} value={n}>
                {n + 1}. {w.word} · {w.meaning}
              </option>
            ))}
          </select>
        </label>
        <label>
          训练等级
          <select
            value={level}
            onChange={(e) => {
              control.stop();
              setLevel(e.target.value as typeof level);
            }}
          >
            <option value="word">单词跟读</option>
            <option value="collocation">固定搭配跟读</option>
            <option value="example">完整句子跟读</option>
          </select>
        </label>
      </div>
      <section className="learning-card">
        {!settings.hiddenText && (
          <div className="learn-grid two">
            <div>
              <WordHeading word={word} />
              <p
                id={`learning-${word.id}-model`}
                className={`practice-reference ${control.state === "playing" && control.active?.wordId === word.id ? "reading" : ""}`}
              >
                {reference}
              </p>
              <p>
                {level === "example"
                  ? word.example.zh
                  : level === "collocation"
                    ? word.collocation.zh
                    : word.meaning}
              </p>
            </div>
            <LearnImage src={word.images[0]?.src} alt={word.word} />
          </div>
        )}
        <div className="learn-actions">
          <button disabled={index === 0} onClick={() => select(index - 1)}>
            上一单词
          </button>
          <span>
            {index + 1} / {list.items.length}
          </span>
          <button
            disabled={index === list.items.length - 1}
            onClick={() => select(index + 1)}
          >
            下一单词
          </button>
        </div>
        <Practice
          wordId={word.id}
          reference={reference}
          level={level}
          accent={settings.accent}
          onModel={() => control.play(index)}
          onResult={() => select((index + 1) % list.items.length)}
        />
        <WordActions word={word} mode="speaking" />
      </section>
      <PlayerPanel control={control} lists={lists} types={[level]} />
    </>
  );
}
