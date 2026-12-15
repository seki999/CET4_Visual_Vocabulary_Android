import { useMemo, useState } from "react";
import type { List } from "../types";
import type { LearningData } from "./types";
import { useLearningProgress } from "./progress";
import { bilingualQueue } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { Highlight } from "./components";
import { Practice } from "./Practice";

export function DialogueLearning({
  list,
  data,
}: {
  list: List;
  data: LearningData;
}) {
  const { settings, position } = useLearningProgress();
  const [selected, setSelected] = useState(0);
  const [english, setEnglish] = useState(true),
    [chinese, setChinese] = useState(true);
  const [role, setRole] = useState<"" | "1" | "2">("");
  const dialogue = data.dialogues[selected];
  const queue = useMemo(
    () =>
      bilingualQueue(
        dialogue?.lines ?? [],
        settings,
        "dialogue",
        role || undefined,
      ),
    [dialogue, settings, role],
  );
  const control = useLearningPlayer(queue, list.id + ":dialogue");
  if (!dialogue)
    return (
      <p className="missing-content">
        此 List 的连贯对话尚未校审。可以先使用声音记忆和跟读页面练习原始例句。
      </p>
    );
  return (
    <>
      <div className="learn-grid three">
        <label>
          对话
          <select
            value={selected}
            onChange={(e) => {
              control.stop();
              setSelected(+e.target.value);
              position(list.id + ":dialogue", 0);
            }}
          >
            {data.dialogues.map((row, index) => (
              <option value={index} key={row.id}>
                {row.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          角色扮演
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
          >
            <option value="">自动朗读全部</option>
            {dialogue.characters.map((character) => (
              <option value={character.speaker} key={character.speaker}>
                我扮演 {character.name} / Speaker {character.speaker}
              </option>
            ))}
          </select>
        </label>
        <div className="learn-checks">
          <label>
            <input
              type="checkbox"
              checked={english}
              onChange={(e) => setEnglish(e.target.checked)}
            />
            英文字幕
          </label>
          <label>
            <input
              type="checkbox"
              checked={chinese}
              onChange={(e) => setChinese(e.target.checked)}
            />
            中文字幕
          </label>
        </div>
      </div>
      <p>{dialogue.setting}</p>
      <p>
        {dialogue.characters
          .map(
            (character) =>
              `Speaker ${character.speaker} · ${character.name}（${character.role}）`,
          )
          .join(" / ")}
      </p>
      <div
        className="learning-study dialogue-lines"
        hidden={settings.hiddenText}
      >
        {dialogue.lines.map((line) => (
          <section
            className={`dialogue-bubble speaker-${line.speaker} ${control.active?.id.startsWith(line.id + "-") ? "reading" : ""}`}
            key={line.id}
          >
            <small>
              Speaker {line.speaker}
              {line.scene ? " · " + line.scene : ""}
            </small>
            {english && (
              <p id={`learning-${line.id}-en`}>
                <Highlight
                  text={line.en}
                  words={list.items}
                  ids={line.wordIds}
                />
              </p>
            )}
            {chinese && <p id={`learning-${line.id}-zh`}>{line.zh}</p>}
            <button
              onClick={() =>
                control.play(
                  Math.max(
                    0,
                    control.queue.findIndex(
                      (item) => item.id === line.id + "-en",
                    ),
                  ),
                )
              }
            >
              从此句播放
            </button>
          </section>
        ))}
      </div>
      {control.turn && (
        <section className="learning-card role-turn">
          <h2>轮到你 · Speaker {control.turn.item.speaker}</h2>
          <p>{control.turn.item.displayText}</p>
          <Practice
            key={control.turn.item.id}
            wordId={control.turn.item.wordId}
            contextId={control.turn.item.id}
            reference={control.turn.item.speechText}
            level="role-play"
            accent={settings.accent}
            onModel={() => {
              control.playCustom([{ ...control.turn!.item, practice: false }], {
                ...settings,
                loop: "none",
              });
            }}
            onResult={() => control.finishTurn()}
          />
          <button onClick={control.finishTurn}>手动完成此句，继续对话</button>
        </section>
      )}
      <PlayerPanel control={control} types={["dialogue", "dialogueZh"]} />
    </>
  );
}
