import { useState, ComponentProps, useRef, useEffect } from "react";
import { Plus, MicIcon, Loader2Icon, ArrowRightIcon } from "lucide-react";

type PromptInputProps = {
  loading?: boolean;
  variant?: "default" | "glass";
  onSubmit: (prompt: string) => void | Promise<void | boolean>;
  loginMessage?: boolean;
};

type SpeechEvent = {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type SpeechRecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export default function PromptInput({
  onSubmit,
  loading = false,
  variant = "default",
  loginMessage = false,
}: PromptInputProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoFocus = true;
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  const handleSubmit: ComponentProps<"form">["onSubmit"] = async (e) => {
    e.preventDefault();

    if (!input.trim() || loading) return;

    const submittedPrompt = input.trim();
    setInput("");

    await onSubmit(submittedPrompt);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  const MAX_INPUT_HEIGHT = 96;

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
  };

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";

    const nextHeight = Math.min(textarea.scrollHeight, MAX_INPUT_HEIGHT);

    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY =
      textarea.scrollHeight > MAX_INPUT_HEIGHT ? "auto" : "hidden";
  }, [input]);

  useEffect(() => {
    const browserWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };

    const SpeechRecognition =
      browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    setSpeechSupported(true);

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (event) => {
      const transcript = event.results[event.resultIndex][0].transcript;

      setInput((previous) => `${previous} ${transcript}`.trim());
    };

    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;

    return () => {
      recognition.abort();
      recognitionRef.current = null;
    };
  }, []);

  const handleMicClick = () => {
    if (!recognitionRef.current || !speechSupported || loading) return;

    if (isListening) {
      recognitionRef.current.stop();
      return;
    }

    recognitionRef.current.start();
    setIsListening(true);
  };

  if (variant === "glass") {
    return (
      <>
        {loginMessage ? (
          <p className="mt-3 text-base text-red-600">Sign in to begin!</p>
        ) : (
          <p className="mt-3 text-base text-white/50">
            Describe your idea. OCTO will turn it into a website.
          </p>
        )}
        <form
          onSubmit={handleSubmit}
          className="mt-5 w-full max-w-2xl bg-white/3 backdrop-blur-xl rounded-xl ring-1 ring-white/10 overflow-hidden transition"
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Articulate your vision..."
            disabled={loading}
            rows={2}
            className="w-full p-4 pb-0 resize-none placeholder:text-white/40 outline-none bg-transparent text-white text-base scrollbar-none disabled:cursor-not-allowed"
          />

          <div className="flex items-center justify-between gap-2 px-3 pb-3">
            <button
              type="button"
              onClick={handleMicClick}
              disabled={loading || !speechSupported}
              aria-label={isListening ? "Stop recording" : "Start voice input"}
              className={`flex items-center justify-center rounded-full p-1.5 cursor-pointer disabled:cursor-not-allowed ${
                isListening
                  ? "bg-red-500/20 text-red-400 hover:bg-red-500/30 hover:text-red-300"
                  : "text-white/70 hover:bg-white/8 hover:text-white"
              }`}
            >
              <MicIcon
                size={18}
                className={isListening ? "animate-pulse" : ""}
              />
            </button>

            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="flex items-center justify-center rounded-full bg-zinc-200 p-1.5 text-black hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading ? (
                <Loader2Icon size={18} className="animate-spin" />
              ) : (
                <ArrowRightIcon size={18} />
              )}
            </button>
          </div>
        </form>
      </>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-1.5 rounded-4xl border border-zinc-800 bg-white/3 p-1.5 backdrop-blur-xl transition-all"
    >
      <button
        type="button"
        onClick={handleMicClick}
        disabled={loading || !speechSupported}
        aria-label={isListening ? "Stop recording" : "Start voice input"}
        className={`flex items-center justify-center rounded-full p-1.5 cursor-pointer disabled:cursor-not-allowed ${
          isListening
            ? "bg-red-500/20 text-red-400 hover:bg-red-500/30 hover:text-red-300"
            : "text-white/70 hover:bg-white/8 hover:text-white"
        }`}
      >
        <MicIcon size={18} className={isListening ? "animate-pulse" : ""} />
      </button>

      <textarea
        ref={textareaRef}
        value={input}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder="Ask OCTO..."
        disabled={loading}
        rows={1}
        className="min-h-7 max-h-32 flex-1 resize-none overflow-y-auto border-none bg-transparent py-1 text-sm leading-5 text-white/90 outline-none placeholder:text-zinc-500 disabled:cursor-not-allowed disabled:opacity-50 scrollbar-none"
      />

      <button
        type="submit"
        disabled={!input.trim() || loading}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
      >
        {loading ? (
          <Loader2Icon size={15} className="animate-spin" />
        ) : (
          <ArrowRightIcon size={15} />
        )}
      </button>
    </form>
  );
}
