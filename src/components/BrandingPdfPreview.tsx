import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type PDFDocumentLoadingTask,
  type RenderTask,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

export default function BrandingPdfPreview({
  file,
  zoom,
  coverUrl,
  coverPages,
  onCover,
}: {
  file: File;
  zoom: number;
  coverUrl?: string;
  coverPages?: number | null;
  onCover: (canvas: HTMLCanvasElement, pages: number) => void;
}) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const [error, setError] = useState("");
  const [rendering, setRendering] = useState(true);
  const [hasCanvas, setHasCanvas] = useState(false);
  const coverCallback = useRef(onCover);
  coverCallback.current = onCover;
  const scroller = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let task: PDFDocumentLoadingTask | undefined;
    setDocument(null);
    setHasCanvas(false);
    setPage(1);
    setError("");
    setRendering(true);
    void file
      .arrayBuffer()
      .then(async (buffer) => {
        if (disposed) return;
        task = getDocument({
          data: new Uint8Array(buffer),
          useSystemFonts: true,
          useWasm: false,
        });
        const result = await task.promise;
        if (!disposed) setDocument(result);
      })
      .catch(() => {
        if (!disposed) {
          setError(
            "No se pudo abrir el PDF. Puedes descargar el archivo original.",
          );
          setRendering(false);
        }
      });
    return () => {
      disposed = true;
      if (task) void task.destroy().catch(() => {});
    };
  }, [file]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => {
      const width = Math.max(1, element.clientWidth - 24);
      const height = Math.max(1, element.clientHeight - 24);
      setSpace((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!document || !space.width || !space.height) return;
    let disposed = false;
    let render: RenderTask | undefined;
    setRendering(true);
    setError("");
    void document
      .getPage(page)
      .then(async (pdfPage) => {
        if (disposed) return;
        const original = pdfPage.getViewport({ scale: 1 });
        const fitScale = Math.min(
          space.width / original.width,
          space.height / original.height,
        );
        const displayScale = fitScale * zoom;
        const display = pdfPage.getViewport({ scale: displayScale });
        const pixelScale = Math.min(
          window.devicePixelRatio || 1,
          2,
          4096 / display.width,
          4096 / display.height,
          Math.sqrt(10000000 / (display.width * display.height)),
        );
        const viewport = pdfPage.getViewport({
          scale: displayScale * pixelScale,
        });
        const canvas = window.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = Math.floor(display.width) + "px";
        canvas.style.height = Math.floor(display.height) + "px";
        canvas.setAttribute("aria-label", "Página " + page + " del documento");
        render = pdfPage.render({ canvas, viewport });
        await render.promise;
        if (!disposed) {
          view.current?.replaceChildren(canvas);
          scroller.current?.scrollTo({ top: 0, left: 0 });
          setRendering(false);
          setHasCanvas(true);
          if (page === 1) coverCallback.current(canvas, document.numPages);
        }
      })
      .catch(() => {
        if (!disposed) {
          setError("No se pudo mostrar esta página.");
          setRendering(false);
        }
      });
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [document, page, space, zoom]);

  return (
    <>
      <div className="branding-pdf-pages" aria-label="Páginas del documento">
        <button
          type="button"
          className="icon-button"
          aria-label="Página anterior"
          onClick={() => setPage((p) => p - 1)}
          disabled={!document || page <= 1}
        >
          <ChevronLeft size={20} />
        </button>
        <span>
          Página {page} de {document?.numPages ?? coverPages ?? "…"}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Página siguiente"
          onClick={() => setPage((p) => p + 1)}
          disabled={!document || page >= document.numPages}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div
        className="branding-viewer-scroll"
        ref={scroller}
        aria-busy={rendering}
      >
        {rendering && (
          <p className="branding-render-status" role="status">
            Cargando página…
          </p>
        )}
        {error && (
          <p className="branding-render-status" role="alert">
            {error}
          </p>
        )}
        {!hasCanvas && coverUrl && (
          <img
            className="branding-quick-cover"
            src={coverUrl}
            alt="Vista previa de la primera página"
          />
        )}
        <div className="branding-pdf-canvas" ref={view} />
      </div>
    </>
  );
}
