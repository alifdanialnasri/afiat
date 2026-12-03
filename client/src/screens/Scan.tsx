import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { TabBar } from "../components/TabBar";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";
import { ScanIcon, AlertIcon, CloseIcon } from "../components/Icons";
import { useScan } from "../scanContext";
import { prepareForUpload, TooSmallError, loadImage } from "../image";
import { callExtract, callExtractText } from "../types";
import type { ExtractResponse } from "../types";

type Phase =
  | { kind: "idle" }
  | { kind: "tooSmall"; width: number; height: number; file: File; thumbnail: string }
  | { kind: "uploading"; thumbnail: string; step: 0 | 1 | 2 }
  | { kind: "pasting" }
  | { kind: "error"; message: string };

export function Scan() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const { setState } = useScan();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [pastedText, setPastedText] = useState("");

  const startExtraction = async (
    prepared: { dataUrl: string; width: number; height: number },
    thumbnail: string
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase({ kind: "uploading", thumbnail, step: 0 });
    const stepTimer = setTimeout(() => setPhase({ kind: "uploading", thumbnail, step: 1 }), 2000);
    const stepTimer2 = setTimeout(() => setPhase({ kind: "uploading", thumbnail, step: 2 }), 5000);

    try {
      const result: ExtractResponse = await callExtract(
        {
          image: prepared.dataUrl,
          lang,
          imageMeta: { width: prepared.width, height: prepared.height },
        },
        controller.signal
      );
      // Image is dropped here: only the thumbnail-free result is kept.
      applyResult(result);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setPhase({ kind: "idle" });
        return;
      }
      setPhase({
        kind: "error",
        message: t((err as Error).message.includes("read") ? "scan.errorRetry" : "scan.errorGeneric"),
      });
    } finally {
      clearTimeout(stepTimer);
      clearTimeout(stepTimer2);
      abortRef.current = null;
    }
  };

  const applyResult = (result: ExtractResponse) => {
    setState({
      extract: result,
      edited: false,
      confirmedIngredients: result.ingredients,
      confirmed: false,
    });
    navigate("/review");
  };

  const onFileChosen = async (file: File) => {
    try {
      const img = await loadImage(file);
      const thumbnail = makeThumbnail(img);
      try {
        const prepared = await prepareForUpload(file);
        await startExtraction(prepared, thumbnail);
      } catch (err) {
        if (err instanceof TooSmallError) {
          setPhase({
            kind: "tooSmall",
            width: err.width,
            height: err.height,
            file,
            thumbnail,
          });
        } else {
          setPhase({ kind: "error", message: t("scan.errorGeneric") });
        }
      }
    } catch {
      setPhase({ kind: "error", message: t("scan.errorGeneric") });
    }
  };

  const useAnyway = async () => {
    if (phase.kind !== "tooSmall") return;
    try {
      const prepared = await prepareForUpload(phase.file, true);
      await startExtraction(prepared, phase.thumbnail);
    } catch {
      setPhase({ kind: "error", message: t("scan.errorGeneric") });
    }
  };

  const submitPasted = async () => {
    if (pastedText.trim().length < 3) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ kind: "pasting" });
    try {
      const result = await callExtractText({ text: pastedText, lang }, controller.signal);
      applyResult(result);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setPhase({ kind: "idle" });
        return;
      }
      setPhase({
        kind: "error",
        message: t((err as Error).message.includes("read") ? "scan.errorRetry" : "scan.errorGeneric"),
      });
    } finally {
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setPhase({ kind: "idle" });
    setPastedText("");
  };

  const stepLabels = [t("scan.progress.reading"), t("scan.progress.checking"), t("scan.progress.preparing")];

  return (
    <>
      <div className="app-shell">
        <h1>{t("scan.title")}</h1>

        {phase.kind === "idle" && (
          <>
            <div className="card" style={{ textAlign: "center" }}>
              <div className="mascot-spot" style={{ padding: "4px 0" }}>
                <Mascot size={90} expression="happy" />
              </div>
              <p style={{ fontWeight: 600, margin: "0 0 4px", fontSize: "0.95rem" }}>
                {t("scan.guidance")}
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void onFileChosen(file);
              }}
            />
            <button
              type="button"
              className="btn btn--primary btn--block"
              onClick={() => fileInputRef.current?.click()}
            >
              <ScanIcon size={24} />
              {t("scan.takePhoto")}
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--block"
              onClick={() => setPhase({ kind: "pasting" })}
            >
              {t("scan.pasteInstead")}
            </button>
          </>
        )}

        {phase.kind === "tooSmall" && (
          <div className="card" style={{ border: "1.5px solid #d9a441", display: "flex", gap: "14px", alignItems: "flex-start" }}>
            <span style={{ color: "#8a6216", flexShrink: 0 }}>
              <AlertIcon size={26} />
            </span>
            <div className="stack" style={{ gap: "10px", flex: 1 }}>
              <img
                src={phase.thumbnail}
                alt=""
                style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 12 }}
              />
              <p style={{ margin: 0, fontWeight: 600 }}>
                {t("scan.tooSmall")}
              </p>
              <div className="row" style={{ display: "flex", gap: "10px" }}>
                <button type="button" className="btn btn--secondary btn--small" onClick={() => setPhase({ kind: "idle" })}>
                  {t("scan.retake")}
                </button>
                <button type="button" className="btn btn--primary btn--small" onClick={() => void useAnyway()}>
                  {t("scan.useAnyway")}
                </button>
              </div>
            </div>
          </div>
        )}

        {phase.kind === "uploading" && (
          <div className="card">
            <div className="stack" style={{ gap: "14px" }}>
              <img
                src={phase.thumbnail}
                alt=""
                style={{ width: "100%", maxHeight: 160, objectFit: "cover", borderRadius: 14 }}
              />
              <div>
                {stepLabels.map((label, i) => (
                  <div key={label} className="row" style={{ display: "flex", alignItems: "center", gap: "10px", padding: "4px 0" }}>
                    <span
                      className={
                        i < phase.step ? "step-dot step-dot--done" : i === phase.step ? "step-dot step-dot--active" : "step-dot"
                      }
                    />
                    <span style={{ fontWeight: i === phase.step ? 600 : 400 }}>{label}</span>
                  </div>
                ))}
              </div>
              <div className="progress-track" role="progressbar" aria-valuenow={(phase.step + 1) * 33} aria-valuemin={0} aria-valuemax={100}>
                <div className="progress-bar" style={{ width: `${(phase.step + 1) * 33}%` }} />
              </div>
              <button type="button" className="btn btn--secondary btn--block" onClick={cancel}>
                <CloseIcon size={18} />
                {t("scan.cancel")}
              </button>
            </div>
          </div>
        )}

        {phase.kind === "pasting" && (
          <div className="card">
            <div className="stack" style={{ gap: "12px" }}>
              <h2 style={{ fontSize: "1.1rem" }}>{t("scan.pasteTitle")}</h2>
              <textarea
                className="paste-area"
                rows={6}
                placeholder={t("scan.pastePlaceholder")}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
              />
              <div style={{ display: "flex", gap: "10px" }}>
                <button type="button" className="btn btn--secondary" onClick={cancel}>
                  {t("scan.pasteCancel")}
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void submitPasted()}
                  disabled={pastedText.trim().length < 3}
                >
                  {t("scan.pasteSubmit")}
                </button>
              </div>
            </div>
          </div>
        )}

        {phase.kind === "error" && (
          <div className="card" style={{ border: "1.5px solid #c76a6a", display: "flex", gap: "14px", alignItems: "flex-start" }}>
            <span style={{ color: "#9b3737", flexShrink: 0 }}>
              <AlertIcon size={26} />
            </span>
            <div className="stack" style={{ gap: "10px", flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 600 }}>{phase.message}</p>
              <button type="button" className="btn btn--secondary btn--small" onClick={() => setPhase({ kind: "idle" })}>
                {t("scan.pasteCancel")}
              </button>
            </div>
          </div>
        )}

        <DisclaimerFooter />
      </div>
      <TabBar />
    </>
  );
}

function makeThumbnail(img: HTMLImageElement): string {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 144 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}
