import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore'

const env = import.meta.env

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyCAf-qMgRP6fXuh_MP2raMvyL8Ex108AeM',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'cinema-4b4e8.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'cinema-4b4e8',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'cinema-4b4e8.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '325307092156',
  appId: env.VITE_FIREBASE_APP_ID || '1:325307092156:web:d6cd61a0e8e3e427ba14b9',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || 'G-LK2QP9FWQQ',
}

const app = initializeApp(firebaseConfig)
const databaseId = env.VITE_FIREBASE_FIRESTORE_DATABASE_ID

export const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const

export type OperationType = (typeof OperationType)[keyof typeof OperationType]

export interface FirestoreErrorInfo {
  error: string
  operationType: OperationType
  path: string | null
  authInfo: {
    userId?: string | null
    email?: string | null
    emailVerified?: boolean | null
    isAnonymous?: boolean | null
    tenantId?: string | null
    providerInfo?: {
      providerId?: string | null
      email?: string | null
    }[]
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo))
  throw new Error(JSON.stringify(errInfo))
}

let connectionTested = false

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return
  connectionTested = true
  try {
    await getDocFromServer(doc(db, 'test', 'connection'))
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.')
    }
  }
}

export function getFriendlyFirestoreError(
  error: unknown,
  fallback = 'Could not sync with Firestore right now.'
): string {
  let raw = error instanceof Error ? error.message : String(error || '')
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string }
      if (parsed?.error) raw = parsed.error
    } catch {
      // keep raw
    }
  }
  const lower = raw.toLowerCase()
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Firestore blocked this request. Paste and publish firestore.rules in your cinema-4b4e8 Firebase Console.'
  }
  if (lower.includes('requires an index') || lower.includes('failed-precondition')) {
    return 'Firestore requires an index or precondition for this query.'
  }
  if (lower.includes('not_found') || lower.includes('does not exist') || lower.includes('not-found')) {
    return 'Firestore database not found. Create the (default) Firestore database in your cinema-4b4e8 Firebase Console.'
  }
  if (lower.includes('offline') || lower.includes('unavailable')) {
    return 'Firestore appears offline. Check your connection and Firebase configuration.'
  }
  if (lower.includes('quota')) {
    return 'Firestore daily quota exceeded. Please try again after quota resets.'
  }
  return raw && raw.length < 180 ? raw : fallback
}
