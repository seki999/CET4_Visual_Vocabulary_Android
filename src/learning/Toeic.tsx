import { useEffect, useMemo, useRef, useState } from "react";
import type { List } from "../types";
import type {
  AudioItem,
  LearningData,
  PlaybackSettings,
  Question,
} from "./types";
import { useLearningProgress, type ExamRecord } from "./progress";
import { audioItem } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { Highlight, LearnImage } from "./components";

export function scoreExam(
  questions: Question[],
  answers: Record<string, number>,
) {
  const wrong = questions.filter((q) => answers[q.id] !== q.answer);
  return {
    correct: questions.length - wrong.length,
    total: questions.length,
    wrongQuestionIds: wrong.map((q) => q.id),
    wrongWordIds: [...new Set(wrong.flatMap((q) => q.testedWordIds))],
  };
}
function questionQueue(q: Question, settings: PlaybackSettings): AudioItem[] {
  return [
    audioItem(
      q.id + "-question",
      q.prompt,
      settings.accent,
      "question",
      settings,
      q.wordIds[0],
    ),
    ...q.transcript.map((line, n) =>
      audioItem(
        q.id + "-transcript-" + n,
        line.en,
        settings.accent,
        "transcript",
        settings,
        line.wordIds[0],
        line.speaker,
      ),
    ),
    audioItem(
      q.id + "-passage",
      q.passage,
      settings.accent,
      "passage",
      settings,
      q.wordIds[0],
    ),
    ...q.options.map((option, n) =>
      audioItem(
        q.id + "-option-" + n,
        String.fromCharCode(65 + n) + ". " + option,
        settings.accent,
        "option",
        settings,
        q.wordIds[0],
      ),
    ),
    audioItem(
      q.id + "-answer",
      String.fromCharCode(65 + q.answer) + ". " + q.options[q.answer],
      settings.accent,
      "answer",
      settings,
      q.wordIds[0],
    ),
    audioItem(
      q.id + "-translation",
      q.translation,
      "zh-CN",
      "translation",
      settings,
      q.wordIds[0],
    ),
    audioItem(
      q.id + "-explanation",
      q.explanation,
      "zh-CN",
      "explanation",
      settings,
      q.wordIds[0],
    ),
  ].filter((item) => item.displayText.trim());
}
interface ActiveExam {
  questionIds: string[];
  answers: Record<string, number>;
  started: number;
  deadline: number;
  index: number;
  heard: string[];
}
function restoreExam(
  key: string,
  questions: Question[],
): ActiveExam | undefined {
  try {
    const value = JSON.parse(
      localStorage.getItem(key) ?? "null",
    ) as ActiveExam | null;
    if (
      !value ||
      !Number.isFinite(value.started) ||
      !Number.isFinite(value.deadline) ||
      value.deadline <= value.started ||
      !Array.isArray(value.questionIds) ||
      !value.questionIds.length ||
      !value.questionIds.every((id) => questions.some((q) => q.id === id)) ||
      !Array.isArray(value.heard) ||
      !Number.isInteger(value.index) ||
      value.index < 0 ||
      value.index >= value.questionIds.length ||
      !value.answers ||
      Object.values(value.answers).some(
        (n) => !Number.isInteger(n) || n < 0 || n > 3,
      )
    )
      return;
    return value;
  } catch {
    return;
  }
}
function shuffled<T>(items: T[]) {
  const values = [...items];
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}
export function selectExamQuestions(
  questions: Question[],
  count: number,
  random: boolean,
) {
  const candidates = random ? shuffled(questions) : [...questions];
  const parts = [...new Set(candidates.map((q) => q.part))].sort(
    (a, b) => a - b,
  );
  const selected =
    count >= parts.length
      ? parts.map((part) => candidates.find((q) => q.part === part)!)
      : [];
  const used = new Set(selected.map((q) => q.id));
  for (const q of candidates) {
    if (selected.length >= count) break;
    if (!used.has(q.id)) {
      selected.push(q);
      used.add(q.id);
    }
  }
  return random ? shuffled(selected) : selected;
}
export function ToeicPractice({
  list,
  lists = [],
  data,
}: {
  list: List;
  lists?: List[];
  data: LearningData;
}) {
  const { settings, addExam, grade, data: progress } = useLearningProgress();
  const [parts, setParts] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [random, setRandom] = useState(false),
    [wrongOnly, setWrongOnly] = useState(false);
  const [count, setCount] = useState(10),
    [minutes, setMinutes] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const key = "cet4-android-active-exam-" + list.id;
  const [exam, setExam] = useState<ActiveExam | undefined>(() =>
    restoreExam(key, data.toeic),
  );
  const [result, setResult] = useState<ExamRecord>();
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState("");
  const examRef = useRef(exam);
  examRef.current = exam;
  const last = progress.exams.filter((row) => row.listId === list.id).at(-1);
  const questions = useMemo(
    () =>
      data.toeic.filter(
        (q) =>
          parts.includes(q.part) &&
          (!wrongOnly || last?.wrongQuestionIds.includes(q.id)),
      ),
    [data, parts, wrongOnly, last],
  );
  const queue = useMemo(
    () => questions.flatMap((q) => questionQueue(q, settings)),
    [questions, settings],
  );
  const control = useLearningPlayer(queue, list.id + ":toeic");
  const examQuestions =
    exam?.questionIds
      .map((id) => data.toeic.find((q) => q.id === id)!)
      .filter(Boolean) ?? [];
  const current = examQuestions[exam?.index ?? 0];
  const submit = () => {
    const active = examRef.current;
    if (!active) return;
    examRef.current = undefined;
    control.stop();
    const bank = active.questionIds.map((id) =>
      data.toeic.find((q) => q.id === id)!,
    );
    const scores = scoreExam(bank, active.answers);
    const record: ExamRecord = {
      id: crypto.randomUUID(),
      listId: list.id,
      at: Date.now(),
      duration: Math.max(
        0,
        Math.min(Date.now(), active.deadline) - active.started,
      ),
      questionIds: active.questionIds,
      answers: active.answers,
      ...scores,
    };
    const wordScores = new Map<string, number[]>();
    for (const q of bank)
      for (const id of q.testedWordIds)
        wordScores.set(id, [
          ...(wordScores.get(id) ?? []),
          Number(active.answers[q.id] === q.answer),
        ]);
    for (const [id, values] of wordScores)
      grade(id, "toeic", values.reduce((a, b) => a + b, 0) / values.length);
    addExam(record);
    setResult(record);
    setExam(undefined);
    localStorage.removeItem(key);
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!exam) return;
    localStorage.setItem(key, JSON.stringify(exam));
  }, [exam, key]);
  useEffect(() => {
    if (!exam?.started) return;
    const tick = () => {
      setNow(Date.now());
      if (examRef.current && Date.now() >= examRef.current.deadline)
        submitRef.current();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [exam?.started]);
  const examAudio = (q: Question) => {
    const config: PlaybackSettings = {
      ...settings,
      repeat: 1,
      loop: "none",
      english: true,
      chinese: false,
      shuffle: false,
      role: "all",
      speakers: {
        "1": { ...settings.speakers["1"], rate: 1 },
        "2": { ...settings.speakers["2"], rate: 1 },
      },
    };
    const rows = q.transcript.map((line, index) =>
      audioItem(
        q.id + "-exam-" + index,
        line.en,
        settings.accent,
        "transcript",
        config,
        line.wordIds[0],
        line.speaker,
      ),
    );
    control.playCustom(rows, config);
  };
  useEffect(() => {
    if (
      !exam ||
      !current ||
      current.part > 4 ||
      exam.heard.includes(current.id)
    )
      return;
    setExam((value) =>
      value ? { ...value, heard: [...value.heard, current.id] } : value,
    );
    examAudio(current);
  }, [exam?.index, exam?.started]);
  const start = () => {
    control.stop();
    setError("");
    setResult(undefined);
    const selected = selectExamQuestions(
      questions,
      Math.max(1, Math.min(count, questions.length)),
      random,
    );
    if (!selected.length) {
      setError("当前筛选没有习题，请选择题型或取消错题筛选。");
      return;
    }
    const seconds =
      minutes > 0
        ? minutes * 60
        : selected.reduce(
            (sum, q) =>
              sum + { 1: 20, 2: 25, 3: 50, 4: 50, 5: 30, 6: 50, 7: 75 }[q.part],
            0,
          );
    const started = Date.now();
    const active = {
      questionIds: selected.map((q) => q.id),
      answers: {},
      started,
      deadline: started + seconds * 1000,
      index: 0,
      heard: [],
    };
    examRef.current = active;
    setNow(started);
    setExam(active);
  };
  const renderAnswer = (q: Question, selected?: number) => (
    <div className="answer-explanation">
      <strong>
        正确答案 {String.fromCharCode(65 + q.answer)} · {q.options[q.answer]}
      </strong>
      {selected !== undefined && (
        <p>{selected === q.answer ? "回答正确" : "回答错误"}</p>
      )}
      <p>{q.translation}</p>
      <p>{q.explanation}</p>
      <small>实际考查 / 应用 · {q.application}</small>
    </div>
  );
  return (
    <>
      <p>
        原创 TOEIC 题型练习。练习正确率不换算为官方 TOEIC 分数。标注待校审的
        Part 5 题由原例句自动补句生成。考试优先覆盖已选题型，剩余名额再补齐。
      </p>
      {!!data.pendingParts?.length && (
        <p role="status" className="missing-content">
          Part 1 图片题待配图后补齐；当前 Part 2–7 可正常练习。
        </p>
      )}
      <div className="part-counts">
        {[1, 2, 3, 4, 5, 6, 7].map((part) => (
          <span key={part}>
            Part {part} · {data.toeic.filter((q) => q.part === part).length} 题
          </span>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {!exam && (
        <>
          <div className="learn-checks">
            {[1, 2, 3, 4, 5, 6, 7].map((part) => (
              <label key={part}>
                <input
                  type="checkbox"
                  checked={parts.includes(part)}
                  disabled={!data.toeic.some((question) => question.part === part)}
                  onChange={(e) =>
                    setParts(
                      e.target.checked
                        ? [...parts, part]
                        : parts.filter((n) => n !== part),
                    )
                  }
                />
                Part {part}
              </label>
            ))}
          </div>
          <div className="learn-grid three">
            <label>
              考试题数
              <input
                type="number"
                min="1"
                max={Math.max(1, questions.length)}
                value={count}
                onChange={(e) =>
                  setCount(
                    Math.max(
                      1,
                      Math.min(questions.length, +e.target.value || 1),
                    ),
                  )
                }
              />
            </label>
            <label>
              考试分钟（0 按题型自动计算）
              <input
                type="number"
                min="0"
                max="180"
                value={minutes}
                onChange={(e) =>
                  setMinutes(Math.max(0, Math.min(180, +e.target.value || 0)))
                }
              />
            </label>
            <div className="learn-checks">
              <label>
                <input
                  type="checkbox"
                  checked={random}
                  onChange={(e) => setRandom(e.target.checked)}
                />
                随机出题
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={wrongOnly}
                  onChange={(e) => setWrongOnly(e.target.checked)}
                />
                上次考试错题重练
              </label>
            </div>
          </div>
          <button
            className="primary"
            onClick={start}
            disabled={!questions.length}
          >
            开始模拟考试
          </button>
        </>
      )}
      {exam && current && (
        <section className="learning-card exam-panel" aria-label="模拟考试">
          <div className="exam-heading">
            <h2>
              第 {exam.index + 1} / {examQuestions.length} 题 · Part{" "}
              {current.part}
            </h2>
            <strong role="timer">
              剩余 {Math.floor(Math.max(0, exam.deadline - now) / 60000)}:
              {String(
                Math.floor(Math.max(0, exam.deadline - now) / 1000) % 60,
              ).padStart(2, "0")}
            </strong>
          </div>
          <p>
            答案、解析及听力原文在交卷后展示。听力每题自动播放一次，计时持续进行。
          </p>
          {current.image && <LearnImage src={current.image} alt="本题照片" />}
          <p>{current.prompt}</p>
          {current.part >= 6 && (
            <p className="reading-passage">{current.passage}</p>
          )}
          {current.part <= 4 && <p role="status">听力状态 · {control.state}</p>}
          {current.part <= 4 && control.state === "error" && (
            <button onClick={() => examAudio(current)}>重试失败的听力</button>
          )}
          {current.options.map((option, n) => (
            <label className="quiz-option" key={n}>
              <input
                type="radio"
                name={current.id}
                checked={exam.answers[current.id] === n}
                onChange={() =>
                  setExam((value) =>
                    value
                      ? {
                          ...value,
                          answers: { ...value.answers, [current.id]: n },
                        }
                      : value,
                  )
                }
              />
              {String.fromCharCode(65 + n)}. {option}
            </label>
          ))}
          <div className="learn-actions">
            <button
              disabled={exam.index === 0}
              onClick={() => {
                control.stop();
                setExam((value) =>
                  value ? { ...value, index: value.index - 1 } : value,
                );
              }}
            >
              上一题
            </button>
            <button
              disabled={exam.index === examQuestions.length - 1}
              onClick={() => {
                control.stop();
                setExam((value) =>
                  value ? { ...value, index: value.index + 1 } : value,
                );
              }}
            >
              下一题
            </button>
            <button className="primary" onClick={submit}>
              交卷
            </button>
          </div>
        </section>
      )}
      {!exam && result && (
        <section className="learning-card exam-result">
          <h2>
            练习结果 {result.correct} / {result.total} ·{" "}
            {Math.round((result.correct / Math.max(1, result.total)) * 100)}%
          </h2>
          <p>
            用时 {Math.round(result.duration / 1000)} 秒。错误词汇 ·{" "}
            {result.wrongWordIds
              .map((id) => list.items.find((word) => word.id === id)?.word)
              .join("、") || "无"}
          </p>
          <button
            disabled={!result.wrongQuestionIds.length}
            onClick={() => {
              setWrongOnly(true);
              setParts([1, 2, 3, 4, 5, 6, 7]);
              setResult(undefined);
            }}
          >
            筛选错题重练
          </button>
          {result.questionIds.map((id) => {
            const q = data.toeic.find((row) => row.id === id);
            return q ? (
              <details key={id}>
                <summary>
                  {q.prompt} ·{" "}
                  {result.answers[id] === undefined
                    ? "未作答"
                    : String.fromCharCode(65 + result.answers[id])}
                </summary>
                <p>{q.passage}</p>
                {q.transcript.map((line) => (
                  <p key={line.id}>
                    {line.en}
                    <br />
                    {line.zh}
                  </p>
                ))}
                {renderAnswer(q, result.answers[id])}
              </details>
            ) : null;
          })}
        </section>
      )}
      {!exam && (
        <div className="learning-study" hidden={settings.hiddenText}>
          <h2>播放学习模式 · {questions.length} 题</h2>
          {questions.map((q) => (
            <section
              className={`learning-card ${control.active?.id.startsWith(q.id + "-") ? "active" : ""}`}
              key={q.id}
            >
              <small>
                Part {q.part} · {q.difficulty} ·{" "}
                {q.reviewed ? "已校审原创题" : "自动补句 · 待教学校审"}
              </small>
              {q.image && <LearnImage src={q.image} alt="本题照片" />}
              <h3 id={`learning-${q.id}-question`}>
                <Highlight text={q.prompt} words={list.items} />
              </h3>
              {q.passage && (
                <p id={`learning-${q.id}-passage`}>
                  <Highlight text={q.passage} words={list.items} />
                </p>
              )}
              {q.transcript.length > 0 && (
                <details>
                  <summary>听力原文</summary>
                  {q.transcript.map((line, n) => (
                    <p key={line.id} id={`learning-${q.id}-transcript-${n}`}>
                      Speaker {line.speaker} ·{" "}
                      <Highlight text={line.en} words={list.items} />
                      <br />
                      {line.zh}
                    </p>
                  ))}
                </details>
              )}
              {q.options.map((option, n) => (
                <label className="quiz-option" key={n}>
                  <input
                    type="radio"
                    name={"study-" + q.id}
                    checked={answers[q.id] === n}
                    onChange={() => setAnswers({ ...answers, [q.id]: n })}
                  />
                  {String.fromCharCode(65 + n)}. {option}
                </label>
              ))}
              <div className="learn-actions">
                <button
                  onClick={() =>
                    control.play(
                      Math.max(
                        0,
                        control.queue.findIndex((item) =>
                          item.id.startsWith(q.id + "-"),
                        ),
                      ),
                    )
                  }
                >
                  朗读本题
                </button>
                <button
                  onClick={() =>
                    setRevealed({ ...revealed, [q.id]: !revealed[q.id] })
                  }
                >
                  {revealed[q.id] ? "隐藏答案" : "查看答案与解析"}
                </button>
              </div>
              {revealed[q.id] && renderAnswer(q, answers[q.id])}
            </section>
          ))}
        </div>
      )}
      <PlayerPanel
        control={control}
        lists={lists}
        types={[
          "question",
          "transcript",
          "passage",
          "option",
          "answer",
          "translation",
          "explanation",
        ]}
        locked={!!exam}
      />
    </>
  );
}
