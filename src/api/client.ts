import type {
  Board,
  BoardElement,
  BoardItemKind,
  BoardSnap,
  CapturePayload,
  CreateBoardElementInput,
  CreateBoardInput,
  CreateBoardSnapInput,
  CreatePlacementInput,
  InboxSyncResult,
  LibraryItem,
  LibraryListResponse,
  LibraryQuery,
  PlacementWithItem,
  Settings,
  UpdateBoardElementInput,
  UpdateBoardInput,
  UpdateLibraryItemInput,
  UpdatePlacementInput,
  UpdateSettingsInput,
} from "../../shared/schemas";

export interface CaptureResponse {
  item: LibraryItem;
  placement?: PlacementWithItem;
}

export interface BookmarkletInfo {
  origin: string;
  captureUrl: string;
  label: string;
  code: string;
}

export interface PromoteNoteResponse {
  item: LibraryItem;
  element: BoardElement;
}

export interface BoardDetailResponse {
  board: Board;
  placements: PlacementWithItem[];
  elements: BoardElement[];
  snaps: BoardSnap[];
}

export interface UpdateBoardResponse extends Board {
  elements?: BoardElement[];
  inkAdapted?: boolean;
}

export interface UploadBackgroundImageResponse {
  board: Board;
  elements: BoardElement[];
  inkAdapted: boolean;
  imageAssetKey: string;
}

export interface UploadLibraryOptions {
  title?: string;
  tags?: string[];
  boardId?: string;
  x?: number;
  y?: number;
}

export interface UploadLibraryResponse {
  item: LibraryItem;
  items: LibraryItem[];
  placements?: PlacementWithItem[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export interface ApiClientOptions {
  fetcher?: typeof fetch;
  baseUrl?: string;
}

export function createApiClient(options?: ApiClientOptions) {
  const fetcher = options?.fetcher ?? globalThis.fetch.bind(globalThis);
  const baseUrl = (options?.baseUrl ?? "").replace(/\/+$/, "");

  async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
    const res = await fetcher(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init?.body && !isFormData ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });

    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        body && typeof body === "object" && "error" in body && typeof body.error === "string"
          ? body.error
          : `Request failed with status ${res.status}`;
      throw new ApiError(res.status, msg, body);
    }

    return body as T;
  }

  return {
    async listBoards(): Promise<Board[]> {
      const data = await requestJson<{ boards: Board[] }>("/api/v1/boards");
      return data.boards;
    },

    async createBoard(input: CreateBoardInput): Promise<Board> {
      return requestJson<Board>("/api/v1/boards", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    async getBoard(id: string): Promise<BoardDetailResponse> {
      return requestJson<BoardDetailResponse>(`/api/v1/boards/${encodeURIComponent(id)}`);
    },

    async updateBoard(id: string, input: UpdateBoardInput): Promise<UpdateBoardResponse> {
      return requestJson<UpdateBoardResponse>(`/api/v1/boards/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    async uploadBoardBackgroundImage(
      id: string,
      file: File,
    ): Promise<UploadBackgroundImageResponse> {
      const form = new FormData();
      form.append("file", file);
      return requestJson<UploadBackgroundImageResponse>(
        `/api/v1/boards/${encodeURIComponent(id)}/background-image`,
        {
          method: "POST",
          body: form,
        },
      );
    },

    async deleteBoard(id: string): Promise<{ deleted: true; id: string }> {
      return requestJson<{ deleted: true; id: string }>(
        `/api/v1/boards/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
    },

    async listLibrary(query?: Partial<LibraryQuery>): Promise<LibraryListResponse> {
      const params = new URLSearchParams();
      if (query?.q) params.set("q", query.q);
      if (query?.tag) params.set("tag", query.tag);
      if (query?.cursor) params.set("cursor", query.cursor);
      if (query?.limit !== undefined) params.set("limit", String(query.limit));
      if (query?.updatedSince) params.set("updatedSince", query.updatedSince);
      const qs = params.toString();
      return requestJson<LibraryListResponse>(`/api/v1/library${qs ? `?${qs}` : ""}`);
    },

    async uploadLibraryFiles(
      files: File[],
      options?: UploadLibraryOptions,
    ): Promise<UploadLibraryResponse> {
      const form = new FormData();
      for (const file of files) {
        form.append("file", file);
      }
      if (options?.title) form.append("title", options.title);
      if (options?.tags && options.tags.length > 0) {
        form.append("tags", JSON.stringify(options.tags));
      }
      if (options?.boardId) form.append("boardId", options.boardId);
      if (options?.x !== undefined) form.append("x", String(options.x));
      if (options?.y !== undefined) form.append("y", String(options.y));

      return requestJson<UploadLibraryResponse>("/api/v1/library/upload", {
        method: "POST",
        body: form,
      });
    },

    async updateLibraryItem(
      id: string,
      input: UpdateLibraryItemInput,
    ): Promise<LibraryItem> {
      return requestJson<LibraryItem>(`/api/v1/library/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    async deleteLibraryItem(id: string): Promise<{ deleted: true; id: string }> {
      return requestJson<{ deleted: true; id: string }>(
        `/api/v1/library/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
    },

    async createPlacement(
      boardId: string,
      input: Partial<CreatePlacementInput> & { libraryItemId: string },
    ): Promise<PlacementWithItem> {
      return requestJson<PlacementWithItem>(
        `/api/v1/boards/${encodeURIComponent(boardId)}/placements`,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      );
    },

    async updatePlacement(
      id: string,
      input: UpdatePlacementInput,
    ): Promise<PlacementWithItem> {
      return requestJson<PlacementWithItem>(`/api/v1/placements/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    async deletePlacement(id: string): Promise<{ deleted: true; id: string }> {
      return requestJson<{ deleted: true; id: string }>(
        `/api/v1/placements/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
    },

    async capture(payload: CapturePayload): Promise<CaptureResponse> {
      return requestJson<CaptureResponse>("/api/v1/capture", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    async getBookmarklet(origin?: string): Promise<BookmarkletInfo> {
      const qs = origin ? `?origin=${encodeURIComponent(origin)}` : "";
      return requestJson<BookmarkletInfo>(`/api/v1/bookmarklet${qs}`);
    },

    async createElement(
      boardId: string,
      input: CreateBoardElementInput,
    ): Promise<BoardElement> {
      return requestJson<BoardElement>(
        `/api/v1/boards/${encodeURIComponent(boardId)}/elements`,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      );
    },

    async updateElement(
      id: string,
      input: UpdateBoardElementInput,
    ): Promise<BoardElement> {
      return requestJson<BoardElement>(`/api/v1/elements/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    async deleteElement(id: string): Promise<{ deleted: true; id: string }> {
      return requestJson<{ deleted: true; id: string }>(
        `/api/v1/elements/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
    },

    async createSnap(boardId: string, input: CreateBoardSnapInput): Promise<BoardSnap> {
      return requestJson<BoardSnap>(`/api/v1/boards/${encodeURIComponent(boardId)}/snaps`, {
        method: "POST",
        body: JSON.stringify(input),
      });
    },

    async deleteSnap(id: string): Promise<{ deleted: true; id: string }> {
      return requestJson<{ deleted: true; id: string }>(
        `/api/v1/snaps/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
    },

    async deleteSnapsForItem(
      boardId: string,
      kind: BoardItemKind,
      itemId: string,
    ): Promise<{ deletedCount: number }> {
      return requestJson<{ deletedCount: number }>(
        `/api/v1/boards/${encodeURIComponent(boardId)}/snaps/item/${encodeURIComponent(kind)}/${encodeURIComponent(itemId)}`,
        { method: "DELETE" },
      );
    },

    async promoteNoteElement(
      id: string,
      options?: { title?: string; tags?: string[] },
    ): Promise<PromoteNoteResponse> {
      return requestJson<PromoteNoteResponse>(
        `/api/v1/elements/${encodeURIComponent(id)}/promote`,
        {
          method: "POST",
          ...(options ? { body: JSON.stringify(options) } : {}),
        },
      );
    },

    async getSettings(): Promise<Settings> {
      return requestJson<Settings>("/api/v1/settings");
    },

    async updateSettings(input: UpdateSettingsInput): Promise<Settings> {
      return requestJson<Settings>("/api/v1/settings", {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    async syncInbox(): Promise<InboxSyncResult> {
      return requestJson<InboxSyncResult>("/api/v1/inbox/sync", {
        method: "POST",
      });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const defaultApiClient = createApiClient();
