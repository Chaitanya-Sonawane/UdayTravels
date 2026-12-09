export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { AccountCreateSchema, AccountUpdateSchema, SavedPassenger } from '@/lib/schema/account'
import { UsersRepository } from '@/lib/data/users.repo'
import { sanitizeUserProfile } from '@/lib/server/rate-limit'

export const GET = withApiGateway(
  {
    name: 'account.get',
    auth: 'USER',
    rateLimit: { bucket: 'account_get', max: 60, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
  },
  async ({ ctx }) => {
    const uid = ctx.uid!
    try {
      const user = await UsersRepository.getUser(uid)
      if (!user) {
        return NextResponse.json(
          { exists: false, profile: null, savedPassengers: [] },
          { status: 200 }
        )
      }

      return NextResponse.json(
        {
          exists: true,
          profile: sanitizeUserProfile(user as any),
          savedPassengers: user.savedPassengers || [],
        },
        { status: 200 }
      )
    } catch (err: unknown) {
      return NextResponse.json(
        { error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch user profile' } },
        { status: 500 }
      )
    }
  }
)

export const POST = withApiGateway(
  {
    name: 'account.create',
    auth: 'USER',
    rateLimit: { bucket: 'account_create', max: 20, windowMs: 10 * 60_000, keyBy: 'ip+actor' },
    bodySchema: AccountCreateSchema,
    auditAction: 'ACCOUNT_PROFILE_CREATED',
  },
  async ({ ctx }) => {
    const uid = ctx.uid!
    const { name, mobile, age, gender, email, savedPassengers } = ctx.body
    const now = new Date().toISOString()
    const initialPassenger: SavedPassenger = {
      id: `sp_self_${uid}`,
      name,
      age,
      gender,
      isSelf: true,
    }
    const finalSavedPassengers =
      savedPassengers && savedPassengers.length > 0 ? savedPassengers : [initialPassenger]
    const profileData = {
      name,
      mobile,
      age,
      gender,
      email: email || '',
      savedPassengers: finalSavedPassengers,
      createdAt: now,
      updatedAt: now,
    }

    try {
      const db = getAdminDb()
      firestoreMeter.recordWrite('users', uid)

      // Admin create() strictly fails if document already exists without performing any prior read
      await db.collection('users').doc(uid).create(profileData)

      return NextResponse.json(
        {
          created: true,
          profile: {
            uid,
            ...profileData,
          },
        },
        { status: 201 }
      )
    } catch (err: unknown) {
      const errorObj = err as { code?: number | string; message?: string }
      const isAlreadyExists =
        errorObj.code === 6 ||
        errorObj.code === 'already-exists' ||
        (typeof errorObj.message === 'string' && errorObj.message.includes('ALREADY_EXISTS'))

      if (isAlreadyExists) {
        // Free-tier guarantee: return existing profile data with 200 status
        return NextResponse.json(
          {
            created: false,
            profile: {
              uid,
              ...profileData,
            },
          },
          { status: 200 }
        )
      }

      return NextResponse.json(
        {
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Failed to create account profile',
          },
        },
        { status: 500 }
      )
    }
  }
)

export const PATCH = withApiGateway(
  {
    name: 'account.update',
    auth: 'USER',
    rateLimit: { bucket: 'account_update', max: 30, windowMs: 10 * 60_000, keyBy: 'ip+actor' },
    bodySchema: AccountUpdateSchema,
    auditAction: 'ACCOUNT_PROFILE_UPDATED',
  },
  async ({ ctx }) => {
    const uid = ctx.uid!
    try {
      const db = getAdminDb()
      firestoreMeter.recordWrite('users', uid)

      const existingUser = await UsersRepository.getUser(uid)
      const now = new Date().toISOString()

      const nextName = ctx.body.name ?? existingUser?.name ?? 'Passenger'
      const nextAge = ctx.body.age ?? existingUser?.age ?? 25
      const nextGender = ctx.body.gender ?? existingUser?.gender ?? 'Male'

      const currentSaved = Array.isArray(existingUser?.savedPassengers)
        ? existingUser.savedPassengers
        : []
      const hasSelf = currentSaved.some((p) => p.isSelf || p.id === `sp_self_${uid}`)
      const nextSavedPassengers: SavedPassenger[] = hasSelf
        ? currentSaved.map((p) =>
            p.isSelf || p.id === `sp_self_${uid}`
              ? { ...p, name: nextName, age: nextAge, gender: nextGender, isSelf: true }
              : p
          )
        : [
            {
              id: `sp_self_${uid}`,
              name: nextName,
              age: nextAge,
              gender: nextGender,
              isSelf: true,
            },
            ...currentSaved,
          ]

      const updateData: Record<string, unknown> = {
        ...ctx.body,
        savedPassengers: nextSavedPassengers,
        updatedAt: now,
      }
      if (!existingUser) {
        updateData.createdAt = now
      }

      await db.collection('users').doc(uid).set(updateData, { merge: true })

      return NextResponse.json(
        { updated: true, savedPassengers: nextSavedPassengers },
        { status: 200 }
      )
    } catch (err: unknown) {
      return NextResponse.json(
        {
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Failed to update user profile',
          },
        },
        { status: 500 }
      )
    }
  }
)
