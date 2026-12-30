import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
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
  Upload,
} from "lucide-react";
import {
  brandingItems,
  listBranding,
  loadBranding,
  uploadBranding,
  saveBrandingCover,
  downloadBranding,
  shareBranding,
  type BrandingKey,
  type BrandingMetadata,
} from "../lib/branding";
import "./branding.css";

const importPdfPreview = () => import("./BrandingPdfPreview");
const PdfPreview = lazy(importPdfPreview);
const icons = {
  manual: BookOpen,
  brochure: BriefcaseBusiness,
  cv: FileText,
  firma: PenLine,
  logo: Image,
};
const zoomLevels = [1, 1.25, 1.5, 2, 2.5, 3];

function describeFile(file: BrandingMetadata) {
  const preset = brandingItems.find((item) => item.key === file.file_key);
  return {
    key: file.file_key,
    title: preset?.title ?? file.filename.replace(/\.[^.]+$/, ""),
    description: preset?.description ?? "Documento de branding",
    format:
      file.mime_type === "application/pdf"
        ? "PDF"
        : file.mime_type.split("/")[1].toUpperCase(),
    Icon: preset
      ? icons[preset.key]
      : file.mime_type === "application/pdf"
        ? FileText
        : Image,
  };
}

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB"
    : Math.max(1, Math.round(bytes / 1024)) + " KB";
}

function ImagePreview({ file, zoom }: { file: File; zoom: number }) {
  const [url, setUrl] = useState("");
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () =>
      setSpace({
        width: Math.max(1, element.clientWidth - 24),
        height: Math.max(1, element.clientHeight - 24),
      });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  const scale =
    natural.width && natural.height
      ? Math.min(space.width / natural.width, space.height / natural.height) *
        zoom
      : 0;
  return (
    <div className="branding-viewer-scroll image-scroll" ref={scroller}>
      <div className="branding-pdf-canvas">
        {url && (
          <img
            src={url}
            alt={file.name}
            onLoad={(event) =>
              setNatural({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            style={
              scale
                ? {
                    width: Math.floor(natural.width * scale),
                    height: Math.floor(natural.height * scale),
                  }
                : { visibility: "hidden" }
            }
          />
        )}
      </div>
    </div>
  );
}

function BrandingViewer({
  meta,
  getFile,
  onCover,
  onClose,
}: {
  meta: BrandingMetadata;
  getFile: (meta: BrandingMetadata) => Promise<File>;
  onCover: (key: string, cover: { cover: string; cover_pages: number }) => void;
  onClose: () => void;
}) {
  const item = describeFile(meta);
  const coverUrl = meta.cover
    ? "data:image/jpeg;base64," + meta.cover
    : undefined;
  const coverAttempted = useRef(false);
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
    void getFile(meta)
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
  }, [
    meta.file_key,
    meta.filename,
    meta.mime_type,
    meta.size_bytes,
    getFile,
    retry,
  ]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);

  const captureCover = useCallback(
    (canvas: HTMLCanvasElement, pages: number) => {
      if (!file || meta.cover || coverAttempted.current) return;
      coverAttempted.current = true;
      void saveBrandingCover(meta, file, canvas, pages)
        .then((cover) => {
          if (cover) onCover(meta.file_key, cover);
          else coverAttempted.current = false;
        })
        .catch(() => {
          coverAttempted.current = false;
        });
    },
    [file, meta, onCover],
  );

  const fastPreview = coverUrl ? (
    <>
      <div className="branding-pdf-pages">
        <span>Página 1 de {meta.cover_pages ?? "…"}</span>
      </div>
      <div className="branding-viewer-scroll branding-cover-stage">
        <img
          className="branding-quick-cover"
          src={coverUrl}
          alt="Vista previa de la primera página"
        />
        <p className="branding-render-status">Preparando archivo original…</p>
      </div>
    </>
  ) : null;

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
        {loading &&
          (fastPreview || (
            <div className="branding-empty" role="status">
              Cargando documento…
            </div>
          ))}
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
              fallback={
                fastPreview || (
                  <div className="branding-empty">Preparando PDF…</div>
                )
              }
            >
              <PdfPreview
                file={file}
                zoom={zoomLevels[zoomIndex]}
                coverUrl={coverUrl}
                coverPages={meta.cover_pages}
                onCover={captureCover}
              />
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
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState("");
  const [uploadError, setUploadError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const cache = useRef(new Map<string, Promise<File>>());
  const lifetime = useRef<AbortController | null>(null);
  const active = files.find((file) => file.file_key === selected);

  const getFile = useCallback((meta: BrandingMetadata) => {
    const existing = cache.current.get(meta.file_key);
    if (existing) return existing;
    const request = loadBranding(meta, lifetime.current?.signal);
    cache.current.set(meta.file_key, request);
    // Keep the five standard documents and recently opened uploads in memory.
    if (cache.current.size > 9) {
      const old = Array.from(cache.current.keys()).find(
        (key) =>
          key !== meta.file_key &&
          !brandingItems.some((item) => item.key === key),
      );
      if (old) cache.current.delete(old);
    }
    void request.catch(() => {
      if (cache.current.get(meta.file_key) === request)
        cache.current.delete(meta.file_key);
    });
    return request;
  }, []);

  const updateCover = useCallback(
    (key: string, cover: { cover: string; cover_pages: number }) => {
      setFiles((current) =>
        current.map((file) =>
          file.file_key === key ? { ...file, ...cover } : file,
        ),
      );
    },
    [],
  );

  async function addFile(file: File) {
    setUploading(true);
    setUploadError("");
    setUploadFeedback("");
    try {
      const meta = await uploadBranding(file);
      cache.current.set(
        meta.file_key,
        Promise.resolve(
          new File([file], meta.filename, { type: meta.mime_type }),
        ),
      );
      setFiles((current) => [...current, meta]);
      setUploadFeedback("Archivo guardado.");
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "No se pudo subir el archivo.",
      );
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    setLoading(true);
    setError("");
    void listBranding(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        const ordered = [...rows].sort((a, b) => {
          const rank = (key: string) => {
            const index = brandingItems.findIndex((item) => item.key === key);
            return index < 0 ? brandingItems.length : index;
          };
          return rank(a.file_key) - rank(b.file_key);
        });
        setFiles(ordered);
        // Warm the PDF module and the five established assets as soon as the library opens.
        if (ordered.some((file) => file.mime_type === "application/pdf")) {
          void importPdfPreview().catch(() => {});
        }
        for (const meta of ordered.filter((file) =>
          brandingItems.some((item) => item.key === file.file_key),
        )) {
          void getFile(meta).catch(() => {});
        }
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
    return () => {
      controller.abort();
      cache.current.clear();
    };
  }, [retry, getFile]);

  return (
    <section className="branding-library">
      <header className="page-head branding-head">
        <div>
          <h1>Mi branding</h1>
          <p>Accede a tus documentos y compártelos cuando los necesites.</p>
        </div>
        <div className="branding-upload">
          <input
            ref={fileInput}
            type="file"
            hidden
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            aria-label="Seleccionar archivo de branding"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void addFile(file);
            }}
          />
          <button
            type="button"
            className="button primary"
            disabled={uploading || loading || !!error}
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={17} />{" "}
            {uploading ? "Subiendo archivo…" : "Subir archivo"}
          </button>
          <small>PDF, PNG, JPG o WEBP · Hasta 8 MB</small>
        </div>
      </header>
      {uploadFeedback && (
        <p className="branding-feedback" role="status">
          {uploadFeedback}
        </p>
      )}
      {uploadError && (
        <p className="branding-feedback" role="alert">
          {uploadError}
        </p>
      )}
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
        {files.map((meta) => {
          const item = describeFile(meta);
          const Icon = item.Icon;
          return (
            <button
              key={item.key}
              type="button"
              className="panel branding-file-card"
              disabled={loading}
              onPointerEnter={() => void getFile(meta).catch(() => {})}
              onFocus={() => void getFile(meta).catch(() => {})}
              onClick={() => setSelected(item.key)}
              aria-label={"Previsualizar " + item.title}
            >
              <span className="branding-file-symbol">
                <Icon size={25} />
              </span>
              <span className="branding-file-copy">
                <strong>{item.title}</strong>
                <span>{item.description}</span>
                <small>
                  {item.format} · {formatSize(meta.size_bytes)}
                </small>
              </span>
              <Eye size={19} className="branding-file-eye" />
            </button>
          );
        })}
      </div>
      {!loading && !error && !files.length && (
        <p className="branding-feedback">Sube tu primer documento.</p>
      )}
      {active && (
        <BrandingViewer
          key={active.file_key}
          meta={active}
          getFile={getFile}
          onCover={updateCover}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
