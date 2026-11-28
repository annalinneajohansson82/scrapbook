import type { DatabaseSync } from "node:sqlite";
import { SettingsSchema, type Settings } from "../../shared/schemas";

const INBOX_FOLDER_KEY = "inboxFolderPath";

interface SettingRow {
  key: string;
  value: string;
  updated_at: string;
}

export function createSettingsRepo(db: DatabaseSync) {
  return {
    getSettings(): Settings {
      const row = db
        .prepare(`SELECT key, value, updated_at FROM settings WHERE key = ?`)
        .get(INBOX_FOLDER_KEY) as unknown as SettingRow | undefined;

      const inboxFolderPath = row?.value?.trim() ? row.value : null;
      return SettingsSchema.parse({ inboxFolderPath });
    },

    setInboxFolderPath(inboxFolderPath: string | null): Settings {
      const normalized = inboxFolderPath?.trim() ? inboxFolderPath.trim() : null;
      const now = new Date().toISOString();

      if (normalized === null) {
        db.prepare(`DELETE FROM settings WHERE key = ?`).run(INBOX_FOLDER_KEY);
      } else {
        db.prepare(
          `INSERT INTO settings (key, value, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET
             value = excluded.value,
             updated_at = excluded.updated_at`,
        ).run(INBOX_FOLDER_KEY, normalized, now);
      }

      return SettingsSchema.parse({ inboxFolderPath: normalized });
    },
  };
}

export type SettingsRepo = ReturnType<typeof createSettingsRepo>;
