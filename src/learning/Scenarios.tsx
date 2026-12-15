import { useEffect, useMemo, useState } from "react";
import type { List } from "../types";
import type { LearningData } from "./types";
import { useLearningProgress } from "./progress";
import { audioItem, bilingualQueue, coverage } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { Highlight, LearnImage } from "./components";

export function ScenarioLearning({
  list,
  lists = [],
  data,
}: {
  list: List;
  lists?: List[];
  data: LearningData;
}) {
  const { settings, grade, position } = useLearningProgress();
  const [selected, setSelected] = useState(() =>
    Math.min(
      useLearningProgress.getState().data.positions[
        list.id + ":scenario-select"
      ] ?? 0,
      Math.max(0, data.scenarios.length - 1),
    ),
  );
  const [all, setAll] = useState(true);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const scene = data.scenarios[selected];
  const queue = useMemo(
    () =>
      (all ? data.scenarios : scene ? [scene] : []).flatMap((row) => [
        ...bilingualQueue(row.lines, settings, "story"),
        ...row.notes.map((note, index) =>
          audioItem(
            `${row.id}-note-${index}`,
            note.text,
            "zh-CN",
            "notes",
            settings,
            note.wordId,
          ),
        ),
      ]),
    [data, scene, all, settings],
  );
  const control = useLearningPlayer(queue, list.id + ":scenarios");
  useEffect(() => {
    if (!all || !control.active) return;
    const next = data.scenarios.findIndex(
      (row) =>
        row.lines.some((line) =>
          control.active!.id.startsWith(line.id + "-"),
        ) || control.active!.id.startsWith(row.id + "-note"),
    );
    if (next >= 0) {
      setSelected(next);
      position(list.id + ":scenario-select", next);
    }
  }, [control.active, all, data, list.id, position]);
  const rows = useMemo(() => coverage(list.items, data), [list, data]);
  if (!scene)
    return (
      <p className="missing-content">
        此 List 的场景内容尚未校审。原始词汇和图片可在声音记忆页面使用。
      </p>
    );
  return (
    <>
      <nav className="scenario-tabs" aria-label="场景选择">
        {data.scenarios.map((row, index) => (
          <button
            key={row.id}
            aria-pressed={selected === index}
            onClick={() => {
              control.stop();
              setSelected(index);
              position(list.id + ":scenario-select", index);
            }}
          >
            {index + 1}. {row.title}
          </button>
        ))}
      </nav>
      <label className="inline-check">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => setAll(e.target.checked)}
        />
        全部场景连续朗读
      </label>
      <section
        className="learning-study learning-card"
        hidden={settings.hiddenText}
      >
        <small>{scene.kind}</small>
        <h2>{scene.title}</h2>
        <LearnImage src={scene.image} alt={scene.title} />
        {scene.lines.map((line) => (
          <div
            className={
              control.active?.id.startsWith(line.id + "-") ? "reading" : ""
            }
            key={line.id}
          >
            <p id={`learning-${line.id}-en`}>
              <Highlight text={line.en} words={list.items} ids={line.wordIds} />
            </p>
            <p id={`learning-${line.id}-zh`}>{line.zh}</p>
          </div>
        ))}
        <details>
          <summary>重点词汇讲解</summary>
          {scene.notes.map((note) => (
            <p key={note.wordId}>
              {list.items.find((word) => word.id === note.wordId)?.word} ·{" "}
              {note.text}
            </p>
          ))}
        </details>
        <fieldset>
          <legend>理解测试</legend>
          {scene.questions.map((question, index) => {
            const key = scene.id + "-" + index;
            return (
              <div key={key}>
                <p>{question.prompt}</p>
                {question.options.map((option, n) => (
                  <label className="quiz-option" key={n}>
                    <input
                      type="radio"
                      name={key}
                      checked={answers[key] === n}
                      onChange={() => {
                        setAnswers({ ...answers, [key]: n });
                        setSubmitted({ ...submitted, [key]: false });
                      }}
                    />
                    {String.fromCharCode(65 + n)}. {option}
                  </label>
                ))}
                <button
                  disabled={answers[key] === undefined}
                  onClick={() => {
                    setSubmitted({ ...submitted, [key]: true });
                    const score = answers[key] === question.answer ? 1 : 0;
                    for (const id of new Set(
                      scene.lines.flatMap((line) => line.wordIds),
                    ))
                      grade(id, "scenarios", score);
                  }}
                >
                  检查本题
                </button>
                {submitted[key] && (
                  <p role="status">
                    {answers[key] === question.answer
                      ? "回答正确。"
                      : "还需复习。"}
                    {question.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
      </section>
      <details className="coverage-panel">
        <summary>
          场景覆盖率 · {rows.filter((row) => row.scenes.length).length} /{" "}
          {list.items.length} 个词条
        </summary>
        <table>
          <thead>
            <tr>
              <th>词条 / 词义</th>
              <th>出现的场景及次数</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.word.id}>
                <td>
                  {row.word.word} · {row.word.meaning}
                </td>
                <td>
                  {row.scenes
                    .map((s) => s.title + " × " + s.count)
                    .join(" / ") || "未覆盖，待补充"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <PlayerPanel
        control={control}
        lists={lists}
        types={["story", "storyZh", "notes"]}
      />
    </>
  );
}
