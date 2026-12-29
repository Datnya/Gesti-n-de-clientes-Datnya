import { lazy, Suspense, useEffect, useState } from "react";
import {
  BookOpen,
  FileText,
  Image,
  PenLine,
  BriefcaseBusiness,
  Download,
  MessageCircle,
  ZoomIn,
  ZoomOut,
  X,
  Eye,
  RefreshCw,
} from "lucide-react";
import {
  brandingItems,
  listBranding,
  loadBranding,
  downloadBranding,
  shareBranding,
  type BrandingKey,
  type BrandingMetadata,
} from "../lib/branding";
import "./branding.css";

const PdfPreview = lazy(() => import("./BrandingPdfPreview"));
const icons = {
  manual: BookOpen,
  brochure: BriefcaseBusiness,
  cv: FileText,
  firma: PenLine,
  logo: Image,
};
const zoomLevels = [1, 1.25, 1.5, 2, 2.5, 3];

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB"
    : Math.max(1, Math.round(bytes / 1024)) + " KB";
}

function ImagePreview({ file, zoom }: { file: File; zoom: number }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <div className="branding-viewer-scroll image-scroll">
      {url && (
        <img src={url} alt={file.name} style={{ width: zoom * 100 + "%" }} />
      )}
    </div>
  );
}

function BrandingViewer({
  item,
  onClose,
}: {
  item: (typeof brandingItems)[number];
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [sharing, setSharing] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFile(null);
    setError("");
    setFeedback("");
    setZoomIndex(0);
    void loadBranding(item.key, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setFile(result);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo abrir el documento.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [item.key, retry]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);

  async function share() {
    if (!file || sharing) return;
    setSharing(true);
    setFeedback("");
    try {
      const result = await shareBranding(file);
      if (result === "downloaded")
        setFeedback(
          "Archivo descargado. Si deseas enviarlo por WhatsApp, adjúntalo desde Descargas.",
        );
    } catch {
      setFeedback("No se pudo compartir. Puedes descargar el archivo.");
    } finally {
      setSharing(false);
    }
  }
  return (
    <div className="branding-overlay" onClick={onClose}>
      <section
        className="branding-viewer panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="branding-viewer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="branding-viewer-head">
          <div>
            <h2 id="branding-viewer-title">{item.title}</h2>
            <p>{file?.name ?? item.format}</p>
          </div>
          <button
            type="button"
            autoFocus
            className="icon-button"
            onClick={onClose}
            aria-label="Cerrar vista previa"
          >
            <X size={22} />
          </button>
        </header>
        <div className="branding-viewer-tools">
          <div className="branding-zoom" aria-label="Ampliación">
            <button
              type="button"
              className="icon-button"
              aria-label="Reducir zoom"
              disabled={!file || zoomIndex === 0}
              onClick={() => setZoomIndex((i) => i - 1)}
            >
              <ZoomOut size={19} />
            </button>
            <button
              type="button"
              className="branding-zoom-level"
              title="Restablecer zoom"
              disabled={!file}
              onClick={() => setZoomIndex(0)}
            >
              {Math.round(zoomLevels[zoomIndex] * 100)}%
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Aumentar zoom"
              disabled={!file || zoomIndex === zoomLevels.length - 1}
              onClick={() => setZoomIndex((i) => i + 1)}
            >
              <ZoomIn size={19} />
            </button>
          </div>
          <div className="branding-file-actions">
            <button
              type="button"
              className="button subtle"
              disabled={!file}
              onClick={() => file && downloadBranding(file)}
            >
              <Download size={16} /> Descargar
            </button>
            <button
              type="button"
              className="button primary"
              disabled={!file || sharing}
              onClick={() => void share()}
            >
              <MessageCircle size={16} /> Compartir por WhatsApp
            </button>
          </div>
        </div>
        {feedback && (
          <p className="branding-feedback" role="status">
            {feedback}
          </p>
        )}
        {loading && (
          <div className="branding-empty" role="status">
            Cargando documento…
          </div>
        )}
        {error && (
          <div className="branding-empty" role="alert">
            <p>{error}</p>
            <button
              type="button"
              className="button subtle"
              onClick={() => setRetry((n) => n + 1)}
            >
              <RefreshCw size={16} /> Reintentar
            </button>
          </div>
        )}
        {file &&
          (file.type === "application/pdf" ? (
            <Suspense
              fallback={<div className="branding-empty">Preparando PDF…</div>}
            >
              <PdfPreview file={file} zoom={zoomLevels[zoomIndex]} />
            </Suspense>
          ) : (
            <ImagePreview file={file} zoom={zoomLevels[zoomIndex]} />
          ))}
      </section>
    </div>
  );
}

export default function BrandingLibrary() {
  const [files, setFiles] = useState<BrandingMetadata[]>([]);
  const [selected, setSelected] = useState<BrandingKey | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const active = brandingItems.find((item) => item.key === selected);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void listBranding(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setFiles(rows);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar tus archivos.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  return (
    <section className="branding-library">
      <header className="page-head branding-head">
        <div>
          <h1>Mi branding</h1>
          <p>Accede a tus documentos y compártelos cuando los necesites.</p>
        </div>
      </header>
      {error && (
        <div className="branding-feedback" role="alert">
          No se pudieron cargar los documentos.{" "}
          <button
            type="button"
            className="small-add"
            onClick={() => setRetry((n) => n + 1)}
          >
            Reintentar
          </button>
        </div>
      )}
      {loading && (
        <p className="branding-feedback" role="status">
          Cargando archivos…
        </p>
      )}
      <div className="branding-grid">
        {brandingItems.map((item) => {
          const meta = files.find((file) => file.file_key === item.key);
          const Icon = icons[item.key];
          return (
            <button
              key={item.key}
              type="button"
              className="panel branding-file-card"
              disabled={!meta || loading}
              onClick={() => setSelected(item.key)}
              aria-label={
                meta
                  ? "Previsualizar " + item.title
                  : item.title + " no disponible"
              }
            >
              <span className="branding-file-symbol">
                <Icon size={25} />
              </span>
              <span className="branding-file-copy">
                <strong>{item.title}</strong>
                <span>{item.description}</span>
                <small>
                  {item.format}
                  {meta
                    ? " · " + formatSize(meta.size_bytes)
                    : loading
                      ? ""
                      : " · Pendiente"}
                </small>
              </span>
              <Eye size={19} className="branding-file-eye" />
            </button>
          );
        })}
      </div>
      {active && (
        <BrandingViewer
          key={active.key}
          item={active}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
