import { useEffect, useRef } from "react";

export interface UseGlobalPasteOptions {
  disabled?: boolean;
  onPasteImageFiles: (files: File[]) => void | Promise<void>;
  onPasteUrl: (url: string) => void | Promise<void>;
  onPasteText: (text: string) => void | Promise<void>;
}

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

function isEditableElement(node: EventTarget | null): boolean {
  if (!(node instanceof HTMLElement)) return false;
  const tag = node.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (node.isContentEditable) return true;
  const editableAncestor = node.closest('[contenteditable="true"], [contenteditable=""]');
  return Boolean(editableAncestor);
}

function isSingleHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizePastedImageFile(file: File, index: number): File {
  if (file.name && file.name.trim() && file.name !== "image.png") {
    return file;
  }
  const baseMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "image/png";
  const ext = MIME_TO_EXT[baseMime] ?? "png";
  const name = file.name?.trim() || `pasted-image-${index + 1}.${ext}`;
  return new File([file], name, { type: file.type || "image/png" });
}

function extractClipboardImageFiles(clipboardData: DataTransfer): File[] {
  const collected: File[] = [];

  if (clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const f = clipboardData.files[i];
      if (f && f.type.toLowerCase().startsWith("image/")) {
        collected.push(normalizePastedImageFile(f, collected.length));
      }
    }
  }

  if (collected.length === 0 && clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item && item.kind === "file" && item.type.toLowerCase().startsWith("image/")) {
        const f = item.getAsFile();
        if (f) {
          collected.push(normalizePastedImageFile(f, collected.length));
        }
      }
    }
  }

  return collected;
}

function dataUrlToImageFile(dataUrl: string, index = 0): File | null {
  const match = /^data:(image\/[a-z0-9.+-]+)(?:;charset=[^;,]+)?(;base64)?,(.*)$/i.exec(
    dataUrl.trim(),
  );
  if (!match) return null;

  const mimeType = match[1].toLowerCase();
  const isBase64 = Boolean(match[2]);
  const payload = match[3] ?? "";

  try {
    let bytes: Uint8Array<ArrayBuffer>;
    if (isBase64) {
      const binary = atob(payload.replace(/\s+/g, ""));
      bytes = new Uint8Array(new ArrayBuffer(binary.length));
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
    } else {
      const decoded = decodeURIComponent(payload);
      const encoded = new TextEncoder().encode(decoded);
      bytes = new Uint8Array(new ArrayBuffer(encoded.byteLength));
      bytes.set(encoded);
    }

    const ext = MIME_TO_EXT[mimeType] ?? "png";
    return new File([bytes], `pasted-image-${index + 1}.${ext}`, { type: mimeType });
  } catch {
    return null;
  }
}

export type ExtractedHtmlImage =
  | { kind: "files"; files: File[] }
  | { kind: "url"; url: string };

export function extractImageFromHtml(html: string): ExtractedHtmlImage | null {
  if (!html || !/<img\b/i.test(html)) return null;

  if (typeof DOMParser === "undefined") return null;

  const doc = new DOMParser().parseFromString(html, "text/html");
  const visibleText = (doc.body?.textContent ?? "").trim();
  if (visibleText.length > 0) {
    // Rich HTML containing actual text alongside images should paste as text, not discard the text.
    return null;
  }

  const imgs = Array.from(doc.querySelectorAll("img"));
  const files: File[] = [];
  let firstHttpUrl: string | null = null;

  for (const img of imgs) {
    const src = img.getAttribute("src")?.trim();
    if (!src) continue;
    if (src.toLowerCase().startsWith("data:image/")) {
      const file = dataUrlToImageFile(src, files.length);
      if (file) files.push(file);
    } else if (!firstHttpUrl && isSingleHttpUrl(src)) {
      firstHttpUrl = src;
    }
  }

  if (files.length > 0) {
    return { kind: "files", files };
  }
  if (firstHttpUrl) {
    return { kind: "url", url: firstHttpUrl };
  }
  return null;
}

export function useGlobalPaste({
  disabled = false,
  onPasteImageFiles,
  onPasteUrl,
  onPasteText,
}: UseGlobalPasteOptions) {
  const callbacksRef = useRef({ onPasteImageFiles, onPasteUrl, onPasteText });
  callbacksRef.current = { onPasteImageFiles, onPasteUrl, onPasteText };

  useEffect(() => {
    if (disabled) return;

    function handlePaste(e: ClipboardEvent) {
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        return;
      }

      const clipboard = e.clipboardData;
      if (!clipboard) return;

      const imageFiles = extractClipboardImageFiles(clipboard);
      if (imageFiles.length > 0) {
        e.preventDefault();
        void callbacksRef.current.onPasteImageFiles(imageFiles);
        return;
      }

      const html = clipboard.getData("text/html");
      const text = clipboard.getData("text/plain");
      const trimmedText = text?.trim() ?? "";

      const htmlImage = extractImageFromHtml(html);
      if (htmlImage && (!trimmedText || isSingleHttpUrl(trimmedText))) {
        e.preventDefault();
        if (htmlImage.kind === "files") {
          void callbacksRef.current.onPasteImageFiles(htmlImage.files);
        } else {
          void callbacksRef.current.onPasteUrl(htmlImage.url);
        }
        return;
      }

      if (!trimmedText) return;

      if (isSingleHttpUrl(trimmedText)) {
        e.preventDefault();
        void callbacksRef.current.onPasteUrl(trimmedText);
        return;
      }

      e.preventDefault();
      void callbacksRef.current.onPasteText(trimmedText);
    }

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [disabled]);
}
