import { existsSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { RATE_LIMIT, viewBucket, type MetricsStore, type SiteCounts, type PostCounts } from "./contract";

const schema = `
  PRAGMA busy_timeout = 3000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS views (scope TEXT PRIMARY KEY, count INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS seen (
    scope TEXT NOT NULL, visitor TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(scope, visitor, expires)
  );
  CREATE INDEX IF NOT EXISTS seen_expiry ON seen(expires);
  CREATE TABLE IF NOT EXISTS likes (post TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY(post, visitor));
  CREATE TABLE IF NOT EXISTS rate_limits (key TEXT NOT NULL, minute INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(minute, key));
`;

export class SqliteMetricsStore implements MetricsStore {
  readonly mode = "sqlite";
  private writer?: DatabaseSync;
  private reader?: DatabaseSync;
  constructor(private readonly file: string, private readonly open: (readOnly: boolean) => DatabaseSync) {}

  private read() {
    if (this.writer || this.reader) return this.writer ?? this.reader;
    if (this.file === ":memory:" || !existsSync(this.file)) return undefined;
    const db = this.open(true);
    // 另一进程可能刚创建空文件，尚未提交初始化。
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='likes'").get()) {
      db.close();
      return undefined;
    }
    this.reader = db;
    return db;
  }
  private write() {
    if (!this.writer) {
      const db = this.open(false);
      try { db.exec(schema); }
      catch (error) { db.close(); throw error; }
      this.reader?.close();
      this.reader = undefined;
      this.writer = db;
    }
    return this.writer;
  }
  private transaction<T>(operation: (db: DatabaseSync) => T): T {
    const db = this.write();
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = operation(db);
      db.exec("COMMIT");
      return value;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  readSite(): SiteCounts {
    const row = this.read()?.prepare(`SELECT
      COALESCE((SELECT count FROM views WHERE scope='site'), 0) AS totalViews,
      (SELECT COUNT(*) FROM likes) AS totalLikes`).get();
    return { totalViews: Number(row?.totalViews ?? 0), totalLikes: Number(row?.totalLikes ?? 0) };
  }
  readPost(postId: string, visitor: string): PostCounts {
    const row = this.read()?.prepare(`SELECT
      COALESCE((SELECT count FROM views WHERE scope=?), 0) AS views,
      (SELECT COUNT(*) FROM likes WHERE post=?) AS likes,
      EXISTS(SELECT 1 FROM likes WHERE post=? AND visitor=?) AS liked`).get("post:" + postId, postId, postId, visitor);
    return { views: Number(row?.views ?? 0), likes: Number(row?.likes ?? 0), liked: Boolean(row?.liked) };
  }
  recordView(postId: string | null, visitor: string, now: number) {
    const scope = postId ? "post:" + postId : "site";
    const { until } = viewBucket(postId, now);
    this.transaction(db => {
      db.prepare("DELETE FROM seen WHERE expires<=?").run(now);
      const added = db.prepare("INSERT OR IGNORE INTO seen VALUES(?,?,?)").run(scope, visitor, until);
      if (added.changes) db.prepare("INSERT INTO views VALUES(?,1) ON CONFLICT(scope) DO UPDATE SET count=count+1").run(scope);
    });
  }
  setLike(postId: string, visitor: string, liked: boolean) {
    return this.transaction(db => {
      db.prepare(liked ? "INSERT OR IGNORE INTO likes VALUES(?,?)" : "DELETE FROM likes WHERE post=? AND visitor=?").run(postId, visitor);
      return this.readPost(postId, visitor);
    });
  }
  allowWrite(key: string, now: number) {
    const minute = Math.floor(now / 60_000);
    return this.transaction(db => {
      db.prepare("DELETE FROM rate_limits WHERE minute<?").run(minute);
      const row = db.prepare(`INSERT INTO rate_limits VALUES(?,?,1)
        ON CONFLICT(minute,key) DO UPDATE SET count=count+1 RETURNING count`).get(key, minute);
      return Number(row?.count) <= RATE_LIMIT;
    });
  }
  close() {
    this.reader?.close();
    this.writer?.close();
    this.reader = undefined;
    this.writer = undefined;
  }
}
