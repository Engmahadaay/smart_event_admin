import { useEffect, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { supabase } from '@/lib/supabase'
import { logActivity } from '@/lib/activity'
import { useAuth } from '@/contexts/AuthContext'
import { Card, PageHeader, Badge } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Select'

export function ProfilePage() {
  const { profile, refreshProfile, updatePassword, user } = useAuth()
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [organization, setOrganization] = useState('')
  const [bio, setBio] = useState('')
  const [saving, setSaving] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  useEffect(() => {
    setFullName(profile?.full_name ?? '')
    setPhone(profile?.phone ?? '')
    setOrganization(profile?.organization ?? '')
    setBio(profile?.bio ?? '')
  }, [profile])

  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setSaving(true)
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName,
        phone: phone || null,
        organization: organization || null,
        bio: bio || null,
      })
      .eq('id', user.id)
    setSaving(false)
    if (error) toast.error(error.message)
    else {
      toast.success('Profile updated')
      await logActivity('profile_updated', 'profile', user.id)
      await refreshProfile()
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters')
      return
    }
    if (password !== confirm) {
      toast.error('Passwords do not match')
      return
    }
    setPwdSaving(true)
    const { error } = await updatePassword(password)
    setPwdSaving(false)
    if (error) toast.error(error)
    else {
      toast.success('Password changed')
      setPassword('')
      setConfirm('')
      await logActivity('password_changed', 'auth', user?.id)
    }
  }

  return (
    <div>
      <PageHeader title="Admin Profile" description="Your profile row in the shared profiles table." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-14 w-14 rounded-2xl bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 flex items-center justify-center text-xl font-semibold">
              {(profile?.full_name || profile?.email || 'A').charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-display font-semibold text-lg">{profile?.full_name || 'Admin'}</p>
              <p className="text-sm text-slate-500">{profile?.email}</p>
              <div className="mt-1">
                <Badge status={profile?.role === 'admin' ? 'active' : 'approved'}>{profile?.role}</Badge>
              </div>
            </div>
          </div>

          <form onSubmit={saveProfile} className="space-y-4">
            <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Organization" value={organization} onChange={(e) => setOrganization(e.target.value)} />
            <Textarea label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />
            <Input label="Email" value={profile?.email ?? ''} disabled />
            <Button type="submit" loading={saving}>Save profile</Button>
          </form>
        </Card>

        <Card className="p-5">
          <h3 className="font-display font-semibold mb-4">Change Password</h3>
          <form onSubmit={changePassword} className="space-y-4">
            <Input label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Input label="Confirm password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <Button type="submit" loading={pwdSaving}>Update password</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
