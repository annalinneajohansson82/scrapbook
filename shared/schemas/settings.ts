import { z } from "zod";
import { LibraryItemSchema } from "./library";

export const SettingsSchema = z.object({
  inboxFolderPath: z.string().nullable(),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const UpdateSettingsSchema = z.object({
  inboxFolderPath: z.string().trim().nullable(),
});
export type UpdateSettingsInput = z.infer<typeof UpdateSettingsSchema>;

export const InboxSyncResultSchema = z.object({
  imported: z.array(LibraryItemSchema),
  skipped: z.array(
    z.object({
      filename: z.string(),
      reason: z.string(),
    }),
  ),
  errors: z.array(
    z.object({
      filename: z.string(),
      error: z.string(),
    }),
  ),
});
export type InboxSyncResult = z.infer<typeof InboxSyncResultSchema>;
