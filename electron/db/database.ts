import { NotesSearch } from "@electron/db/fts";
import { Migrations } from "@electron/db/migration";
import { Transactions } from "@electron/db/transactions";
import { mainLogger } from "@electron/handler/permission-handler";
import { validation } from "@electron/ipc/ipc-validation";
import { AppBackendError, AppErrorCode } from "@shared/errors";
import { DbContentCodec } from "@shared/schemas/editor-schema";
import {
  BoolSchema,
  CreateTransactionSchema,
  DbBoolCodec,
  IdsSchema,
  ImageRowSchema,
  LinksSchema,
  NoteListItemFromDB,
  NoteSchema,
  RelatedNotesSchema,
  TagSchema,
  TagsSchema,
  TaskWithNoteRowSchema,
  TitleAndIdSchema,
  type BoolDb,
  type DbCreateArgs,
  type DbUpdateArgs,
  type Id,
  type ImageRow,
  type Link,
  type LinkRow,
  type Note,
  type NoteListItem,
  type NoteRow,
  type RelatedNotes,
  type Tag,
  type TagRow,
  type TaskWithNote,
  type TaskWithNoteRow,
} from "@shared/schemas/note-schema";
import {
  DbWindowBoundsCodec,
  StoreFromDbSchema,
  StoreRowSchema,
  type AppSettings,
  type StoreRow,
} from "@shared/schemas/store-schema";
import { app } from "electron";
import { backup, DatabaseSync, type StatementSync } from "node:sqlite";
import path from "path";
import z from "zod";

class AppDB {
  private db: DatabaseSync | undefined;
  private dbPath: string;
  public transactions: Transactions | undefined;
  public search: NotesSearch | undefined;
  public migrations: Migrations | undefined;
  private getAllNotesStmt!: StatementSync;
  private getAllBackupStmt!: StatementSync;
  private getNoteByIdStmt!: StatementSync;
  private getManyNotesByIdStmt!: StatementSync;
  private getAllTagsStmt!: StatementSync;
  private getAllLinksStmt!: StatementSync;
  private getTagsByIdStmt!: StatementSync;
  private getLinksByIdStmt!: StatementSync;
  private getManyTagsStmt!: StatementSync;
  private getManyLinksStmt!: StatementSync;
  private getImagesStmt!: StatementSync;
  private getAllImagesStmt!: StatementSync;
  private checkForExistenceStmt!: StatementSync;
  private togglePinStmt!: StatementSync;
  private toggleManyPinStmt!: StatementSync;
  private updateStoreStmt!: StatementSync;
  private getAllSettingsStmt!: StatementSync;
  private getRelatedNotesStmt!: StatementSync;
  private getTagSuggestionStmt!: StatementSync;
  private getNotesWithImagesStmt!: StatementSync;
  private checkForNotesStmt!: StatementSync;
  private getAllTasksStmt!: StatementSync;
  private getManyTasksStmt!: StatementSync;
  private getTasksByIdStmt!: StatementSync;
  constructor() {
    this.dbPath = path.join(app.getPath("userData"), "app.db");
  }

  public open(): DatabaseSync {
    if (this.db) return this.db;
    const db = new DatabaseSync(this.dbPath, {
      open: true,
      readOnly: false,
    });
    try {
      this.db = db;
      this.execPragma("journal_mode = WAL", db);
      this.execPragma("foreign_keys = ON", db);
      this.execPragma("busy_timeout = 5000", db);
      this.execPragma("synchronous = NORMAL", db);
      this.execPragma("cache_size = -32000", db);
      const integrity = this.queryPragma<{ quick_check: string }>("quick_check", db);
      if (integrity?.quick_check !== "ok") {
        throw new AppBackendError(AppErrorCode.DBError);
      }
      this.createTables(db);
      this.migrations = new Migrations(db);
      this.migrations.init();
      this.createIndexes(db);
      this.search = new NotesSearch(db);
      this.search.init();
      this.transactions = new Transactions(db);
      this.transactions.init();
      this.prepareStmts(db);
      return db;
    } catch (error) {
      mainLogger.appError("[Database Error]: Failed to open db", error);
      db.close();
      this.db = undefined;
      this.search = undefined;
      this.transactions = undefined;
      throw error;
    }
  }

  private prepareStmts(db: DatabaseSync) {
    this.getAllNotesStmt = db.prepare(`
      SELECT id, title, pinned, snippet, created_at, updated_at
      FROM notes 
      ORDER BY created_at DESC`);
    this.getAllBackupStmt = db.prepare(`
      SELECT * 
      FROM notes 
      ORDER BY created_at DESC
      `);
    this.getNoteByIdStmt = db.prepare(`
      SELECT * 
      FROM notes 
      WHERE id = $id
    `);
    this.getManyNotesByIdStmt = db.prepare(`
      SELECT * 
      FROM notes 
      WHERE id IN (SELECT value FROM json_each($ids))
    `);
    this.getAllTagsStmt = db.prepare(`
      SELECT note_id, tag_name 
      FROM note_tags
    `);
    this.getAllLinksStmt = db.prepare(`
      SELECT source_id, target_id 
      FROM note_links`);
    this.getTagsByIdStmt = db.prepare(
      `SELECT tag_name 
      FROM note_tags 
      WHERE note_id = $id`,
    );
    this.getLinksByIdStmt = db.prepare(`
      SELECT target_id AS id, 'out' AS dir 
      FROM note_links 
      WHERE source_id = $id 
      UNION ALL 
      SELECT source_id AS id, 'in' AS dir 
      FROM note_links 
      WHERE target_id = $id
      `);
    this.getManyTagsStmt = db.prepare(`
      SELECT note_id, tag_name 
      FROM note_tags
      WHERE note_id IN  (SELECT value FROM json_each($ids))
      `);
    this.getManyLinksStmt = db.prepare(`
      SELECT source_id, target_id
      FROM note_links
      WHERE source_id IN (SELECT value FROM json_each($ids))
      OR target_id IN (SELECT value FROM json_each($ids))
      `);
    this.togglePinStmt = db.prepare(`
      UPDATE notes 
      SET pinned = NOT pinned, updated_at = $updated_at
      WHERE id = $id RETURNING pinned
    `);
    this.toggleManyPinStmt = db.prepare(`
      UPDATE notes
      SET pinned = NOT pinned, updated_at = $updated_at
      WHERE id IN (SELECT value FROM json_each($ids))
      RETURNING id
      `);
    this.getImagesStmt = db.prepare(`
      SELECT note_id, image_hash
      FROM note_images
      WHERE note_id = $note_id
    `);
    this.getAllImagesStmt = db.prepare(`
      SELECT DISTINCT image_hash
      FROM note_images
    `);
    this.checkForExistenceStmt = db.prepare(`
      SELECT 1 
      FROM note_images 
      WHERE image_hash = $image_hash
      LIMIT 1  
    `);
    this.getRelatedNotesStmt = db.prepare(`
      SELECT n.id, n.title,
      COALESCE(l.link_score, 0) * 5 + COALESCE(t.tag_score, 0) AS matches
      FROM notes n
      LEFT JOIN (
        SELECT related, COUNT(*) AS link_score
        FROM (
          SELECT l2.source_id AS related
          FROM note_links l1
          JOIN note_links l2 ON l1.target_id = l2.target_id
          WHERE l1.source_id = $id AND l2.source_id != $id
          UNION ALL
          SELECT l2.target_id AS related
          FROM note_links l1
          JOIN note_links l2 ON l1.source_id = l2.source_id
          WHERE l1.target_id = $id AND l2.target_id != $id
        ) paths
        GROUP BY related
      ) l ON l.related = n.id
      LEFT JOIN (
        SELECT nt.note_id AS id, COUNT(*) AS tag_score
        FROM note_tags nt
        WHERE nt.tag_name IN (SELECT tag_name FROM note_tags WHERE note_id = $id)
          AND nt.tag_name NOT IN ('mcp', 'private')
          AND nt.note_id != $id
        GROUP BY nt.note_id
      ) t ON t.id = n.id
      WHERE n.id != $id
        AND (l.related IS NOT NULL OR t.id IS NOT NULL)
        AND n.id NOT IN (SELECT source_id FROM note_links WHERE target_id = $id)
        AND n.id NOT IN (SELECT target_id FROM note_links WHERE source_id = $id)
      ORDER BY matches DESC, n.title ASC
      LIMIT 5;
      `);
    this.getTagSuggestionStmt = db.prepare(`
      SELECT related_nt.tag_name
      FROM (
        SELECT nt.note_id, nt.tag_name
        FROM note_tags nt
        WHERE nt.note_id = $id
      ) current_nt
      JOIN note_tags same_nt
        ON same_nt.tag_name = current_nt.tag_name
      AND same_nt.note_id != current_nt.note_id
      JOIN note_tags related_nt
        ON related_nt.note_id = same_nt.note_id
      WHERE related_nt.tag_name NOT IN ('mcp', 'private') 
      AND NOT EXISTS (
        SELECT 1
        FROM note_tags own
        WHERE own.note_id = current_nt.note_id
          AND own.tag_name = related_nt.tag_name
      )
      GROUP BY related_nt.tag_name
      ORDER BY COUNT(DISTINCT related_nt.note_id) DESC, related_nt.tag_name
      LIMIT 1;
      `);
    this.getNotesWithImagesStmt = db.prepare(`
      SELECT n.id
      FROM notes n
      WHERE EXISTS (SELECT 1 FROM note_images i WHERE i.note_id = n.id)
      `);
    this.checkForNotesStmt = db.prepare(`
      SELECT id, title 
      FROM notes
      WHERE id in (SELECT value FROM json_each($ids))
      `);
    this.getAllTasksStmt = db.prepare(`
      SELECT t.note_id, t.task_id, t.task_checked,
      t.task_text, n.title AS note_title
      FROM note_tasks t
      JOIN notes n ON n.id = t.note_id
      ORDER BY
        t.task_checked ASC,
        n.updated_at DESC
    `);
    this.getManyTasksStmt = db.prepare(`
      SELECT t.note_id, t.task_id, t.task_checked, 
      t.task_text, n.title AS note_title
      FROM note_tasks t
      JOIN notes n ON n.id = t.note_id
      WHERE id in (SELECT value FROM json_each($ids))
      ORDER BY
        t.task_checked ASC,
        n.updated_at DESC
      `);
    this.getTasksByIdStmt = db.prepare(`
      SELECT t.note_id, t.task_id, t.task_checked, 
      t.task_text, n.title AS note_title
      FROM note_tasks t
      JOIN notes n ON n.id = t.note_id
      WHERE n.id = $id
      ORDER BY
        t.task_checked ASC,
        n.updated_at DESC
      `);
    this.updateStoreStmt = db.prepare(`
      UPDATE store SET
      "theme" = $theme,
      "font_family" = $font_family,
      "font_size" = $font_size,
      "line_height" = $line_height,
      "spellcheck" = $spellcheck,
      "code_theme" = $code_theme,
      "highlight" = $highlight,
      "note_item_display" = $note_item_display,
      "window_bounds" = $window_bounds,
      "active_tag" = $active_tag,
      "welcome_note_seeded" = $welcome_note_seeded
      WHERE id = 1
      `);
    this.getAllSettingsStmt = db.prepare(`
        SELECT * 
        FROM store 
        WHERE id = 1
      `);
  }
  private createTables(db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL CHECK(length(title) > 0 AND length(title) <= 50),
        content TEXT NOT NULL,
        plain_text TEXT NOT NULL,
        pinned INTEGER NOT NULL DEFAULT 0,
        snippet TEXT NOT NULL DEFAULT '' CHECK(length(snippet) <= 100),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS note_tags (
        note_id TEXT NOT NULL,
        tag_name TEXT NOT NULL,
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
        UNIQUE(note_id, tag_name)
      );
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS note_links (
        source_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        FOREIGN KEY(source_id) REFERENCES notes(id) ON DELETE CASCADE,
        FOREIGN KEY(target_id) REFERENCES notes(id) ON DELETE CASCADE,
        UNIQUE(source_id, target_id)
      )
      `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS note_images (
        note_id TEXT NOT NULL,
        image_hash TEXT NOT NULL,
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
        UNIQUE(note_id, image_hash)
        );
      `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS note_tasks (
        note_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        task_checked INTEGER NOT NULL DEFAULT 0,
        task_text TEXT NOT NULL,
        UNIQUE (note_id, task_id),
        FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
      );
      `);

    db.exec(`
    CREATE TABLE IF NOT EXISTS store (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      theme TEXT NOT NULL DEFAULT 'system',
      font_family TEXT NOT NULL DEFAULT 'system',
      font_size TEXT NOT NULL DEFAULT '18',
      line_height TEXT NOT NULL DEFAULT '1.5',
      spellcheck INTEGER NOT NULL DEFAULT 0,
      code_theme TEXT NOT NULL DEFAULT 'balanced',
      highlight TEXT NOT NULL DEFAULT 'context',
      note_item_display TEXT NOT NULL DEFAULT 'preview',
      window_bounds TEXT NOT NULL DEFAULT '{"width":1100,"height":800}',
      active_tag TEXT,
      welcome_note_seeded INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO store (id) VALUES (1);
    `);
  }

  private createIndexes(db: DatabaseSync) {
    db.exec(`
    CREATE INDEX IF NOT EXISTS idx_note_tags_tag_name ON note_tags(tag_name, note_id);
    CREATE INDEX IF NOT EXISTS idx_note_links_target_id ON note_links(target_id, source_id);
    CREATE INDEX IF NOT EXISTS idx_note_created_at ON notes(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_note_images_hash ON note_images(image_hash, note_id);
    CREATE INDEX IF NOT EXISTS idx_note_tasks_task_id ON 
    note_tasks(task_id, note_id);
    `);
  }

  private getTagMapAll(): Map<Id, Tag[]> {
    const allTags = this.getAllTagsStmt.all() as TagRow[];
    const tagMap = new Map<Id, Tag[]>();
    for (const { note_id, tag_name } of allTags) {
      const existingTags = tagMap.get(note_id) ?? [];
      existingTags.push(tag_name);
      tagMap.set(note_id, existingTags);
    }
    return tagMap;
  }

  private getTaskMapAll(): Map<Id, TaskWithNote[]> {
    const allTasks = this.getAllTasks();
    const taskMap = Map.groupBy(
      allTasks.map((t) => ({
        ...t,
        task_checked: DbBoolCodec.decode(t.task_checked),
      })),
      (t) => t.note_id,
    );
    return taskMap;
  }

  private getTaskMapMany(ids: Id[]) {
    const allTasks = this.getManyTasksStmt.all({ $ids: JSON.stringify(ids) }) as TaskWithNoteRow[];
    const taskMap = Map.groupBy(
      allTasks.map((t) => ({
        ...t,
        task_checked: DbBoolCodec.decode(t.task_checked),
      })),
      (t) => t.note_id,
    );
    return taskMap;
  }

  private getTagMapMany(ids: Id[]): Map<Id, Tag[]> {
    const manyTags = this.getManyTagsStmt.all({
      $ids: JSON.stringify(ids),
    }) as TagRow[];
    const tagMap = new Map<Id, Tag[]>();
    for (const { note_id, tag_name } of manyTags) {
      const existingTags = tagMap.get(note_id) ?? [];
      existingTags.push(tag_name);
      tagMap.set(note_id, existingTags);
    }
    return tagMap;
  }

  private getLinkMapAll(): Map<Id, Link[]> {
    const allLinks = this.getAllLinksStmt.all() as LinkRow[];
    const linkMap = new Map<Id, Link[]>();
    for (const { source_id, target_id } of allLinks) {
      if (source_id === target_id) continue;
      const sourceLinks = linkMap.get(source_id) ?? [];
      sourceLinks.push({ id: target_id, dir: "out" });
      linkMap.set(source_id, sourceLinks);
      const targetLinks = linkMap.get(target_id) ?? [];
      targetLinks.push({ id: source_id, dir: "in" });
      linkMap.set(target_id, targetLinks);
    }
    return linkMap;
  }

  private getLinkMapMany(ids: Id[]): Map<Id, Link[]> {
    const allLinks = this.getManyLinksStmt.all({
      $ids: JSON.stringify(ids),
    }) as LinkRow[];
    const requestedIds = new Set(ids);
    const linkMap = new Map<Id, Link[]>();
    for (const { source_id, target_id } of allLinks) {
      if (requestedIds.has(source_id)) {
        const sourceLinks = linkMap.get(source_id) ?? [];
        sourceLinks.push({ id: target_id, dir: "out" });
        linkMap.set(source_id, sourceLinks);
      }
      if (requestedIds.has(target_id)) {
        const targetLinks = linkMap.get(target_id) ?? [];
        targetLinks.push({ id: source_id, dir: "in" });
        linkMap.set(target_id, targetLinks);
      }
    }
    return linkMap;
  }

  public updateSettings(mergedSettings: Readonly<AppSettings>) {
    const encoded = {
      ...mergedSettings,
      spellcheck: DbBoolCodec.encode(mergedSettings.spellcheck),
      welcome_note_seeded: DbBoolCodec.encode(mergedSettings.welcome_note_seeded),
      window_bounds: DbWindowBoundsCodec.encode(mergedSettings.window_bounds),
    };
    const row = validation(StoreRowSchema, encoded);
    this.updateStoreStmt.run(row);
  }

  public getAllSettings() {
    const row = this.getAllSettingsStmt.get() as StoreRow | undefined;
    if (!row) throw new AppBackendError(AppErrorCode.DBError);
    const decoded = {
      ...row,
      spellcheck: DbBoolCodec.decode(row.spellcheck),
      welcome_note_seeded: DbBoolCodec.decode(row.welcome_note_seeded),
      window_bounds: DbWindowBoundsCodec.decode(row.window_bounds),
    };
    return validation(StoreFromDbSchema, decoded);
  }

  public create(payload: DbCreateArgs) {
    const id = crypto.randomUUID() as Id;
    const now = new Date().toISOString();
    const { tags, links, images, ...rest } = payload;
    const uniqueTags = [...new Set(tags)];
    const uniqueLinks = [...new Set(links)];
    const uniqueImages = [...new Set(images)];
    const dbPayload = {
      id,
      ...rest,
      tags: uniqueTags,
      links: uniqueLinks,
      images: uniqueImages,
      created_at: now,
      updated_at: now,
    };
    const dbContent = validation(CreateTransactionSchema, dbPayload);
    return this.getTransactions().safeCreate(dbContent);
  }

  public createMany(payloads: DbCreateArgs[]) {
    const now = new Date().toISOString();
    const dbContents = [];
    for (const payload of payloads) {
      const id = crypto.randomUUID() as Id;
      const { tags, links, images, ...rest } = payload;
      const uniqueTags = [...new Set(tags)];
      const uniqueLinks = [...new Set(links)];
      const uniqueImages = [...new Set(images)];
      const dbPayload = {
        id,
        ...rest,
        tags: uniqueTags,
        links: uniqueLinks,
        images: uniqueImages,
        created_at: now,
        updated_at: now,
      };
      dbContents.push(dbPayload);
    }
    return this.getTransactions().safeCreateMany(dbContents);
  }

  public update(payload: DbUpdateArgs) {
    const { tags, links, images, ...rest } = payload;
    const now = new Date().toISOString();
    const uniqueTags = [...new Set(tags)];
    const uniqueLinks = [...new Set(links)];
    const uniqueImages = [...new Set(images)];
    const dbPayload = {
      ...rest,
      tags: uniqueTags,
      links: uniqueLinks,
      images: uniqueImages,
      updated_at: now,
    };
    return this.getTransactions().safeUpdate(dbPayload);
  }

  public delete(id: Id) {
    return this.getTransactions().safeDelete(id);
  }

  public deleteMany(ids: Id[]) {
    return this.getTransactions().safeDeleteMany(ids);
  }

  public getAll() {
    const tagMap = this.getTagMapAll() ?? new Map();
    const linkMap = this.getLinkMapAll() ?? new Map();
    const taskMap = this.getTaskMapAll() ?? new Map();
    const results: NoteListItem[] = [];
    for (const row of this.getAllNotesStmt.iterate() as IterableIterator<NoteRow>) {
      const validatedNote = validation(NoteListItemFromDB, {
        ...row,
        pinned: DbBoolCodec.decode(row.pinned),
        tags: tagMap.get(row.id) ?? [],
        links: linkMap.get(row.id) ?? [],
        tasks: taskMap.get(row.id) ?? [],
      });
      results.push(validatedNote);
    }
    return results;
  }

  public getAllBackup() {
    const results: Note[] = [];
    const tagMap = this.getTagMapAll() ?? new Map();
    const linkMap = this.getLinkMapAll() ?? new Map();
    const taskMap = this.getTaskMapAll() ?? new Map();
    for (const row of this.getAllBackupStmt.iterate() as IterableIterator<NoteRow>) {
      const validatedNote = validation(NoteSchema, {
        ...row,
        content: DbContentCodec.decode(row.content),
        pinned: DbBoolCodec.decode(row.pinned),
        tags: tagMap.get(row.id) ?? [],
        links: linkMap.get(row.id) ?? [],
        tasks: taskMap.get(row.id) ?? [],
      });
      results.push(validatedNote);
    }
    return results;
  }

  public getById(id: Id) {
    const row = this.getNoteByIdStmt.get({ $id: id }) as NoteRow | undefined;
    if (!row) {
      throw new AppBackendError(AppErrorCode.DBError);
    }
    return validation(NoteSchema, {
      ...row,
      content: DbContentCodec.decode(row.content),
      pinned: DbBoolCodec.decode(row.pinned),
      tags: this.getTagsById(id) ?? [],
      links: this.getLinksById(id) ?? [],
      tasks: this.getTasksById(id) ?? [],
    });
  }

  public getManyById(ids: Id[]) {
    if (ids.length === 0) return [];
    const params = { $ids: JSON.stringify(ids) };
    const rows = this.getManyNotesByIdStmt.all(params) as NoteRow[];
    if (!rows) throw new AppBackendError(AppErrorCode.DBError);
    const tagMap = this.getTagMapMany(ids) ?? [];
    const linkMap = this.getLinkMapMany(ids) ?? [];
    const taskMap = this.getTaskMapMany(ids) ?? [];
    return rows.map((row) => {
      return validation(NoteSchema, {
        ...row,
        content: DbContentCodec.decode(row.content),
        pinned: DbBoolCodec.decode(row.pinned),
        tags: tagMap.get(row.id) ?? [],
        links: linkMap.get(row.id) ?? [],
        tasks: taskMap.get(row.id) ?? [],
      });
    });
  }

  public togglePin(id: Id) {
    const now = new Date().toISOString();
    const result = this.togglePinStmt.get({ $updated_at: now, $id: id }) as
      { pinned: BoolDb } | undefined;
    if (!result) {
      throw new AppBackendError(AppErrorCode.DBError);
    }
    const decoded = DbBoolCodec.decode(result.pinned);
    return validation(BoolSchema, decoded);
  }

  public toggleManyPins(ids: Id[]) {
    if (ids.length === 0) return false;
    const now = new Date().toISOString();
    const result = this.toggleManyPinStmt.all({
      $updated_at: now,
      $ids: JSON.stringify(ids),
    }) as { id: Id }[];
    const flattened = result.map((r) => r.id);
    const rows = validation(IdsSchema, flattened);
    return rows.length > 0;
  }

  public getTagsById(id: Id) {
    const rows = this.getTagsByIdStmt.all({ $id: id }) as {
      tag_name: string;
    }[];
    const tagArr = rows.map((row) => row.tag_name);
    return validation(TagsSchema, tagArr);
  }

  public getLinksById(id: Id) {
    const rows = this.getLinksByIdStmt.all({ $id: id }) as Link[];
    return validation(LinksSchema, rows);
  }

  public getTasksById(id: Id) {
    const rows = this.getTasksByIdStmt.all({ $id: id }) as TaskWithNoteRow[];
    return rows.map((t) => {
      const validated = validation(TaskWithNoteRowSchema, t);
      return {
        ...validated,
        task_checked: DbBoolCodec.decode(validated.task_checked),
      };
    });
  }

  public getAllTasks() {
    const rows = this.getAllTasksStmt.all() as TaskWithNoteRow[];
    return rows.map((r) => validation(TaskWithNoteRowSchema, r));
  }

  public getRelatedNotes(id: Id) {
    const rows = this.getRelatedNotesStmt.all({
      $id: id,
    }) as RelatedNotes[];
    return rows.map((r) => validation(RelatedNotesSchema, r));
  }

  public getSuggestedTag(id: Id) {
    const row = this.getTagSuggestionStmt.get({ $id: id }) as Pick<TagRow, "tag_name"> | undefined;
    if (!row) return undefined;
    return validation(TagSchema, row.tag_name);
  }

  public getNotesWithImages() {
    const rows = this.getNotesWithImagesStmt.all() as { id: unknown }[];
    return validation(
      IdsSchema,
      rows.map((r) => r.id),
    );
  }

  public getUsedImages(id: Id) {
    const row = this.getImagesStmt.all({
      $note_id: id,
    }) as ImageRow[];
    return row.map((r) => validation(ImageRowSchema, r).image_hash);
  }

  public getAllImages() {
    const rows = this.getAllImagesStmt.all() as Pick<ImageRow, "image_hash">[];
    const known = new Set<string>(
      rows.map((r) => validation(ImageRowSchema.omit({ note_id: true }), r).image_hash),
    );
    return known;
  }

  public checkForExistence(hash: string) {
    const row = this.checkForExistenceStmt.get({ $image_hash: hash });
    if (row !== undefined) return true;
    return false;
  }

  public checkForNotes(ids: Id[]) {
    const row = this.checkForNotesStmt.all({ $ids: JSON.stringify(ids) }) as {
      id: Id;
      title: string;
    }[];
    const valid = validation(z.array(TitleAndIdSchema), row);
    return new Map(valid.map((r) => [r.id, r.title]));
  }

  public getSearch(): NotesSearch {
    if (!this.search) {
      throw new AppBackendError(AppErrorCode.DBError);
    }
    return this.search;
  }

  private getTransactions(): Transactions {
    if (!this.transactions) {
      throw new AppBackendError(AppErrorCode.DBError);
    }
    return this.transactions;
  }

  public execPragma(name: string, db: DatabaseSync = this.getDb()) {
    const sql = name.trim().toUpperCase().startsWith("PRAGMA ") ? name : `PRAGMA ${name}`;
    db.prepare(sql).run();
  }

  private queryPragma<T extends Record<string, unknown>>(
    sql: string,
    db: DatabaseSync = this.getDb(),
  ): T | undefined {
    const command = sql.trim().toUpperCase().startsWith("PRAGMA ") ? sql : `PRAGMA ${sql}`;
    return db.prepare(command).get() as T | undefined;
  }

  public close() {
    if (!this.db) return;
    try {
      this.db.close();
    } catch (error) {
      mainLogger.appError("[Database Error]: Failed to close database connection:", error);
    } finally {
      this.db = undefined;
    }
  }

  private getDb(): DatabaseSync {
    return this.db ?? this.open();
  }

  public pathDb(): string {
    return this.dbPath;
  }

  public async backupDb(destination: string, db: DatabaseSync = this.getDb()) {
    try {
      await backup(db, destination, {
        progress: (info) => {
          mainLogger.devLog(`Backup progress: ${info.remainingPages} pages left.`);
        },
      });
    } catch (error) {
      mainLogger.appError(`[Database Error]: Failed to backup to ${destination}`, error);
      throw new AppBackendError(AppErrorCode.DBError);
    }
  }
}

export default new AppDB();
