import type {
  Board,
  BoardElement,
  CreateBoardInput,
  Placement,
  UpdateBoardInput,
} from "../../shared/schemas";

export interface BoardDetailResponse {
  board: Board;
  placements: Placement[];
  elements: BoardElement[];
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
    const res = await fetcher(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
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

    async updateBoard(id: string, input: UpdateBoardInput): Promise<Board> {
      return requestJson<Board>(`/api/v1/boards/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },

    async deleteBoard(id: string): Promise<{ deleted: true; id: string }> {
      return requestJson<{ deleted: true; id: string }>(
        `/api/v1/boards/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const defaultApiClient = createApiClient();
