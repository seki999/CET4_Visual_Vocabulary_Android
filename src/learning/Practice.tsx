import { useEffect, useRef, useState } from "react";
import {
  startCapture,
  getRecording,
  saveRecording,
  type CaptureSession,
} from "./capture";
import {
  TranscriptAssessmentProvider,
  type AssessmentResult,
} from "./assessment";
import { useLearningProgress } from "./progress";
import { claimSpeech, releaseSpeech } from "../speechChannel";

export function Practice({
  wordId,
  contextId,
  reference,
  level,
  accent,
  onModel,
  onResult,
}: {
  wordId?: string;
  contextId?: string;
  reference: string;
  level: string;
  accent: string;
  onModel: () => void;
  onResult?: (result: AssessmentResult) => void;
}) {
  const { addPractice, grade, data } = useLearningProgress();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [transcript, setTranscript] = useState("");
  const [manual, setManual] = useState(false);
  const [result, setResult] = useState<AssessmentResult>();
  const [recording, setRecording] = useState<Blob>();
  const [url, setUrl] = useState("");
  const [auto, setAuto] = useState(false);
  const session = useRef<CaptureSession | undefined>(undefined);
  const abort = useRef<AbortController | undefined>(undefined);
  const currentReference = useRef(reference);
  const audioOwner = useRef({});
  const audio = useRef<HTMLAudioElement | null>(null);
  currentReference.current = reference;
  const callbacks = useRef({ onResult, auto });
  callbacks.current = { onResult, auto };
  useEffect(
    () => () => {
      abort.current?.abort();
      session.current?.cancel();
      audio.current?.pause();
      releaseSpeech(audioOwner.current, window.speechSynthesis ?? window);
    },
    [],
  );
  useEffect(() => {
    abort.current?.abort();
    session.current?.cancel();
    setBusy(false);
    setResult(undefined);
    setTranscript("");
    setRecording(undefined);
    setMessage("");
  }, [reference]);
  useEffect(() => {
    if (!recording) {
      setUrl("");
      return;
    }
    const value = URL.createObjectURL(recording);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [recording]);
  const assess = async (text: string, blob?: Blob) => {
    if (!text.trim()) {
      setMessage(
        "没有转写文本，无法评价。请重新录音或手动输入实际听到的内容。",
      );
      return;
    }
    const score = await new TranscriptAssessmentProvider().assess(
      reference,
      text,
    );
    const id = `${Date.now()}-${crypto.randomUUID()}`;
    if (blob) {
      try {
        await saveRecording(id, blob);
      } catch {
        setMessage("录音存储空间不足，本次仍可回听，文字练习记录已保存。");
      }
    }
    addPractice({
      id,
      wordId,
      contextId,
      level,
      reference,
      transcript: text,
      ...score,
      at: Date.now(),
    });
    if (wordId)
      grade(
        wordId,
        level === "role-play" ? "dialogue" : "speaking",
        score.similarity,
      );
    if (currentReference.current !== reference) return;
    setResult(score);
    if (callbacks.current.auto) callbacks.current.onResult?.(score);
  };
  const start = async () => {
    if (!consent || busy) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setMessage("正在请求麦克风…");
    setResult(undefined);
    setTranscript("");
    setRecording(undefined);
    try {
      session.current = await startCapture(
        accent,
        controller.signal,
        (value) => {
          if (controller.signal.aborted) return;
          setBusy(false);
          setRecording(value.blob);
          setTranscript(value.transcript);
          setManual(!value.recognitionSupported);
          setMessage(
            value.recognitionSupported
              ? "识别完成。"
              : "本浏览器不支持原生识别，录音可回听，请手动转写后评价。",
          );
          if (value.recognitionSupported)
            void assess(value.transcript, value.blob);
        },
        (error) => {
          if (!controller.signal.aborted) {
            setBusy(false);
            setMessage(error);
          }
        },
      );
      if (!controller.signal.aborted)
        setMessage("正在录音，最长 20 秒。说完可点击结束。");
    } catch (error) {
      if (controller.signal.aborted) return;
      setBusy(false);
      setManual(true);
      setMessage(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "麦克风权限被拒绝。请在地址栏站点设置中允许，或手动输入转写。"
          : String(error),
      );
    }
  };
  const history = data.practice
    .filter(
      (row) =>
        row.wordId === wordId &&
        row.level === level &&
        row.reference === reference,
    )
    .slice(-5)
    .reverse();
  return (
    <section className="practice-box" aria-label="跟读录音与近似评价">
      <p className="privacy-note">
        录音只保存在此浏览器。原生语音识别可能将语音发送到浏览器厂商的服务，需要网络。本站不上传语音到自己的服务器。
      </p>
      <label className="inline-check">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        我了解并同意使用麦克风及浏览器识别服务
      </label>
      <div className="learn-actions">
        <button onClick={onModel} disabled={busy}>
          播放标准发音
        </button>
        <button onClick={() => void start()} disabled={!consent || busy}>
          开始录音与识别
        </button>
        <button onClick={() => session.current?.stop()} disabled={!busy}>
          结束录音
        </button>
        <button
          onClick={() => {
            abort.current?.abort();
            session.current?.cancel();
            setBusy(false);
            setMessage("已取消录音。");
          }}
          disabled={!busy}
        >
          取消录音
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {url && (
        <audio
          controls
          ref={audio}
          src={url}
          aria-label="本次录音回听"
          onPlay={() =>
            claimSpeech(
              audioOwner.current,
              () => audio.current?.pause(),
              window.speechSynthesis ?? window,
            )
          }
          onPause={() =>
            releaseSpeech(audioOwner.current, window.speechSynthesis ?? window)
          }
          onEnded={() =>
            releaseSpeech(audioOwner.current, window.speechSynthesis ?? window)
          }
        />
      )}
      <label>
        实际识别结果 / 手动转写
        <textarea
          value={transcript}
          readOnly={busy}
          onChange={(e) => {
            setTranscript(e.target.value);
            setManual(true);
          }}
        />
      </label>
      <button
        disabled={!transcript.trim() || busy}
        onClick={() => void assess(transcript, recording)}
      >
        {manual ? "评价手动转写" : "重新评价"}
      </button>
      {onResult && (
        <label className="inline-check">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          评价后自动进入下一项
        </label>
      )}
      {result && (
        <div className="assessment-result">
          <strong>
            转写匹配度 {Math.round(result.similarity * 100)}% · 完整度{" "}
            {Math.round(result.completeness * 100)}%
          </strong>
          <p>
            匹配 {result.matched} / {result.expected}{" "}
            个参考词。这是文本转写的近似匹配评价，不能作为专业发音准确度或音素评分。
          </p>
          {onResult && !auto && (
            <button onClick={() => onResult(result)}>
              完成本次练习，下一项
            </button>
          )}
        </div>
      )}
      {history.length > 0 && (
        <details>
          <summary>最近练习记录（{history.length}）</summary>
          {history.map((row) => (
            <div className="practice-history" key={row.id}>
              <span>
                {new Date(row.at).toLocaleString()} · {row.transcript} · 匹配{" "}
                {Math.round(row.similarity * 100)}%
              </span>
              <button
                onClick={() =>
                  void getRecording(row.id).then((blob) =>
                    blob
                      ? setRecording(blob)
                      : setMessage("此录音已清理或未保存，文字记录仍在。"),
                  )
                }
              >
                回听
              </button>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
