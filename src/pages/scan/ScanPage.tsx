import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Html5Qrcode } from 'html5-qrcode'
import { AlertCircle, Camera, CheckCircle2, Keyboard, XCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDateTime, ticketStatusLabel } from '@/lib/utils'
import { Badge, Card, PageHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import type { CheckInResult, Event } from '@/types/database'

function extractToken(raw: string) {
  const text = (raw || '').trim()
  try {
    const parsed = JSON.parse(text) as { token?: string }
    if (parsed.token) return parsed.token
  } catch {
    /* plain token */
  }
  return text
}

export function ScanPage() {
  const { isAdmin, user } = useAuth()
  const [mode, setMode] = useState<'camera' | 'manual'>('camera')
  const [eventId, setEventId] = useState('')
  const [manual, setManual] = useState('')
  const [preview, setPreview] = useState<CheckInResult | null>(null)
  const [confirmed, setConfirmed] = useState<CheckInResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const lastScan = useRef('')
  const eventIdRef = useRef(eventId)
  const busyRef = useRef(busy)

  eventIdRef.current = eventId
  busyRef.current = busy

  const { data: events = [] } = useQuery({
    queryKey: ['scan-events', user?.id, isAdmin],
    queryFn: async () => {
      if (isAdmin) {
        const { data, error: err } = await supabase
          .from('events')
          .select('id, title, starts_at, ends_at, status, organizer_id')
          .neq('status', 'draft')
          .neq('status', 'cancelled')
          .order('starts_at', { ascending: false })
        if (err) throw err
        return data as Event[]
      }

      const { data: ids, error: idErr } = await supabase.rpc('my_managed_event_ids')
      if (idErr) throw idErr
      const eventIds = (ids as string[]) || []
      if (!eventIds.length) return []

      const { data, error: err } = await supabase
        .from('events')
        .select('id, title, starts_at, ends_at, status, organizer_id')
        .in('id', eventIds)
        .neq('status', 'draft')
        .neq('status', 'cancelled')
        .order('starts_at', { ascending: false })
      if (err) throw err
      return data as Event[]
    },
  })

  function clearPreview() {
    setPreview(null)
    setConfirmed(null)
    setError('')
    lastScan.current = ''
  }

  async function processToken(raw: string) {
    const token = extractToken(raw)
    if (!token || busyRef.current) return
    if (!isAdmin && !eventIdRef.current) {
      setError('Select an event before scanning')
      return
    }
    if (token === lastScan.current && preview) return
    lastScan.current = token
    setBusy(true)
    setError('')
    setPreview(null)
    setConfirmed(null)

    const { data, error: err } = await supabase.rpc('lookup_ticket_by_qr', {
      p_qr_token: token,
      p_event_id: eventIdRef.current || null,
    })

    if (err) {
      setError(err.message)
      lastScan.current = ''
    } else {
      setPreview(data as CheckInResult)
    }
    setBusy(false)
  }

  async function confirmCheckIn() {
    if (!preview?.qr_token || preview.already_checked_in || !preview.can_confirm) return
    setConfirming(true)
    setError('')

    const { data, error: err } = await supabase.rpc('check_in_by_qr', {
      p_qr_token: preview.qr_token,
      p_method: mode === 'camera' ? 'qr' : 'manual',
      p_event_id: eventIdRef.current || null,
    })

    if (err) {
      setError(err.message)
    } else {
      setConfirmed(data as CheckInResult)
      setPreview(null)
    }
    setConfirming(false)
    setTimeout(() => {
      lastScan.current = ''
    }, 2500)
  }

  useEffect(() => {
    if (mode !== 'camera') return undefined

    let cancelled = false
    const elId = 'admin-qr-reader'

    void import('html5-qrcode').then(({ Html5Qrcode }) => {
      if (cancelled) return
      const scanner = new Html5Qrcode(elId)
      scannerRef.current = scanner

      scanner
        .start(
          { facingMode: 'environment' },
          { fps: 8, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            void processToken(decoded)
          },
          () => {},
        )
        .catch(() => setError('Camera permission denied or unavailable. Use manual entry.'))
    })

    return () => {
      cancelled = true
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {})
      }
      scannerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const display = confirmed || preview
  const canConfirm = Boolean(preview && preview.can_confirm && !preview.already_checked_in && !confirmed)

  return (
    <div>
      <PageHeader
        title="QR Scanner"
        description="Scan a ticket to review attendee details, then confirm check-in before entry."
      />

      <Card className="p-4 mb-4">
        <Select
          label="Event"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          options={[
            { value: '', label: isAdmin ? 'All events (admin)' : 'Select your event…' },
            ...events.map((ev) => ({ value: ev.id, label: ev.title })),
          ]}
        />
        {!isAdmin && !eventId && (
          <p className="mt-2 text-xs text-amber-600">
            Select one of your assigned events before scanning. You cannot scan tickets for other organizers&apos; events.
          </p>
        )}
        {!isAdmin && events.length === 0 && (
          <p className="mt-2 text-xs text-slate-500">No events are assigned to you yet.</p>
        )}
      </Card>

      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          variant={mode === 'camera' ? 'primary' : 'outline'}
          size="sm"
          className="touch-target flex-1 sm:flex-none"
          onClick={() => {
            setMode('camera')
            clearPreview()
          }}
        >
          <Camera className="h-4 w-4" /> Camera
        </Button>
        <Button
          variant={mode === 'manual' ? 'primary' : 'outline'}
          size="sm"
          className="touch-target flex-1 sm:flex-none"
          onClick={() => {
            setMode('manual')
            clearPreview()
          }}
        >
          <Keyboard className="h-4 w-4" /> Manual
        </Button>
      </div>

      {mode === 'camera' && (
        <Card className="mb-4 overflow-hidden bg-slate-950 p-0">
          <div id="admin-qr-reader" className="w-full overflow-hidden" />
        </Card>
      )}

      {mode === 'manual' && (
        <Card className="mb-4 p-4">
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault()
              void processToken(manual)
            }}
          >
            <Input
              label="QR token"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Paste QR token or ticket JSON"
              className="flex-1 font-mono text-sm"
            />
            <Button type="submit" loading={busy}>
              Look up
            </Button>
          </form>
        </Card>
      )}

      {error && !display && (
        <Card className="mb-4 border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/50 dark:bg-rose-950/30">
          <div className="flex items-start gap-3 text-rose-700 dark:text-rose-300">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Rejected</p>
              <p className="text-sm mt-1">{error}</p>
            </div>
          </div>
        </Card>
      )}

      <Modal
        open={!!display}
        onClose={clearPreview}
        title={
          confirmed
            ? 'Checked In'
            : display?.already_checked_in
              ? 'Already Checked In'
              : 'Verify attendee'
        }
        size="md"
        footer={
          display ? (
            <>
              <Button variant="outline" disabled={confirming} onClick={clearPreview}>
                Cancel
              </Button>
              <Button
                loading={confirming}
                disabled={!canConfirm || confirming}
                onClick={() => void confirmCheckIn()}
              >
                Confirm Check-in
              </Button>
            </>
          ) : undefined
        }
      >
        {display && (
          <div
            className={`-mx-1 rounded-xl p-4 ring-1 ${
              confirmed
                ? 'bg-emerald-50 ring-emerald-200 dark:bg-emerald-950/30 dark:ring-emerald-800'
                : display.already_checked_in
                  ? 'bg-amber-50 ring-amber-200 dark:bg-amber-950/30 dark:ring-amber-800'
                  : 'bg-sky-50 ring-sky-200 dark:bg-sky-950/30 dark:ring-sky-800'
            }`}
          >
            <div className="flex items-center gap-2 mb-4">
              {confirmed ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              ) : display.already_checked_in ? (
                <AlertCircle className="h-6 w-6 text-amber-600" />
              ) : (
                <AlertCircle className="h-6 w-6 text-sky-600" />
              )}
              <p className="text-lg font-semibold">
                {confirmed
                  ? 'Checked In'
                  : display.already_checked_in
                    ? 'Already Checked In'
                    : 'Verify attendee'}
              </p>
              <Badge status={display.status === 'used' ? 'used' : display.status}>
                {ticketStatusLabel(display.status)}
              </Badge>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="text-slate-500">Name</dt>
                <dd className="font-medium">{display.attendee_name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Event</dt>
                <dd className="font-medium">{display.event_title}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Ticket type</dt>
                <dd>{display.ticket_type || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Booking ID</dt>
                <dd className="font-mono text-xs">
                  {display.booking_number || display.booking_id || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Ticket #</dt>
                <dd className="font-mono text-xs">{display.ticket_number}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Ticket status</dt>
                <dd>{ticketStatusLabel(display.status)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Check-in details</dt>
                <dd>
                  {display.checked_in_at
                    ? `Previously checked in ${formatDateTime(display.checked_in_at)}`
                    : confirmed
                      ? `Checked in ${formatDateTime(confirmed.checked_in_at || new Date().toISOString())}`
                      : 'Not checked in yet — confirm below to grant entry'}
                </dd>
              </div>
            </dl>

            {error && (
              <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{error}</p>
            )}
            {display.already_checked_in && !confirmed && (
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                This ticket was already used. Confirm Check-in is disabled.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
