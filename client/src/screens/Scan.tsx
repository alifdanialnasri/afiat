import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useLang } from "../i18n/LangContext";
import { AppShell } from "../components/AppShell";
import { DisclaimerFooter } from "../components/DisclaimerFooter";
import { Mascot } from "../components/Mascot";
import {
  ScanIcon,
  AlertIcon,
  CameraIcon,
  DropletIcon,
  InfoIcon,
  ImageIcon,
} from "../components/Icons";
import { ProgressModal } from "../components/ProgressModal";
import { useScan } from "../scanContext";
import { consumeScanMissingNotice } from "../scanMissing";
import { prepareForUpload, TooSmallError, loadImage } from "../image";
import { callExtract, callExtractText } from "../types";
import type { ExtractResponse } from "../types";
import { useBreakpoint } from "../hooks/useBreakpoint";

type Phase =
  | { kind: "idle" }
  | { kind: "tooSmall"; width: number; height: number; file: File; previewUrl: string }
  | { kind: "uploading"; previewUrl: string; step: 0 | 1 | 2; original: { width: number; height: number } }
  | { kind: "pasting" }
  | { kind: "readingText" } // pasted-list request in flight (modal)
  | { kind: "error"; message: string };

export function Scan() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const bp = useBreakpoint();
  const { setState } = useScan();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  // photo the scan context takes ownership of on success
  const activePhotoRef = useRef<string | null>(null);
  const activeSizeRef = useRef<{ width: number; height: number } | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [pastedText, setPastedText] = useState("");
  const [dragOver, setDragOver] = useState(false);
  // in-flight guard: true from the moment a request starts until it
  // settles; prevents double submits and double file picks
  const busyRef = useRef(false);
  // one-time notice when Review/Result redirected here because the
  // in-memory scan state was missing (direct load or refresh)
  const showMissingNotice = useState(() => consumeScanMissingNotice())[0];

  // release the preview object URL whenever the phase leaves it, and
  // release the in-flight guard when landing in a resting phase
  const setPhaseReleasing = useCallback((next: Phase) => {
    const keepsUrl =
      (next.kind === "tooSmall" || next.kind === "uploading") && next.previewUrl;
    if (previewUrlRef.current && previewUrlRef.current !== keepsUrl) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (keepsUrl) previewUrlRef.current = keepsUrl;
    // resting phases: no request in flight any more (the paste form
    // counts - a cancel returns there with the request aborted)
    if (
      next.kind === "idle" ||
      next.kind === "error" ||
      next.kind === "tooSmall" ||
      next.kind === "pasting"
    ) {
      busyRef.current = false;
    }
    setPhase(next);
  }, []);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    []
  );

  // paste an image from the clipboard (desktop)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (phase.kind !== "idle") return;
      const file = Array.from(e.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith("image/")
      );
      if (file) void onFileChosen(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const applyResult = (result: ExtractResponse) => {
    setState({
      extract: result,
      edited: false,
      confirmedIngredients: result.ingredients,
      confirmed: false,
      photoUrl: activePhotoRef.current,
      photoSize: activeSizeRef.current,
      analysis: null,
    });
    // ownership of the URL transfers to the scan context
    previewUrlRef.current = null;
    navigate("/review");
  };

  const startExtraction = async (
    prepared: { dataUrl: string; width: number; height: number },
    previewUrl: string,
    original: { width: number; height: number }
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    activePhotoRef.current = previewUrl;
    activeSizeRef.current = original;

    // stage 0: uploading + reading
    setPhaseReleasing({ kind: "uploading", previewUrl, step: 0, original });

    const setStep = (step: 0 | 1 | 2) =>
      setPhase((p) => (p.kind === "uploading" ? { ...p, step } : p));

    // Reader A (structured) finishes -> checking; both readers requested
    // in parallel on the server, so approximate: A returns sooner than
    // the reconciled response. Advance stage 1 after 2.5s of stage 0 if
    // still waiting, then stage 2 when the response lands.
    const advance = setTimeout(() => setStep(1), 2500);

    try {
      const result: ExtractResponse = await callExtract(
        {
          image: prepared.dataUrl,
          lang,
          imageMeta: { width: prepared.width, height: prepared.height },
        },
        controller.signal
      );
      clearTimeout(advance);
      setStep(2);
      // let the final tick draw before navigating
      await new Promise((r) => setTimeout(r, 350));
      applyResult(result);
    } catch (err) {
      clearTimeout(advance);
      if ((err as Error).name === "AbortError") {
        activePhotoRef.current = null;
        activeSizeRef.current = null;
        setPhaseReleasing({ kind: "idle" });
        return;
      }
      setPhaseReleasing({
        kind: "error",
        message: (err as Error).message.includes("read")
          ? t("scan.errorRetry")
          : t("scan.errorGeneric"),
      });
    } finally {
      abortRef.current = null;
    }
  };

  const onFileChosen = async (file: File) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const img = await loadImage(file);
      const previewUrl = URL.createObjectURL(file);
      const original = { width: img.naturalWidth, height: img.naturalHeight };
      try {
        const prepared = await prepareForUpload(file);
        await startExtraction(prepared, previewUrl, original);
      } catch (err) {
        if (err instanceof TooSmallError) {
          setPhaseReleasing({
            kind: "tooSmall",
            width: err.width,
            height: err.height,
            file,
            previewUrl,
          });
        } else {
          setPhaseReleasing({ kind: "error", message: t("scan.errorGeneric") });
        }
      }
    } catch {
      setPhaseReleasing({ kind: "error", message: t("scan.errorGeneric") });
    }
  };

  const useAnyway = async () => {
    if (phase.kind !== "tooSmall") return;
    try {
      const prepared = await prepareForUpload(phase.file, true);
      await startExtraction(
        prepared,
        phase.previewUrl,
        { width: phase.width, height: phase.height }
      );
    } catch {
      setPhaseReleasing({ kind: "error", message: t("scan.errorGeneric") });
    }
  };

  const submitPasted = async () => {
    if (pastedText.trim().length < 3) return;
    if (busyRef.current) return; // a request is already in flight
    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ kind: "readingText" });
    try {
      const result = await callExtractText({ text: pastedText, lang }, controller.signal);
      applyResult(result);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setPhaseReleasing({ kind: "pasting" });
        return;
      }
      setPhaseReleasing({
        kind: "error",
        message: (err as Error).message.includes("read")
          ? t("scan.errorRetry")
          : t("scan.errorGeneric"),
      });
    } finally {
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    activePhotoRef.current = null;
    activeSizeRef.current = null;
    // return to the paste box with the text still filled in
    setPhaseReleasing({ kind: "pasting" });
  };

  const isTouch =
    typeof window !== "undefined" &&
    window.matchMedia?.("(hover: none) and (pointer: coarse)").matches;

  // shared progress modal shown while a request runs (photo reading
  // and pasted-text reading). Photo mode keeps the preview image
  // inside the modal; text mode shows a short reading line.
  const progressModal = (steps: { label: string; active: boolean; done: boolean }[], progress: number, onCancel: () => void, children?: ReactNode) => (
    <ProgressModal
      title={t("scan.analysingTitle")}
      steps={steps}
      progress={progress}
      onCancel={onCancel}
      cancelLabel={t("scan.cancel")}
    >
      {children}
    </ProgressModal>
  );

  const uploadSteps = (step: 0 | 1 | 2) => [
    { label: t("scan.progress.reading"), active: step === 0, done: step > 0 },
    { label: t("scan.progress.checking"), active: step === 1, done: step > 1 },
    { label: t("scan.progress.preparing"), active: step === 2, done: false },
  ];

  const guidanceCard = (
    <div className="card" style={{ textAlign: "center" }}>
      <div className="mascot-spot" style={{ padding: "4px 0" }}>
        <Mascot size={84} expression="happy" idle />
      </div>
      <p style={{ fontWeight: 600, margin: "0 0 4px", fontSize: "0.95rem" }}>
        {t("scan.guidance")}
      </p>
      <p className="muted" style={{ margin: 0 }}>
        {t("scan.guidanceSub")}
      </p>
    </div>
  );

  return (
    <AppShell>
      <div className="app-shell">
        <h1 className="rise-in">{t("scan.title")}</h1>

        {showMissingNotice && (
          <div className="info-note" role="status">
            <InfoIcon size={20} />
            <span>{t("scan.missingNotice")}</span>
          </div>
        )}

        {phase.kind === "idle" && (
          <div className={bp === "desktop" ? "layout-2col layout-2col--scan" : "stack"}>
            <div className="stack" style={{ gap: "14px" }}>
              {/*
                Two labelled photo inputs:
                - camera (touch only): capture="environment"
                - upload (every device): no capture, opens the gallery
                Both feed the same flow (size check, preview, extraction).
              */}
              {isTouch && (
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden-input"
                  aria-hidden="true"
                  tabIndex={-1}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void onFileChosen(file);
                  }}
                />
              )}
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                className="hidden-input"
                aria-hidden="true"
                tabIndex={-1}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void onFileChosen(file);
                }}
              />

              {bp === "desktop" ? (
                <div
                  className={`drop-zone${dragOver ? " drop-zone--over" : ""} rise-in`}
                  role="button"
                  tabIndex={0}
                  aria-label={t("scan.dropZone")}
                  onClick={() => uploadInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      uploadInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = Array.from(e.dataTransfer.files).find((f) =>
                      f.type.startsWith("image/")
                    );
                    if (file) void onFileChosen(file);
                  }}
                >
                  <span className="drop-icon">
                    <ScanIcon size={40} />
                  </span>
                  <p style={{ fontWeight: 600, margin: 0 }}>{t("scan.dropZone")}</p>
                  <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
                    {t("scan.dropHint")}
                  </p>
                  <button
                    type="button"
                    className="btn btn--secondary btn--small"
                    onClick={(e) => {
                      e.stopPropagation();
                      uploadInputRef.current?.click();
                    }}
                  >
                    <ImageIcon size={18} />
                    {t("scan.uploadPhoto")}
                  </button>
                </div>
              ) : (
                <div className="photo-buttons rise-in">
                  {isTouch && (
                    <button
                      type="button"
                      className="btn btn--primary photo-btn"
                      onClick={() => cameraInputRef.current?.click()}
                    >
                      <CameraIcon size={24} />
                      {t("scan.takePhoto")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn ${isTouch ? "btn--secondary" : "btn--primary"} photo-btn`}
                    onClick={() => uploadInputRef.current?.click()}
                  >
                    <ImageIcon size={24} />
                    {t("scan.uploadPhoto")}
                  </button>
                </div>
              )}

              <button
                type="button"
                className="btn btn--secondary btn--block rise-in"
                onClick={() => setPhase({ kind: "pasting" })}
              >
                {t("scan.pasteInstead")}
              </button>
            </div>
            {guidanceCard}
          </div>
        )}

        {phase.kind === "tooSmall" && (
          <div className="card" style={{ border: "1.5px solid #d9a441" }}>
            <div className="stack" style={{ gap: "12px" }}>
              <div className="preview-frame">
                <img src={phase.previewUrl} alt={t("scan.previewAlt")} />
                <span className="preview-size-chip">
                  {phase.width} × {phase.height}
                </span>
              </div>
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                <span style={{ color: "#8a6216", flexShrink: 0 }}>
                  <AlertIcon size={26} />
                </span>
                <p style={{ margin: 0, fontWeight: 600 }}>{t("scan.tooSmall")}</p>
              </div>
              <div className="row" style={{ display: "flex", gap: "10px" }}>
                <button type="button" className="btn btn--secondary btn--small" onClick={() => setPhaseReleasing({ kind: "idle" })}>
                  {t("scan.retake")}
                </button>
                <button type="button" className="btn btn--primary btn--small" onClick={() => void useAnyway()}>
                  {t("scan.useAnyway")}
                </button>
              </div>
            </div>
          </div>
        )}

        {phase.kind === "uploading" &&
          progressModal(
            uploadSteps(phase.step),
            (phase.step + 1) * 33,
            cancel,
            <div className="preview-frame">
              <img src={phase.previewUrl} alt={t("scan.previewAlt")} />
              {phase.original && (
                <span className="preview-size-chip">
                  {phase.original.width} × {phase.original.height}
                </span>
              )}
            </div>
          )}

        {phase.kind === "readingText" &&
          progressModal(
            [
              { label: t("scan.readingList"), active: true, done: false },
            ],
            50,
            cancel
          )}

        {phase.kind === "pasting" && (
          <div className="card rise-in">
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
          <div className="card" style={{ border: "1.5px solid #c76a6a" }}>
            <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
              <span style={{ color: "#9b3737", flexShrink: 0 }}>
                <AlertIcon size={26} />
              </span>
              <div className="stack" style={{ gap: "10px", flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 600 }}>{phase.message}</p>
                <button type="button" className="btn btn--secondary btn--small" onClick={() => setPhaseReleasing({ kind: "idle" })}>
                  <DropletIcon size={16} />
                  {t("scan.errorRetryAction")}
                </button>
              </div>
            </div>
          </div>
        )}

        <DisclaimerFooter />
      </div>
    </AppShell>
  );
}
