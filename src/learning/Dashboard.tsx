import { Link } from "react-router-dom";
import type { List } from "../types";
import { modes, type LearningData } from "./types";
import { useLearningProgress } from "./progress";
import { coverage } from "./data";
import { exportBackup, importBackup } from "./backup";
import { useState } from "react";

export function Dashboard({ list, data }: { list: List; data: LearningData }) {
  const progress = useLearningProgress((state) => state.data);
  const rows = coverage(list.items, data);
  const now = Date.now();
  const due = list.items.filter(
    (word) =>
      progress.words[word.id]?.due && progress.words[word.id].due <= now,
  ).length;
  const available: Record<string, string> = {
    listening: `${list.items.length} / ${list.items.length} 词条`,
    speaking: `${list.items.length} / ${list.items.length} 词条`,
    roots: `${data.roots.filter((row) => row.reviewed).length} / ${list.items.length} 词源已校审`,
    dialogue: `${rows.filter((row) => row.dialogues).length} / ${list.items.length} 词条覆盖`,
    scenarios: `${data.scenarios.length} 场景 · ${rows.filter((row) => row.scenes.length).length} / ${list.items.length} 词条`,
    toeic: `${data.toeic.length} 题 · ${rows.filter((row) => row.tested).length} / ${list.items.length} 实际考查`,
  };
  return (
    <>
      <div className="dashboard-intro">
        <div>
          <p className="eyebrow">SIX WAYS TO REMEMBER</p>
          <h1>每个单词，多一种记住的方式。</h1>
          <p>
            {list.title} · {list.items.length} 条词汇 · 今天待复习 {due} 条
          </p>
        </div>
        <Link className="report-link" to={`/learn/${list.id}/report`}>
          查看学习与覆盖报告 ↗
        </Link>
      </div>
      <div className="learning-mode-grid">
        {modes.map((mode) => {
          const learned = list.items.filter(
            (word) => (progress.words[word.id]?.mastery[mode.id] ?? 0) >= 0.8,
          ).length;
          return (
            <Link
              className={`learning-mode-card entry-${mode.id}`}
              key={mode.id}
              to={`/learn/${list.id}/${mode.id}`}
            >
              <span className="mode-icon" aria-hidden>
                {mode.icon}
              </span>
              <h2>{mode.zh}</h2>
              <p>{mode.title}</p>
              <small>{available[mode.id]}</small>
              <meter min="0" max={list.items.length} value={learned} />
              <span>
                已记录掌握 {learned} / {list.items.length} <b>开始学习 →</b>
              </span>
            </Link>
          );
        })}
      </div>
      {data.notes.length > 0 && (
        <details className="content-notes">
          <summary>学习内容校审说明</summary>
          {data.notes.map((note, n) => (
            <p key={n}>{note}</p>
          ))}
        </details>
      )}
    </>
  );
}
export function LearningReport({
  list,
  lists,
  data,
}: {
  list: List;
  lists: List[];
  data: LearningData;
}) {
  const {
    data: progress,
    settings,
    restore,
    configure,
    theme,
    setTheme,
  } = useLearningProgress();
  const [message, setMessage] = useState("");
  const rows = coverage(list.items, data);
  const all = lists.flatMap((row) => row.items);
  const due = list.items.filter(
    (word) =>
      progress.words[word.id]?.due && progress.words[word.id].due <= Date.now(),
  );
  const exams = progress.exams.filter((row) => row.listId === list.id);
  return (
    <>
      <h1>学习报告 · {list.title}</h1>
      <p>
        掌握度来自你的自评、跟读转写匹配和习题结果。复习间隔依结果调整为
        1、3、7、14、30、60 天；答错后回到 1 天。
      </p>
      <div className="report-summary">
        <div>
          <strong>{due.length}</strong>
          <span>到期复习</span>
        </div>
        <div>
          <strong>
            {
              list.items.filter((word) => progress.words[word.id]?.favorite)
                .length
            }
          </strong>
          <span>收藏词条</span>
        </div>
        <div>
          <strong>
            {
              progress.practice.filter((row) =>
                list.items.some((word) => word.id === row.wordId),
              ).length
            }
          </strong>
          <span>跟读记录</span>
        </div>
        <div>
          <strong>{exams.length}</strong>
          <span>考试记录</span>
        </div>
      </div>
      <div className="learn-actions">
        <button
          onClick={() =>
            void exportBackup(progress, settings, theme)
              .then(() => setMessage("学习记录、设置及最近可用录音已导出。"))
              .catch((error) => setMessage(String(error)))
          }
        >
          导出学习备份 ZIP
        </button>
        <label className="file-button">
          导入并合并备份
          <input
            type="file"
            accept=".json,.zip"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void importBackup(
                file,
                new Set(all.map((word) => word.id)),
                progress,
              )
                .then((value) => {
                  restore(value.data);
                  if (value.settings) configure(value.settings);
                  if (value.theme) setTheme(value.theme);
                  setMessage(
                    "导入完成，单词记录按更新时间合并，练习和考试去重保留。",
                  );
                })
                .catch((error) => setMessage(String(error)));
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {message && <p role="status">{message}</p>}
      {due.length > 0 && (
        <section className="learning-card">
          <h2>到期复习词汇</h2>
          <p>
            {due
              .map((word) => word.word + "（" + word.meaning + "）")
              .join("、")}
          </p>
          <Link to={`/learn/${list.id}/speaking`}>进入跟读复习 →</Link>
        </section>
      )}
      <div className="report-table">
        <table>
          <caption>单词六维进度与内容覆盖</caption>
          <thead>
            <tr>
              <th>词条 / 词义</th>
              {modes.map((mode) => (
                <th key={mode.id}>{mode.zh}</th>
              ))}
              <th>内容覆盖</th>
              <th>复习日期</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const record = progress.words[row.word.id];
              return (
                <tr key={row.word.id}>
                  <td>
                    {row.word.word}
                    <small>
                      {row.word.meaning} {row.word.partOfSpeech}
                    </small>
                  </td>
                  {modes.map((mode) => (
                    <td key={mode.id}>
                      {record?.mastery[mode.id] === undefined
                        ? "未练习"
                        : Math.round((record.mastery[mode.id] ?? 0) * 100) +
                          "%"}
                    </td>
                  ))}
                  <td>
                    词源 {row.root ? "已校审" : "待补充"}
                    <br />
                    对话 {row.dialogues} 句<br />
                    {row.scenes
                      .map((scene) => scene.title + " ×" + scene.count)
                      .join("、") || "场景待补充"}
                    <br />
                    实际考查 {row.tested} 题
                  </td>
                  <td>
                    {record?.due
                      ? new Date(record.due).toLocaleDateString()
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section className="learning-card">
        <h2>考试历史</h2>
        {exams.length ? (
          exams
            .slice(-10)
            .reverse()
            .map((exam) => (
              <p key={exam.id}>
                {new Date(exam.at).toLocaleString()} · {exam.correct}/
                {exam.total} · {Math.round(exam.duration / 1000)} 秒 · 错误词条{" "}
                {exam.wrongWordIds.length}
              </p>
            ))
        ) : (
          <p>尚无考试记录。</p>
        )}
      </section>
    </>
  );
}
