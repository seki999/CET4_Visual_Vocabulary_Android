import { openDB } from "idb";
import { claimSpeech, releaseSpeech } from "../speechChannel";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    ((event: { results: { 0: { 0: { transcript: string } } } }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;
export interface CaptureResult {
  blob: Blob;
  transcript: string;
  recognitionSupported: boolean;
}
export interface CaptureSession {
  stop(): void;
  cancel(): void;
}
export function recognitionConstructor(): RecognitionConstructor | undefined {
  const browser = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}
const errors: Record<string, string> = {
  "not-allowed": "麦克风或语音识别权限被拒绝，请在浏览器设置中允许。",
  "service-not-allowed": "浏览器禁止使用识别服务，可录音后手动转写。",
  "no-speech": "未检测到声音，请靠近麦克风并重试。",
  "audio-capture": "没有可用的麦克风。",
  network: "识别服务网络异常，请检查网络或使用录音与手动转写。",
};
export async function startCapture(
  lang: string,
  signal: AbortSignal,
  finished: (result: CaptureResult) => void,
  failed: (message: string) => void,
): Promise<CaptureSession> {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  )
    throw Error(
      "当前浏览器不支持录音，请使用 HTTPS 下的 Chrome 或 Edge。仍可播放示范并手动输入转写。",
    );
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (signal.aborted) {
    stream.getTracks().forEach((t) => t.stop());
    throw new DOMException("已取消", "AbortError");
  }
  const Constructor = recognitionConstructor();
  const recognition = Constructor ? new Constructor() : undefined;
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }
  const chunks: BlobPart[] = [];
  let transcript = "",
    cancelled = false,
    closed = false;
  const timer: { id: ReturnType<typeof setTimeout> | undefined } = {
    id: undefined,
  };
  const owner = {};
  const cleanup = () => {
    clearTimeout(timer.id);
    stream.getTracks().forEach((track) => track.stop());
    releaseSpeech(owner, window.speechSynthesis ?? window);
    signal.removeEventListener("abort", cancel);
  };
  const cancel = () => {
    if (closed) return;
    cancelled = true;
    closed = true;
    recognition?.abort();
    if (recorder.state !== "inactive") recorder.stop();
    cleanup();
    if (!signal.aborted) failed("录音已取消。");
  };
  const stop = () => {
    if (closed) return;
    recognition?.stop();
    if (recorder.state !== "inactive") recorder.stop();
  };
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  recorder.onstop = () => {
    if (cancelled) return;
    closed = true;
    recognition?.abort();
    cleanup();
    if (Constructor && !transcript.trim()) {
      failed(errors["no-speech"]);
      return;
    }
    finished({
      blob: new Blob(chunks, { type: recorder.mimeType }),
      transcript,
      recognitionSupported: !!Constructor,
    });
  };
  recorder.onerror = () => {
    cancel();
    failed("录音中断，请检查麦克风后重试。");
  };
  if (recognition) {
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      transcript = event.results[0][0].transcript;
    };
    recognition.onerror = (event) => {
      if (cancelled || closed) return;
      cancel();
      failed(errors[event.error] ?? `识别中断（${event.error}），请重试。`);
    };
    recognition.onend = () => {
      if (!closed && recorder.state !== "inactive") recorder.stop();
    };
  }
  signal.addEventListener("abort", cancel, { once: true });
  claimSpeech(owner, cancel, window.speechSynthesis ?? window);
  try {
    recorder.start();
    recognition?.start();
  } catch (error) {
    cancel();
    throw error;
  }
  timer.id = setTimeout(stop, 20000);
  return { stop, cancel };
}
const recordingDb = () =>
  openDB("cet4-android-recordings-v1", 1, {
    upgrade(db) {
      db.createObjectStore("recordings");
    },
  });
export async function saveRecording(id: string, blob: Blob) {
  await saveRecordings([{ id, blob }]);
}
export async function saveRecordings(records: { id: string; blob: Blob }[]) {
  const db = await recordingDb();
  const tx = db.transaction("recordings", "readwrite");
  for (const record of records) await tx.store.put(record.blob, record.id);
  const keys = await tx.store.getAllKeys();
  for (const key of keys.slice(0, Math.max(0, keys.length - 100)))
    await tx.store.delete(key);
  await tx.done;
}
export async function getRecording(id: string) {
  return (await recordingDb()).get("recordings", id) as Promise<
    Blob | undefined
  >;
}
