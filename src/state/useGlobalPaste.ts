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

      const text = clipboard.getData("text/plain");
      if (!text || !text.trim()) return;

      if (isSingleHttpUrl(text)) {
        e.preventDefault();
        void callbacksRef.current.onPasteUrl(text.trim());
        return;
      }

      e.preventDefault();
      void callbacksRef.current.onPasteText(text.trim());
    }

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [disabled]);
}
