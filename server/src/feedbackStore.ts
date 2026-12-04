/**
 * Feedback store: Firestore (Admin SDK, server-only) with an
 * in-memory fallback used in tests and when Firebase is not
 * configured.
 *
 * SECURITY / PRIVACY:
 * - Firestore is reachable ONLY from this Express server via the
 *   Admin SDK; firestore.rules deny all client reads and writes.
 *   Browsers never talk to Firebase.
 * - Documents contain ONLY: nickname, rating, category, message, lang,
 *   createdAt, status. Never IPs, user agents, profiles, scan
 *   history, device ids or anything health-related.
 * - Report counters and IP hashes live in server MEMORY only.
 */

export type FeedbackStatus = "published" | "hidden";

export type FeedbackItem = {
  id: string;
  nickname: string;
  rating: number;
  category: string;
  message: string;
  lang: string;
  createdAt: string; // ISO
  status: FeedbackStatus;
};

export type NewFeedback = {
  nickname: string;
  rating: number;
  category: string;
  message: string;
  lang: string;
};

export interface FeedbackStore {
  /** newest-first page of published items */
  list(limit: number, cursor?: string): Promise<{ items: FeedbackItem[]; nextCursor?: string }>;
  /** stats over the latest 200 published items */
  stats(): Promise<{ count: number; average: number }>;
  add(item: NewFeedback): Promise<FeedbackItem>;
  /** hide or delete by id; returns false when not found */
  hide(id: string): Promise<boolean>;
  delete(id: string): Promise<boolean>;
}

// ---------------- in-memory implementation ----------------

export class MemoryFeedbackStore implements FeedbackStore {
  private items: FeedbackItem[] = [];

  async list(limit: number, cursor?: string) {
    const published = this.items
      .filter((i) => i.status === "published")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    // cursor points AT the first item of this page
    let start = 0;
    if (cursor) {
      const idx = published.findIndex((i) => i.id === cursor);
      if (idx >= 0) start = idx;
    }
    const page = published.slice(start, start + limit);
    // nextCursor is the first item of the following page
    const nextCursor =
      start + limit < published.length ? published[start + limit]?.id : undefined;
    return { items: page, nextCursor };
  }

  async stats() {
    const published = this.items
      .filter((i) => i.status === "published")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 200);
    if (!published.length) return { count: 0, average: 0 };
    const total = published.reduce((sum, i) => sum + i.rating, 0);
    return {
      count: this.items.filter((i) => i.status === "published").length,
      average: Math.round((total / published.length) * 10) / 10,
    };
  }

  async add(item: NewFeedback) {
    const created: FeedbackItem = {
      id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      ...item,
      createdAt: new Date().toISOString(),
      status: "published",
    };
    this.items.push(created);
    return created;
  }

  async hide(id: string) {
    const hit = this.items.find((i) => i.id === id);
    if (!hit) return false;
    hit.status = "hidden";
    return true;
  }

  async delete(id: string) {
    const before = this.items.length;
    this.items = this.items.filter((i) => i.id !== id);
    return this.items.length < before;
  }
}

// ---------------- Firestore implementation ----------------

/**
 * Build a Firestore-backed store from a service-account config.
 * Returns null when the credentials cannot be loaded. Firebase is
 * accessed ONLY here, server-side.
 */
export async function createFirestoreStore(
  serviceAccountPath: string | undefined,
  serviceAccountJson: string | undefined
): Promise<FeedbackStore | null> {
  let credential: import("firebase-admin/app").Credential | undefined;

  try {
    const { cert } = await import("firebase-admin/app");
    if (serviceAccountPath) {
      credential = cert(serviceAccountPath);
    } else if (serviceAccountJson) {
      const parsed = JSON.parse(serviceAccountJson);
      credential = cert(parsed);
    } else {
      return null;
    }
  } catch {
    return null;
  }

  try {
    const { initializeApp, getApps } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    if (!getApps().length) {
      initializeApp({ credential });
    }
    const db = getFirestore();
    const collection = db.collection("feedback");

    const toDoc = (id: string, data: FirebaseFirestore.DocumentData): FeedbackItem => ({
      id,
      nickname: (data.nickname as string) ?? "Anonymous",
      rating: (data.rating as number) ?? 0,
      category: (data.category as string) ?? "other",
      message: (data.message as string) ?? "",
      lang: (data.lang as string) ?? "en",
      createdAt:
        data.createdAt instanceof Date
          ? data.createdAt.toISOString()
          : (data.createdAt as string) ?? new Date().toISOString(),
      status: (data.status as FeedbackStatus) ?? "published",
    });

    return {
      async list(limit: number, cursor?: string) {
        let query: FirebaseFirestore.Query = collection
          .where("status", "==", "published")
          .orderBy("createdAt", "desc")
          .limit(limit + 1);
        if (cursor) {
          const snap = await collection.doc(cursor).get();
          if (snap.exists) {
            query = query.startAfter(snap);
          }
        }
        const snap = await query.get();
        const items = snap.docs.slice(0, limit).map((d) => toDoc(d.id, d.data()));
        const nextCursor =
          snap.docs.length > limit ? snap.docs[limit]?.id : undefined;
        return { items, nextCursor };
      },

      async stats() {
        // latest 200 published items
        const snap = await collection
          .where("status", "==", "published")
          .orderBy("createdAt", "desc")
          .limit(200)
          .get();
        if (snap.empty) return { count: 0, average: 0 };
        let total = 0;
        snap.docs.forEach((d) => {
          total += ((d.data().rating as number) ?? 0);
        });
        const average = Math.round((total / snap.size) * 10) / 10;
        const all = await collection.where("status", "==", "published").count().get();
        return { count: all.data().count, average };
      },

      async add(item: NewFeedback) {
        const ref = await collection.add({
          nickname: item.nickname,
          rating: item.rating,
          category: item.category,
          message: item.message,
          lang: item.lang,
          createdAt: new Date().toISOString(),
          status: "published",
        });
        const snap = await ref.get();
        return toDoc(snap.id, snap.data() ?? {});
      },

      async hide(id: string) {
        const ref = collection.doc(id);
        const snap = await ref.get();
        if (!snap.exists) return false;
        await ref.update({ status: "hidden" });
        return true;
      },

      async delete(id: string) {
        const ref = collection.doc(id);
        const snap = await ref.get();
        if (!snap.exists) return false;
        await ref.delete();
        return true;
      },
    };
  } catch {
    return null;
  }
}
