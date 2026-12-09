import { redirect } from 'next/navigation'
import type { MyMembership } from '@/lib/authz'
import { getSupabaseAdmin } from '@/lib/supabaseAdmin'
import { getNowInTimeZone } from '@/lib/bookingRequest'
import {
  getManagerSetupSteps,
  hasManagerBookableSlotOnDate,
  shouldRequireManagerSetup,
  type SetupAvailabilitySettings,
  type SetupBusySlot,
  type SetupHours,
  type SetupService,
  type SetupStaff,
  type SetupStaffHours,
} from '@/lib/managerOnboarding'
import type { AvailabilityClosure } from '@/lib/bookingSlots'

export type ManagerSetupSnapshot = {
  completedAt: string | null
  steps: ReturnType<typeof getManagerSetupSteps>
  services: Array<{ id: string; duration_minutes: number | null }>
  timezone: string
}

const CONFIGURATION_PATHS = new Set([
  '/admin/setup',
  '/admin/hours',
  '/admin/staff',
  '/admin/services',
])

export async function isManagerSetupPending(tenantId: string): Promise<boolean> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('tenants')
      .select('setup_completed_at')
      .eq('id', tenantId)
      .maybeSingle()

    return shouldRequireManagerSetup(
      data?.setup_completed_at,
      Boolean(error || !data),
    )
  } catch {
    return shouldRequireManagerSetup(null, true)
  }
}

export async function requireManagerSetupOrRedirect(
  membership: MyMembership,
  requestedPath: string,
) {
  if (
    membership.role !== 'owner' ||
    CONFIGURATION_PATHS.has(requestedPath) ||
    !(await isManagerSetupPending(membership.tenant_id))
  ) {
    return
  }
  redirect('/admin/setup')
}

export async function loadManagerSetupSnapshot(
  tenantId: string,
): Promise<ManagerSetupSnapshot> {
  const db = getSupabaseAdmin()
  const [tenantResult, hoursResult, staffResult, staffHoursResult, servicesResult, settingsResult] =
    await Promise.all([
      db.from('tenants').select('setup_completed_at').eq('id', tenantId).maybeSingle(),
      db
        .from('tenant_hours')
        .select('dow, is_closed, open_time_am, close_time_am, pm_enabled, has_split, open_time_pm, close_time_pm, open_time, close_time')
        .eq('tenant_id', tenantId),
      db
        .from('staff_members')
        .select('id, is_active, position')
        .eq('tenant_id', tenantId),
      db
        .from('staff_hours')
        .select('staff_id, dow, is_closed, open_time_am, close_time_am, pm_enabled, open_time_pm, close_time_pm')
        .eq('tenant_id', tenantId),
      db
        .from('services')
        .select('id, name, duration_minutes, price_cents, is_active')
        .eq('tenant_id', tenantId),
      db
        .from('tenant_settings')
        .select('timezone')
        .eq('tenant_id', tenantId)
        .maybeSingle(),
    ])

  const error = [
    tenantResult.error,
    hoursResult.error,
    staffResult.error,
    staffHoursResult.error,
    servicesResult.error,
    settingsResult.error,
  ].find(Boolean)
  if (error) throw error

  const hours = (hoursResult.data || []) as SetupHours[]
  const staff = (staffResult.data || []) as SetupStaff[]
  const staffHours = (staffHoursResult.data || []) as SetupStaffHours[]
  const services = (servicesResult.data || []) as SetupService[]

  return {
    completedAt: tenantResult.data?.setup_completed_at || null,
    steps: getManagerSetupSteps({ tenantHours: hours, staff, staffHours, services }),
    services: services
      .filter(service => service.is_active === true)
      .map(service => ({ id: service.id, duration_minutes: service.duration_minutes })),
    timezone: settingsResult.data?.timezone || 'Europe/Rome',
  }
}

export async function findFirstBookableDateInNext14Days(
  tenantId: string,
  snapshot: ManagerSetupSnapshot,
  requestedServiceId?: string,
) {
  const db = getSupabaseAdmin()
  const now = getNowInTimeZone(snapshot.timezone || 'Europe/Rome')
  const dates = Array.from({ length: 14 }, (_, dayIndex) => {
    const date = new Date(`${now.date}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + dayIndex)
    return date.toISOString().slice(0, 10)
  })
  const startDate = dates[0]
  const endDate = dates[dates.length - 1]
  const nowIso = new Date().toISOString()

  const [
    settingsResult,
    staffResult,
    tenantHoursResult,
    staffHoursResult,
    closuresResult,
    bookingsResult,
    holdsResult,
  ] = await Promise.all([
    db
      .from('tenant_settings')
      .select('slot_minutes, service_staff_count, lead_minutes')
      .eq('tenant_id', tenantId)
      .maybeSingle(),
    db
      .from('staff_members')
      .select('id, is_active, position')
      .eq('tenant_id', tenantId)
      .eq('is_active', true)
      .order('position', { ascending: true }),
    db
      .from('tenant_hours')
      .select('dow, is_closed, open_time_am, close_time_am, pm_enabled, has_split, open_time_pm, close_time_pm, open_time, close_time')
      .eq('tenant_id', tenantId),
    db
      .from('staff_hours')
      .select('staff_id, dow, is_closed, open_time_am, close_time_am, pm_enabled, open_time_pm, close_time_pm')
      .eq('tenant_id', tenantId),
    db
      .from('closures')
      .select('staff_id, closure_type, start_date, end_date, all_day, start_time, end_time')
      .eq('tenant_id', tenantId)
      .lte('start_date', endDate)
      .gte('end_date', startDate),
    db
      .from('service_bookings')
      .select('booking_date, service_id, staff_id, booking_time, status, checkout_pending')
      .eq('tenant_id', tenantId)
      .gte('booking_date', startDate)
      .lte('booking_date', endDate)
      .neq('status', 'cancelled'),
    db
      .from('service_booking_holds')
      .select('booking_date, service_id, staff_id, booking_time, status, expires_at')
      .eq('tenant_id', tenantId)
      .gte('booking_date', startDate)
      .lte('booking_date', endDate)
      .eq('status', 'pending')
      .gt('expires_at', nowIso),
  ])

  const firstError = [
    settingsResult.error,
    staffResult.error,
    tenantHoursResult.error,
    staffHoursResult.error,
    closuresResult.error,
    bookingsResult.error,
    holdsResult.error,
  ].find(Boolean)
  if (firstError) throw firstError

  const settings = (settingsResult.data || null) as SetupAvailabilitySettings | null
  const staff = (staffResult.data || []) as SetupStaff[]
  const tenantHours = (tenantHoursResult.data || []) as SetupHours[]
  const staffHours = (staffHoursResult.data || []) as SetupStaffHours[]
  const closures = (closuresResult.data || []) as Array<
    AvailabilityClosure & { start_date: string; end_date: string }
  >
  const busySlots: Array<SetupBusySlot & { booking_date: string }> = [
    ...((bookingsResult.data || []) as Array<SetupBusySlot & {
      booking_date: string
      status: string | null
      checkout_pending: boolean | null
    }>).filter(booking => booking.checkout_pending !== true),
    ...((holdsResult.data || []) as Array<SetupBusySlot & {
      booking_date: string
      status: string | null
      expires_at: string
    }>),
  ]
  const durationByServiceId = Object.fromEntries(
    snapshot.services.map(service => [
      service.id,
      Number(service.duration_minutes) || 0,
    ]),
  )

  for (const date of dates) {
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay()
    const dateBusySlots = busySlots
      .filter(slot => slot.booking_date === date)
      .map(slot => ({
        service_id: slot.service_id,
        staff_id: slot.staff_id,
        booking_time: slot.booking_time,
      }))
    const dateClosures = closures.filter(
      closure => closure.start_date <= date && closure.end_date >= date,
    )

    for (const service of snapshot.services) {
      if (requestedServiceId && service.id !== requestedServiceId) continue
      if (
        hasManagerBookableSlotOnDate({
          date,
          currentDate: now.date,
          currentMinutes: now.minutes,
          serviceId: service.id,
          durationByServiceId,
          settings,
          staff,
          tenantHours: tenantHours.find(row => row.dow === dow) || null,
          staffHours: staffHours.filter(row => row.dow === dow),
          closures: dateClosures,
          busySlots: dateBusySlots,
        })
      ) {
        return date
      }
    }
  }

  return null
}

export async function completeManagerSetup(tenantId: string) {
  const snapshot = await loadManagerSetupSnapshot(tenantId)
  if (snapshot.steps.some(step => !step.complete)) {
    return { ok: false as const, reason: 'configuration_incomplete' as const, snapshot }
  }

  if (!(await findFirstBookableDateInNext14Days(tenantId, snapshot))) {
    return { ok: false as const, reason: 'no_availability' as const, snapshot }
  }

  const db = getSupabaseAdmin()
  const { error } = await db
    .from('tenants')
    .update({ setup_completed_at: new Date().toISOString() })
    .eq('id', tenantId)
    .is('setup_completed_at', null)
  if (error) throw error

  const refreshed = await loadManagerSetupSnapshot(tenantId)
  if (!refreshed.completedAt) {
    throw new Error('Impossibile registrare il completamento iniziale.')
  }

  return { ok: true as const, snapshot: refreshed }
}
