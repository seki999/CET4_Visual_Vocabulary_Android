import { useMemo } from "react";
import type { List } from "../types";
import { useLearningProgress } from "./progress";
import { vocabularyQueue } from "./data";
import { PlayerPanel, useLearningPlayer } from "./Player";
import { LearnImage, WordHeading, WordActions } from "./components";

export function Listening({ list }: { list: List }) {
  const settings = useLearningProgress((state) => state.settings);
  const queue = useMemo(
    () => vocabularyQueue(list.items, settings),
    [list, settings],
  );
  const control = useLearningPlayer(queue, list.id + ":listening");
  return (
    <>
      <p>
        逐字段选择朗读内容。词性默认仅显示；音标默认经过朗读过滤。空格播放/暂停，左右方向键切换词条，Esc
        停止。
      </p>
      <div className="learning-study" hidden={settings.hiddenText}>
        {list.items.map((word) => (
          <section
            className={`learning-card ${control.active?.wordId === word.id ? "active" : ""}`}
            key={word.id}
          >
            <div className="learn-grid two">
              <div>
                <WordHeading
                  word={word}
                  activeType={
                    control.active?.wordId === word.id
                      ? control.active.contentType
                      : undefined
                  }
                />
                <p
                  id={`learning-${word.id}-collocation`}
                  className={
                    control.active?.id === word.id + "-collocation"
                      ? "reading"
                      : ""
                  }
                >
                  {word.collocation.en}
                </p>
                <p
                  id={`learning-${word.id}-collocationZh`}
                  className={
                    control.active?.id === word.id + "-collocationZh"
                      ? "reading"
                      : ""
                  }
                >
                  {word.collocation.zh}
                </p>
                <p
                  id={`learning-${word.id}-example`}
                  className={
                    control.active?.id === word.id + "-example" ? "reading" : ""
                  }
                >
                  {word.example.en}
                </p>
                <p
                  id={`learning-${word.id}-exampleZh`}
                  className={
                    control.active?.id === word.id + "-exampleZh"
                      ? "reading"
                      : ""
                  }
                >
                  {word.example.zh}
                </p>
                <button
                  onClick={() =>
                    control.play(
                      Math.max(
                        0,
                        control.queue.findIndex(
                          (row) => row.wordId === word.id,
                        ),
                      ),
                    )
                  }
                >
                  从此单词播放
                </button>
              </div>
              <LearnImage
                src={word.images[0]?.src}
                alt={word.images[0]?.alt ?? word.word}
              />
            </div>
            <WordActions word={word} mode="listening" />
          </section>
        ))}
      </div>
      <PlayerPanel
        control={control}
        types={[...new Set(queue.map((item) => item.contentType))]}
      />
    </>
  );
}
