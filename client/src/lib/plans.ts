import { getFirebase } from './firebase';
import type { PlanResult } from '../types';

/** A saved plan as listed in "My plans". */
export interface SavedPlan {
  id: string;
  title: string;
  eventType: string;
  date: string;
  verified: boolean;
  createdAt: Date | null;
  plan: PlanResult;
}

const plansPath = (uid: string) => `users/${uid}/plans`;

/** Firestore rejects `undefined`; JSON round-trip drops those keys. */
function toFirestoreSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Saves a plan under users/{uid}/plans (only the owner can read or write it). */
export async function savePlan(uid: string, plan: PlanResult): Promise<string> {
  const { db } = await getFirebase();
  const { addDoc, collection, serverTimestamp } = await import('firebase/firestore');
  const title = `${plan.input.eventType} · ${plan.input.date}`.slice(0, 120);
  const ref = await addDoc(collection(db, plansPath(uid)), {
    title,
    eventType: plan.input.eventType,
    date: plan.input.date,
    verified: plan.verified,
    createdAt: serverTimestamp(),
    plan: toFirestoreSafe(plan),
  });
  return ref.id;
}

/** Lists the user's 20 most recent plans. */
export async function listPlans(uid: string): Promise<SavedPlan[]> {
  const { db } = await getFirebase();
  const { collection, getDocs, limit, orderBy, query } = await import('firebase/firestore');
  const snapshot = await getDocs(
    query(collection(db, plansPath(uid)), orderBy('createdAt', 'desc'), limit(20)),
  );
  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      title: String(data.title ?? ''),
      eventType: String(data.eventType ?? ''),
      date: String(data.date ?? ''),
      verified: Boolean(data.verified),
      createdAt: data.createdAt?.toDate?.() ?? null,
      plan: data.plan as PlanResult,
    };
  });
}

/** Deletes one of the user's saved plans. */
export async function deletePlan(uid: string, id: string): Promise<void> {
  const { db } = await getFirebase();
  const { deleteDoc, doc } = await import('firebase/firestore');
  await deleteDoc(doc(db, plansPath(uid), id));
}
