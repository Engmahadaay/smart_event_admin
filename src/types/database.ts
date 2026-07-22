/** Types aligned with the shared Public Website + Admin Supabase schema */

export type AppRole = 'attendee' | 'organizer' | 'admin'
export type EventStatus = 'draft' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled'
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled'
export type PaymentStatus = 'pay_at_venue' | 'paid' | 'refunded' | 'waived'
export type PaymentMethod = 'venue' | 'card' | 'free' | 'transfer'
export type TicketStatus = 'valid' | 'used' | 'cancelled'
export type RegistrationStatus = 'pending' | 'confirmed' | 'cancelled' | 'checked_in'
export type NotificationType = 'info' | 'success' | 'warning' | 'event'
export type ReviewStatus = 'pending' | 'approved' | 'hidden' | 'deleted'
export type SponsorTier = 'platinum' | 'gold' | 'silver' | 'bronze'

export interface Profile {
  id: string
  full_name: string
  email: string
  phone: string | null
  avatar_url: string | null
  organization: string | null
  bio: string | null
  role: AppRole
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  name: string
  slug: string
  description: string | null
  icon: string | null
  created_at: string
}

export interface Event {
  id: string
  title: string
  slug: string
  description: string
  banner_url: string | null
  category_id: string | null
  organizer_id: string | null
  organizer_name: string | null
  venue: string
  address: string | null
  city: string | null
  location_lat: number | null
  location_lng: number | null
  starts_at: string
  ends_at: string
  capacity: number
  seats_taken: number
  status: EventStatus
  is_featured: boolean
  is_popular: boolean
  created_at: string
  updated_at: string
  category?: Category | null
  organizer?: Profile | null
  event_organizers?: EventOrganizer[]
}

export interface EventOrganizer {
  event_id: string
  organizer_id: string
  created_at?: string
  organizer?: Profile | null
}

export interface TicketType {
  id: string
  event_id: string
  name: string
  description: string | null
  price: number
  currency: string
  quantity_total: number
  quantity_sold: number
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface Booking {
  id: string
  event_id: string
  user_id: string
  booking_number: string
  buyer_name: string
  buyer_email: string
  buyer_phone: string | null
  status: BookingStatus
  payment_status: PaymentStatus
  payment_method: PaymentMethod
  currency: string
  subtotal: number
  total_amount: number
  notes: string | null
  booked_at: string
  cancelled_at: string | null
  event?: Event | null
  user?: Profile | null
  tickets?: Ticket[]
}

export interface Ticket {
  id: string
  booking_id: string
  event_id: string
  user_id: string
  ticket_type_id: string | null
  ticket_number: string
  qr_token: string
  ticket_type_name: string
  unit_price: number
  attendee_name: string
  seat_number: string | null
  status: TicketStatus
  checked_in_at: string | null
  created_at: string
  event?: Event | null
  booking?: Booking | null
}

export interface CheckInResult {
  ok: boolean
  already_checked_in: boolean
  can_confirm?: boolean
  ticket_id: string | null
  booking_id: string | null
  booking_number: string
  ticket_number: string
  attendee_name: string
  seat_number: string | null
  event_title: string
  event_id: string
  ticket_type: string | null
  status: string
  checked_in_at: string | null
  qr_token?: string
  message?: string
}

export interface Registration {
  id: string
  event_id: string
  user_id: string
  registration_number: string
  qr_token: string
  seat_number: string | null
  attendee_name: string
  attendee_email: string
  attendee_phone: string | null
  status: RegistrationStatus
  registered_at: string
  event?: Event | null
}

export interface Notification {
  id: string
  user_id: string
  title: string
  message: string
  type: NotificationType
  link: string | null
  read: boolean
  created_at: string
}

export interface Sponsor {
  id: string
  name: string
  logo_url: string | null
  website: string | null
  tier: SponsorTier
  sort_order: number
  is_active: boolean
}

export interface Faq {
  id: string
  question: string
  answer: string
  sort_order: number
  is_active: boolean
}

export interface ContactMessage {
  id: string
  name: string
  email: string
  subject: string
  message: string
  created_at: string
}

export interface Coupon {
  id: string
  code: string
  description: string | null
  discount_percent: number
  usage_limit: number | null
  used_count: number
  expires_at: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Review {
  id: string
  event_id: string
  user_id: string
  rating: number
  comment: string | null
  status: ReviewStatus
  created_at: string
  updated_at: string
  event?: Event | null
  user?: Profile | null
}

export interface SiteSetting {
  key: string
  value: Record<string, unknown>
  updated_by: string | null
  updated_at: string
}

export interface ActivityLog {
  id: string
  actor_id: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  details: Record<string, unknown> | null
  created_at: string
  actor?: Profile | null
}

export interface PlatformStats {
  total_events: number
  tickets_sold: number
  upcoming_events: number
  booking_revenue: number
}
